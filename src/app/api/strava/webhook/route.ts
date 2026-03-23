import { NextRequest, NextResponse } from "next/server";
import { syncStravaActivity } from "@/lib/strava-sync";
import { prisma } from "@/lib/db";
import { rateLimit, getClientIp } from "@/lib/rate-limit";

// GET — Strava subscription validation (public, no auth)
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const mode = searchParams.get("hub.mode");
  const token = searchParams.get("hub.verify_token");
  const challenge = searchParams.get("hub.challenge");

  if (mode === "subscribe" && token === process.env.STRAVA_VERIFY_TOKEN) {
    return NextResponse.json({ "hub.challenge": challenge });
  }

  return NextResponse.json({ error: "Forbidden" }, { status: 403 });
}

// POST — Receive activity events from Strava (public, no auth)
export async function POST(request: NextRequest) {
  try {
    // Rate limit by IP: max 30 requests per minute
    const ip = getClientIp(request);
    const rl = rateLimit(`strava-wh:${ip}`, 30, 60 * 1000);
    if (!rl.success) {
      return NextResponse.json({ ok: true }); // silently drop, return 200 to avoid retries
    }

    const body = await request.json();
    // body: { aspect_type: "create"|"update"|"delete", object_type: "activity"|"athlete", object_id: number, owner_id: number }

    if (body.object_type === "activity") {
      if (body.aspect_type === "create" || body.aspect_type === "update") {
        // Validate that owner_id is a registered Strava athlete before processing
        const integration = await prisma.stravaIntegration.findUnique({
          where: { stravaAthleteId: Number(body.owner_id) },
          select: { id: true },
        });
        if (!integration) {
          // Unknown athlete — ignore silently
          return NextResponse.json({ ok: true });
        }

        // Fire-and-forget — don't await
        syncStravaActivity(body.owner_id, body.object_id).catch((err) =>
          console.error("[strava-webhook] Sync failed:", err)
        );
      }
      // Skip delete events for now (deleteStravaActivity not yet implemented)
    }

    // Always return 200 to Strava
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[strava-webhook] Error processing webhook:", error);
    // Still return 200 to avoid Strava retries
    return NextResponse.json({ ok: true });
  }
}
