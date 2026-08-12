import { NextRequest, NextResponse } from "next/server";
import { google } from "googleapis";
import { auth } from "@/lib/auth";
import { getAuthedClient } from "@/lib/google-calendar";
import { requireActivePlan } from "@/lib/require-plan";

// Map hex colors to the closest Google Calendar colorId
const HEX_TO_GOOGLE_COLOR: Record<string, string> = {
  "#7986CB": "1",  // Lavender
  "#33B679": "2",  // Sage
  "#8E24AA": "3",  // Grape
  "#E67C73": "4",  // Flamingo
  "#F6BF26": "5",  // Banana
  "#F4511E": "6",  // Tangerine
  "#039BE5": "7",  // Peacock
  "#616161": "8",  // Graphite
  "#3F51B5": "9",  // Blueberry
  "#0B8043": "10", // Basil
  "#D50000": "11", // Tomato
};

// Our app colors → closest Google colorId
const APP_COLOR_MAP: Record<string, string> = {
  "#3B82F6": "7",  // Azul → Peacock
  "#8B5CF6": "3",  // Violeta → Grape
  "#EC4899": "4",  // Pink → Flamingo
  "#10B981": "2",  // Esmeralda → Sage
  "#F59E0B": "5",  // Âmbar → Banana
  "#EF4444": "11", // Vermelho → Tomato
  "#06B6D4": "7",  // Ciano → Peacock
  "#4285F4": "",   // Google default blue — no colorId needed
};

function hexToGoogleColorId(hex: string): string | undefined {
  // Direct Google color match
  const direct = HEX_TO_GOOGLE_COLOR[hex.toUpperCase()];
  if (direct) return direct;
  // App color mapping
  const mapped = APP_COLOR_MAP[hex];
  if (mapped) return mapped || undefined; // empty string = default, return undefined
  return undefined;
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ eventId: string }> }
) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;

    const { eventId } = await params;
    const body = await request.json();

    const client = await getAuthedClient(session.user.id);
    if (!client) {
      return NextResponse.json({ error: "Google Calendar not connected" }, { status: 400 });
    }

    const calendar = google.calendar({ version: "v3", auth: client.oauth2Client });
    const calendarId = body.googleCalendarId || client.calendarId;
    const scope: string = body.scope || "single"; // "single" | "all" | "following"

    const isAllDay = body.allDay === true;

    // Build the event update body
    const googleEvent: Record<string, unknown> = {
      summary: body.title,
      description: body.description || undefined,
    };

    // Color
    const colorId = hexToGoogleColorId(body.color);
    if (colorId) {
      googleEvent.colorId = colorId;
    }

    // Start/End
    if (isAllDay) {
      googleEvent.start = { date: body.startDate };
      const endDate = new Date(body.endDate + "T00:00:00");
      endDate.setDate(endDate.getDate() + 1);
      googleEvent.end = { date: endDate.toISOString().slice(0, 10) };
    } else {
      googleEvent.start = {
        dateTime: `${body.startDate}T${body.startTime}:00`,
        timeZone: "America/Sao_Paulo",
      };
      googleEvent.end = {
        dateTime: `${body.endDate}T${body.endTime}:00`,
        timeZone: "America/Sao_Paulo",
      };
    }

    if (scope === "all" && body.recurringEventId) {
      // Update the master recurring event (affects all occurrences)
      // First get the master to preserve its recurrence rule
      const master = await calendar.events.get({ calendarId, eventId: body.recurringEventId });
      await calendar.events.update({
        calendarId,
        eventId: body.recurringEventId,
        requestBody: {
          ...googleEvent,
          recurrence: master.data.recurrence, // preserve recurrence
        },
      });
    } else if (scope === "following" && body.recurringEventId) {
      // 1. Cut the original series: set UNTIL to day before this instance
      const master = await calendar.events.get({ calendarId, eventId: body.recurringEventId });
      const cutDate = new Date(body.startDate + "T00:00:00");
      cutDate.setDate(cutDate.getDate() - 1);
      const untilStr = cutDate.toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";

      const oldRecurrence = master.data.recurrence || [];
      const newRecurrence = oldRecurrence.map((rule: string) => {
        // Remove any existing UNTIL or COUNT, add our UNTIL
        if (rule.startsWith("RRULE:")) {
          const parts = rule.replace("RRULE:", "").split(";").filter(
            (p: string) => !p.startsWith("UNTIL=") && !p.startsWith("COUNT=")
          );
          parts.push(`UNTIL=${untilStr}`);
          return "RRULE:" + parts.join(";");
        }
        return rule;
      });

      await calendar.events.patch({
        calendarId,
        eventId: body.recurringEventId,
        requestBody: { recurrence: newRecurrence },
      });

      // 2. Create a new recurring event from this date with the same recurrence pattern
      const newRecurrenceForNew = oldRecurrence.map((rule: string) => {
        // Remove UNTIL/COUNT from original to keep it open-ended
        if (rule.startsWith("RRULE:")) {
          const parts = rule.replace("RRULE:", "").split(";").filter(
            (p: string) => !p.startsWith("UNTIL=") && !p.startsWith("COUNT=")
          );
          return "RRULE:" + parts.join(";");
        }
        return rule;
      });

      await calendar.events.insert({
        calendarId,
        requestBody: {
          ...googleEvent,
          recurrence: newRecurrenceForNew,
        },
      });
    } else {
      // Single instance update (default)
      await calendar.events.update({
        calendarId,
        eventId,
        requestBody: googleEvent,
      });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[google-calendar] Error updating event:", error);
    return NextResponse.json({ error: "Failed to update Google event" }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ eventId: string }> }
) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;

    const { eventId } = await params;
    const { searchParams } = new URL(request.url);
    const calId = searchParams.get("calendarId");
    const scope = searchParams.get("scope") || "single"; // "single" | "all" | "following"
    const recurringEventId = searchParams.get("recurringEventId");
    const instanceDate = searchParams.get("instanceDate"); // YYYY-MM-DD for "following"

    const client = await getAuthedClient(session.user.id);
    if (!client) {
      return NextResponse.json({ error: "Google Calendar not connected" }, { status: 400 });
    }

    const calendar = google.calendar({ version: "v3", auth: client.oauth2Client });
    const calendarId = calId || client.calendarId;

    try {
      if (scope === "all" && recurringEventId) {
        // Delete the master recurring event (removes all occurrences)
        await calendar.events.delete({ calendarId, eventId: recurringEventId });
      } else if (scope === "following" && recurringEventId && instanceDate) {
        // Cut the series: set UNTIL to day before this instance
        const master = await calendar.events.get({ calendarId, eventId: recurringEventId });
        const cutDate = new Date(instanceDate + "T00:00:00");
        cutDate.setDate(cutDate.getDate() - 1);
        const untilStr = cutDate.toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";

        const oldRecurrence = master.data.recurrence || [];
        const newRecurrence = oldRecurrence.map((rule: string) => {
          if (rule.startsWith("RRULE:")) {
            const parts = rule.replace("RRULE:", "").split(";").filter(
              (p: string) => !p.startsWith("UNTIL=") && !p.startsWith("COUNT=")
            );
            parts.push(`UNTIL=${untilStr}`);
            return "RRULE:" + parts.join(";");
          }
          return rule;
        });

        await calendar.events.patch({
          calendarId,
          eventId: recurringEventId,
          requestBody: { recurrence: newRecurrence },
        });
      } else {
        // Single instance delete (default)
        await calendar.events.delete({ calendarId, eventId });
      }
    } catch (err: unknown) {
      if (err && typeof err === "object" && "code" in err && (err as { code: number }).code === 404) {
        return NextResponse.json({ success: true });
      }
      throw err;
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[google-calendar] Error deleting event:", error);
    return NextResponse.json({ error: "Failed to delete Google event" }, { status: 500 });
  }
}
