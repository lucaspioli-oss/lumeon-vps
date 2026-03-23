import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { checkBadges } from "@/lib/badges";

const ALLOWED_TRIGGERS = ["page_visit", "profile", "night_usage"];

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const { trigger, context } = body;

    if (!ALLOWED_TRIGGERS.includes(trigger)) {
      return NextResponse.json({ error: "Invalid trigger" }, { status: 400 });
    }

    const newBadges = await checkBadges(session.user.id, trigger, context);

    return NextResponse.json({
      newBadges: newBadges.map(u => ({
        ...u.badge,
        unlockedAt: u.unlockedAt.toISOString(),
      })),
    });
  } catch (error) {
    return NextResponse.json({ error: "Failed to check badges" }, { status: 500 });
  }
}
