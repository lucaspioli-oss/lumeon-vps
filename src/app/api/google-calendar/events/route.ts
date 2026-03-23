import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getAuthedClient } from "@/lib/google-calendar";
import { prisma } from "@/lib/db";
import { google } from "googleapis";

export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const startDate = searchParams.get("startDate");
    const endDate = searchParams.get("endDate");

    if (!startDate || !endDate) {
      return NextResponse.json({ error: "startDate and endDate required" }, { status: 400 });
    }

    const client = await getAuthedClient(session.user.id);
    if (!client) {
      return NextResponse.json({ connected: false, events: [] });
    }

    const calendar = google.calendar({ version: "v3", auth: client.oauth2Client });
    const timeMin = new Date(startDate + "T00:00:00").toISOString();
    const timeMax = new Date(endDate + "T23:59:59").toISOString();

    // List all calendars the user has access to
    let calendarIds: string[] = [client.calendarId];
    try {
      const calList = await calendar.calendarList.list({ maxResults: 50 });
      const items = calList.data.items || [];
      calendarIds = items
        .filter((c) => c.id && c.accessRole !== "freeBusyReader")
        .map((c) => c.id!);
      if (calendarIds.length === 0) calendarIds = [client.calendarId];
    } catch {
      // Fallback to primary only if calendarList fails
    }

    // Fetch events from all calendars in parallel (tag each with its calendarId)
    const allResults = await Promise.all(
      calendarIds.map(async (calId) => {
        try {
          const response = await calendar.events.list({
            calendarId: calId,
            timeMin,
            timeMax,
            singleEvents: true,
            orderBy: "startTime",
            maxResults: 100,
          });
          return (response.data.items || []).map((item) => ({ ...item, _calendarId: calId }));
        } catch {
          return [];
        }
      })
    );

    const allItems = allResults.flat();

    // Deduplicate by event ID (same event can appear in multiple calendars)
    const seen = new Set<string>();
    const uniqueItems = allItems.filter((e) => {
      const key = e.id || e.iCalUID || "";
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

    const events = uniqueItems
      .filter((e) => e.start && e.summary)
      .map((e) => {
        const startDt = e.start?.dateTime || e.start?.date || "";
        const endDt = e.end?.dateTime || e.end?.date || "";

        const isAllDay = !e.start?.dateTime;
        let sDate: string, sTime: string, eDate: string, eTime: string;

        if (isAllDay) {
          sDate = (e.start?.date || "").slice(0, 10);
          eDate = (e.end?.date || sDate).slice(0, 10);
          sTime = "00:00";
          eTime = "23:59";
        } else {
          const startObj = new Date(startDt);
          const endObj = new Date(endDt);
          sDate = startObj.toISOString().slice(0, 10);
          sTime = startObj.toTimeString().slice(0, 5);
          eDate = endObj.toISOString().slice(0, 10);
          eTime = endObj.toTimeString().slice(0, 5);
        }

        return {
          id: `gcal_${e.id}`,
          title: e.summary || "Sem título",
          description: e.description || null,
          startDate: sDate,
          startTime: sTime,
          endDate: eDate,
          endTime: eTime,
          color: e.colorId ? getGoogleColor(e.colorId) : "#4285F4",
          category: "google" as const,
          recurrence: null,
          recurrenceEnd: null,
          isGoogleEvent: true,
          isAllDay,
          googleEventId: e.id,
          googleCalendarId: (e as any)._calendarId || null,
          googleRecurringEventId: e.recurringEventId || null,
          htmlLink: e.htmlLink || null,
        };
      });

    // Cleanup: delete local events whose Google counterpart was deleted
    const googleEventIds = new Set(uniqueItems.map((e) => e.id).filter(Boolean));
    try {
      const localWithGoogle = await prisma.event.findMany({
        where: {
          userId: session.user.id,
          googleEventId: { not: null },
          startDate: { gte: startDate, lte: endDate },
        },
        select: { id: true, googleEventId: true },
      });
      const orphaned = localWithGoogle.filter(
        (e) => e.googleEventId && !googleEventIds.has(e.googleEventId)
      );
      if (orphaned.length > 0) {
        const orphanedIds = orphaned.map((e) => e.id);
        await Promise.all([
          prisma.event.deleteMany({
            where: { id: { in: orphanedIds } },
          }),
          // Clean up pending notification schedules for deleted events
          prisma.notificationSchedule.deleteMany({
            where: {
              userId: session.user.id,
              category: "event_reminder",
              processed: false,
              qualifier: { in: orphanedIds.flatMap((id) => [`${id}:120`, `${id}:60`, `${id}:30`]) },
            },
          }),
        ]);
      }
    } catch (err) {
      console.error("[google-calendar] Cleanup error:", err);
    }

    return NextResponse.json({ connected: true, events });
  } catch (error) {
    console.error("Google Calendar events error:", error);
    return NextResponse.json({ connected: false, events: [] });
  }
}

// Google Calendar event colors
function getGoogleColor(colorId: string): string {
  const colors: Record<string, string> = {
    "1": "#7986CB", // Lavender
    "2": "#33B679", // Sage
    "3": "#8E24AA", // Grape
    "4": "#E67C73", // Flamingo
    "5": "#F6BF26", // Banana
    "6": "#F4511E", // Tangerine
    "7": "#039BE5", // Peacock
    "8": "#616161", // Graphite
    "9": "#3F51B5", // Blueberry
    "10": "#0B8043", // Basil
    "11": "#D50000", // Tomato
  };
  return colors[colorId] || "#4285F4";
}
