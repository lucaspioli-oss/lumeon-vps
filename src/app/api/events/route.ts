import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { syncEventToGoogle, deleteGoogleEvent } from "@/lib/google-calendar";
import { requireActivePlan } from "@/lib/require-plan";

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

    const events = await prisma.event.findMany({
      where: {
        userId: session.user.id,
        OR: [
          {
            recurrence: null,
            startDate: { lte: endDate },
            endDate: { gte: startDate },
          },
          {
            recurrence: { not: null },
            startDate: { lte: endDate },
            OR: [
              { recurrenceEnd: null },
              { recurrenceEnd: { gte: startDate } },
            ],
          },
        ],
      },
      orderBy: [{ startDate: "asc" }, { startTime: "asc" }],
    });

    // Map allDay → isAllDay for frontend compatibility + add Google link
    const mapped = events.map((e) => ({
      ...e,
      isAllDay: e.allDay,
      htmlLink: e.googleEventId
        ? `https://www.google.com/calendar/event?eid=${Buffer.from(`${e.googleEventId} primary`).toString("base64")}`
        : null,
    }));

    return NextResponse.json(mapped);
  } catch (error) {
    console.error("Error fetching events:", error);
    return NextResponse.json({ error: "Failed to fetch events" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;

    const body = await request.json();
    const { title, description, startDate, startTime, endDate, endTime, color, category, recurrence, recurrenceEnd, weekdays, allDay } = body;

    const isAllDay = allDay === true;

    if (!title || !startDate) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    if (!isAllDay && (!startTime || !endTime)) {
      return NextResponse.json({ error: "Missing time fields for timed event" }, { status: 400 });
    }

    const finalStartTime = isAllDay ? "00:00" : startTime;
    const finalEndTime = isAllDay ? "23:59" : endTime;
    const finalEndDate = endDate || startDate;

    if (!isAllDay && (finalEndDate < startDate || (finalEndDate === startDate && finalEndTime < finalStartTime))) {
      return NextResponse.json({ error: "End must be after start" }, { status: 400 });
    }

    const event = await prisma.event.create({
      data: {
        title,
        description: description || null,
        startDate,
        startTime: finalStartTime,
        endDate: finalEndDate,
        endTime: finalEndTime,
        allDay: isAllDay,
        color: color || "#8B5CF6",
        category: category || "pessoal",
        recurrence: recurrence || null,
        recurrenceEnd: recurrenceEnd || null,
        weekdays: weekdays || null,
        userId: session.user.id,
      },
    });

    // Sync to Google Calendar (blocking so googleEventId is set before frontend reloads)
    try {
      await syncEventToGoogle(session.user.id, event);
      // Re-fetch to get updated googleEventId
      const updated = await prisma.event.findUnique({ where: { id: event.id } });
      if (updated) {
        return NextResponse.json({ ...updated, isAllDay: updated.allDay });
      }
    } catch (err) {
      console.error("[google-calendar] Sync error on create:", err);
    }

    return NextResponse.json({ ...event, isAllDay: event.allDay });
  } catch (error) {
    console.error("Error creating event:", error);
    return NextResponse.json({ error: "Failed to create event" }, { status: 500 });
  }
}
