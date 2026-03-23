import { google } from "googleapis";
import { prisma } from "@/lib/db";

const SCOPES = [
  "https://www.googleapis.com/auth/calendar.events",
];
const REDIRECT_URI = `${process.env.NEXTAUTH_URL}/api/google-calendar/callback`;

export function getOAuth2Client() {
  return new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    REDIRECT_URI
  );
}

export function getAuthUrl(state: string) {
  const oauth2Client = getOAuth2Client();
  return oauth2Client.generateAuthUrl({
    access_type: "offline",
    scope: SCOPES,
    state,
    prompt: "consent",
  });
}

export async function getAuthedClient(userId: string) {
  const integration = await prisma.googleCalendarIntegration.findUnique({
    where: { userId },
  });

  if (!integration) return null;

  const oauth2Client = getOAuth2Client();
  oauth2Client.setCredentials({
    access_token: integration.accessToken,
    refresh_token: integration.refreshToken,
    expiry_date: integration.tokenExpiry.getTime(),
  });

  // Auto-refresh if expired
  if (integration.tokenExpiry.getTime() < Date.now()) {
    try {
      const { credentials } = await oauth2Client.refreshAccessToken();
      await prisma.googleCalendarIntegration.update({
        where: { userId },
        data: {
          accessToken: credentials.access_token!,
          tokenExpiry: new Date(credentials.expiry_date!),
          ...(credentials.refresh_token && { refreshToken: credentials.refresh_token }),
        },
      });
      oauth2Client.setCredentials(credentials);
    } catch (err) {
      // Token revoked or expired — remove integration
      await prisma.googleCalendarIntegration.delete({ where: { userId } });
      return null;
    }
  }

  return { oauth2Client, calendarId: integration.calendarId };
}

// ─── Sync local event to Google Calendar ───────────────────────

interface LocalEvent {
  id: string;
  title: string;
  description?: string | null;
  startDate: string;
  startTime: string;
  endDate: string;
  endTime: string;
  allDay: boolean;
  googleEventId?: string | null;
}

export async function syncEventToGoogle(userId: string, event: LocalEvent): Promise<void> {
  const client = await getAuthedClient(userId);
  if (!client) return; // No Google Calendar connected

  const calendar = google.calendar({ version: "v3", auth: client.oauth2Client });

  const googleEvent: {
    summary: string;
    description?: string;
    start: { date?: string; dateTime?: string; timeZone?: string };
    end: { date?: string; dateTime?: string; timeZone?: string };
  } = {
    summary: event.title,
    description: event.description || undefined,
    start: {},
    end: {},
  };

  if (event.allDay) {
    googleEvent.start = { date: event.startDate };
    // Google Calendar all-day end date is exclusive (next day)
    const endDate = new Date(event.endDate + "T00:00:00");
    endDate.setDate(endDate.getDate() + 1);
    googleEvent.end = { date: endDate.toISOString().slice(0, 10) };
  } else {
    googleEvent.start = {
      dateTime: `${event.startDate}T${event.startTime}:00`,
      timeZone: "America/Sao_Paulo",
    };
    googleEvent.end = {
      dateTime: `${event.endDate}T${event.endTime}:00`,
      timeZone: "America/Sao_Paulo",
    };
  }

  if (event.googleEventId) {
    // Update existing Google event
    try {
      await calendar.events.update({
        calendarId: client.calendarId,
        eventId: event.googleEventId,
        requestBody: googleEvent,
      });
    } catch (err: unknown) {
      // If event was deleted on Google side, create a new one
      if (err && typeof err === "object" && "code" in err && (err as { code: number }).code === 404) {
        const created = await calendar.events.insert({
          calendarId: client.calendarId,
          requestBody: googleEvent,
        });
        if (created.data.id) {
          await prisma.event.update({
            where: { id: event.id },
            data: { googleEventId: created.data.id },
          });
        }
      } else {
        throw err;
      }
    }
  } else {
    // Create new Google event
    const created = await calendar.events.insert({
      calendarId: client.calendarId,
      requestBody: googleEvent,
    });
    if (created.data.id) {
      await prisma.event.update({
        where: { id: event.id },
        data: { googleEventId: created.data.id },
      });
    }
  }
}

// ─── Initial sync: push all local events (without googleEventId) to Google ──

export async function syncAllLocalEventsToGoogle(userId: string): Promise<void> {
  const client = await getAuthedClient(userId);
  if (!client) return;

  const events = await prisma.event.findMany({
    where: { userId, googleEventId: null },
  });

  if (events.length === 0) return;

  const calendar = google.calendar({ version: "v3", auth: client.oauth2Client });

  for (const event of events) {
    try {
      const googleEvent: {
        summary: string;
        description?: string;
        start: { date?: string; dateTime?: string; timeZone?: string };
        end: { date?: string; dateTime?: string; timeZone?: string };
      } = {
        summary: event.title,
        description: event.description || undefined,
        start: {},
        end: {},
      };

      if (event.allDay) {
        googleEvent.start = { date: event.startDate };
        const endDate = new Date(event.endDate + "T00:00:00");
        endDate.setDate(endDate.getDate() + 1);
        googleEvent.end = { date: endDate.toISOString().slice(0, 10) };
      } else {
        googleEvent.start = {
          dateTime: `${event.startDate}T${event.startTime}:00`,
          timeZone: "America/Sao_Paulo",
        };
        googleEvent.end = {
          dateTime: `${event.endDate}T${event.endTime}:00`,
          timeZone: "America/Sao_Paulo",
        };
      }

      const created = await calendar.events.insert({
        calendarId: client.calendarId,
        requestBody: googleEvent,
      });
      if (created.data.id) {
        await prisma.event.update({
          where: { id: event.id },
          data: { googleEventId: created.data.id },
        });
      }
    } catch (err) {
      console.error(`[google-calendar] Initial sync failed for event ${event.id}:`, err);
    }
  }
}

export async function deleteGoogleEvent(userId: string, googleEventId: string): Promise<void> {
  const client = await getAuthedClient(userId);
  if (!client) return;

  const calendar = google.calendar({ version: "v3", auth: client.oauth2Client });

  try {
    await calendar.events.delete({
      calendarId: client.calendarId,
      eventId: googleEventId,
    });
  } catch (err: unknown) {
    // Ignore 404 (already deleted on Google side)
    if (err && typeof err === "object" && "code" in err && (err as { code: number }).code === 404) {
      return;
    }
    throw err;
  }
}
