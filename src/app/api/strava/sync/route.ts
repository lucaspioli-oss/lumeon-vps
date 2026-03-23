import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { syncRecentActivities } from "@/lib/strava-sync";

export async function POST() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const count = await syncRecentActivities(session.user.id, 30);
    return NextResponse.json({ ok: true, synced: count });
  } catch (error) {
    console.error("Strava sync error:", error);
    return NextResponse.json({ error: "Failed to sync activities" }, { status: 500 });
  }
}
