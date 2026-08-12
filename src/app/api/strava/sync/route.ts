import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { syncRecentActivities } from "@/lib/strava-sync";
import { requireActivePlan } from "@/lib/require-plan";

export async function POST() {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;

    const count = await syncRecentActivities(session.user.id, 30);
    return NextResponse.json({ ok: true, synced: count });
  } catch (error) {
    console.error("Strava sync error:", error);
    return NextResponse.json({ error: "Failed to sync activities" }, { status: 500 });
  }
}
