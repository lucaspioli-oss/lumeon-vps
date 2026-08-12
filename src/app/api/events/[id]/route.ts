import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { syncEventToGoogle, deleteGoogleEvent } from "@/lib/google-calendar";
import { cancelAlertsForSource } from "@/server/estudos/cancel-activity-alerts";
import { requireActivePlan } from "@/lib/require-plan";

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;

    const { id } = await params;
    const body = await request.json();

    const existing = await prisma.event.findFirst({
      where: { id, userId: session.user.id },
    });

    if (!existing) {
      return NextResponse.json({ error: "Event not found" }, { status: 404 });
    }

    const isAllDay = body.allDay === true;

    const event = await prisma.event.update({
      where: { id },
      data: {
        title: body.title,
        description: body.description ?? null,
        startDate: body.startDate,
        startTime: isAllDay ? "00:00" : body.startTime,
        endDate: body.endDate || body.startDate,
        endTime: isAllDay ? "23:59" : body.endTime,
        allDay: isAllDay,
        color: body.color,
        category: body.category,
        recurrence: body.recurrence ?? null,
        recurrenceEnd: body.recurrenceEnd ?? null,
        weekdays: body.weekdays ?? null,
      },
    });

    // Sync to Google Calendar (blocking so changes are reflected immediately)
    try {
      await syncEventToGoogle(session.user.id, event);
    } catch (err) {
      console.error("[google-calendar] Sync error on update:", err);
    }

    return NextResponse.json({ ...event, isAllDay: event.allDay });
  } catch (error) {
    console.error("Error updating event:", error);
    return NextResponse.json({ error: "Failed to update event" }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;

    const { id } = await params;
    const url = new URL(request.url);
    const scope = url.searchParams.get("scope") || "all";
    const instanceDate = url.searchParams.get("instanceDate") || "";

    const existing = await prisma.event.findFirst({
      where: { id, userId: session.user.id },
    });

    if (!existing) {
      return NextResponse.json({ error: "Event not found" }, { status: 404 });
    }

    // Handle recurring event scopes
    if (existing.recurrence && scope !== "all") {
      if (scope === "single" && instanceDate) {
        // Add exception date — this occurrence will be skipped
        const currentExceptions = existing.exceptions ? existing.exceptions.split(",").map((d) => d.trim()) : [];
        if (!currentExceptions.includes(instanceDate)) {
          currentExceptions.push(instanceDate);
        }
        await prisma.event.update({
          where: { id },
          data: { exceptions: currentExceptions.join(",") },
        });
        return NextResponse.json({ success: true });
      }

      if (scope === "following" && instanceDate) {
        // Set recurrenceEnd to day before the instance
        const instanceDateObj = new Date(instanceDate + "T00:00:00");
        instanceDateObj.setDate(instanceDateObj.getDate() - 1);
        const newEnd = instanceDateObj.toISOString().split("T")[0];

        // If the end date is before or equal to start date, delete the whole event
        if (newEnd < existing.startDate) {
          if (existing.googleEventId) {
            deleteGoogleEvent(session.user.id, existing.googleEventId).catch((err) =>
              console.error("[google-calendar] Delete error:", err)
            );
          }
          await Promise.all([
            prisma.event.delete({ where: { id } }),
            prisma.notificationSchedule.deleteMany({
              where: { userId: session.user.id, category: "event_reminder", processed: false, qualifier: { startsWith: `${id}:` } },
            }),
          ]);
        } else {
          await prisma.event.update({
            where: { id },
            data: { recurrenceEnd: newEnd },
          });
        }
        return NextResponse.json({ success: true });
      }
    }

    // scope=all or non-recurring: delete entirely
    if (existing.googleEventId) {
      deleteGoogleEvent(session.user.id, existing.googleEventId).catch((err) =>
        console.error("[google-calendar] Delete error:", err)
      );
    }

    await Promise.all([
      prisma.event.delete({ where: { id } }),
      prisma.notificationSchedule.deleteMany({
        where: { userId: session.user.id, category: "event_reminder", processed: false, qualifier: { startsWith: `${id}:` } },
      }),
    ]);
    // Se este evento materializa uma entrega/prova Moodle (opt-in), cancela os alertas
    // push agendados dela (no-op para eventos comuns).
    await cancelAlertsForSource(session.user.id, existing.sourceType, existing.sourceId);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error deleting event:", error);
    return NextResponse.json({ error: "Failed to delete event" }, { status: 500 });
  }
}
