import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { prisma } from "@/lib/db";
import { exchangeStravaCode } from "@/lib/strava";
import { syncRecentActivities } from "@/lib/strava-sync";
import { checkBadges } from "@/lib/badges";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const code = searchParams.get("code");
    const state = searchParams.get("state"); // userId
    const error = searchParams.get("error");

    if (error) {
      return NextResponse.redirect(
        new URL("/training?tab=cardio&strava=error&reason=" + error, process.env.NEXTAUTH_URL!)
      );
    }

    if (!code || !state) {
      return NextResponse.redirect(
        new URL("/training?tab=cardio&strava=error&reason=missing_params", process.env.NEXTAUTH_URL!)
      );
    }

    const userId = state;

    // Verify user exists
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      return NextResponse.redirect(
        new URL("/training?tab=cardio&strava=error&reason=invalid_user", process.env.NEXTAUTH_URL!)
      );
    }

    // Exchange code for tokens
    const tokens = await exchangeStravaCode(code);

    if (!tokens.access_token || !tokens.refresh_token) {
      return NextResponse.redirect(
        new URL("/training?tab=cardio&strava=error&reason=no_tokens", process.env.NEXTAUTH_URL!)
      );
    }

    // Upsert integration
    await prisma.stravaIntegration.upsert({
      where: { userId },
      create: {
        id: crypto.randomUUID(),
        userId,
        stravaAthleteId: tokens.athlete.id,
        accessToken: tokens.access_token,
        refreshToken: tokens.refresh_token,
        tokenExpiry: new Date(tokens.expires_at * 1000),
        firstName: tokens.athlete.firstname || null,
        lastName: tokens.athlete.lastname || null,
        profileImageUrl: tokens.athlete.profile || null,
        updatedAt: new Date(),
      },
      update: {
        stravaAthleteId: tokens.athlete.id,
        accessToken: tokens.access_token,
        refreshToken: tokens.refresh_token,
        tokenExpiry: new Date(tokens.expires_at * 1000),
        firstName: tokens.athlete.firstname || null,
        lastName: tokens.athlete.lastname || null,
        profileImageUrl: tokens.athlete.profile || null,
        updatedAt: new Date(),
      },
    });

    // Award Strava badge (non-blocking)
    checkBadges(userId, "strava").catch(() => {});

    // Sync recent activities in background (non-blocking)
    syncRecentActivities(userId, 30).catch((err) =>
      console.error("[strava] Initial sync error:", err)
    );

    return NextResponse.redirect(
      new URL("/training?tab=cardio&strava=success", process.env.NEXTAUTH_URL!)
    );
  } catch (error) {
    console.error("Strava callback error:", error);
    return NextResponse.redirect(
      new URL("/training?tab=cardio&strava=error&reason=callback_failed", process.env.NEXTAUTH_URL!)
    );
  }
}
