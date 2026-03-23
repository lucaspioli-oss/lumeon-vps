import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { prisma } from "@/lib/db";
import { getOAuth2Client, syncAllLocalEventsToGoogle } from "@/lib/google-calendar";
import { google } from "googleapis";
import { checkBadges } from "@/lib/badges";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const code = searchParams.get("code");
    const state = searchParams.get("state"); // userId
    const error = searchParams.get("error");

    if (error) {
      return NextResponse.redirect(
        new URL("/agenda?gcal=error&reason=" + error, process.env.NEXTAUTH_URL!)
      );
    }

    if (!code || !state) {
      return NextResponse.redirect(
        new URL("/agenda?gcal=error&reason=missing_params", process.env.NEXTAUTH_URL!)
      );
    }

    const userId = state;

    // Verify user exists
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      return NextResponse.redirect(
        new URL("/agenda?gcal=error&reason=invalid_user", process.env.NEXTAUTH_URL!)
      );
    }

    // Exchange code for tokens
    const oauth2Client = getOAuth2Client();
    const { tokens } = await oauth2Client.getToken(code);

    if (!tokens.access_token || !tokens.refresh_token) {
      return NextResponse.redirect(
        new URL("/agenda?gcal=error&reason=no_tokens", process.env.NEXTAUTH_URL!)
      );
    }

    // Get user's email from Google
    oauth2Client.setCredentials(tokens);
    const oauth2 = google.oauth2({ version: "v2", auth: oauth2Client });
    let email: string | null = null;
    try {
      const userInfo = await oauth2.userinfo.get();
      email = userInfo.data.email || null;
    } catch {
      // Not critical
    }

    // Verifica se já havia uma integração anterior (e com qual email)
    const existing = await prisma.googleCalendarIntegration.findUnique({
      where: { userId },
      select: { email: true },
    });
    const sameAccount = existing?.email && email && existing.email === email;
    const accountChanged = existing?.email && email && existing.email !== email;

    // Upsert integration
    await prisma.googleCalendarIntegration.upsert({
      where: { userId },
      create: {
        id: crypto.randomUUID(),
        userId,
        accessToken: tokens.access_token,
        refreshToken: tokens.refresh_token,
        tokenExpiry: new Date(tokens.expiry_date || Date.now() + 3600 * 1000),
        email,
        updatedAt: new Date(),
      },
      update: {
        accessToken: tokens.access_token,
        refreshToken: tokens.refresh_token,
        tokenExpiry: new Date(tokens.expiry_date || Date.now() + 3600 * 1000),
        email,
        updatedAt: new Date(),
      },
    });

    // Award badge for connecting Google Calendar (non-blocking)
    checkBadges(userId, "google_calendar").catch(() => {});

    // Verifica se já existem eventos vinculados ao Google (indica que usuário já conectou antes)
    const hasLinkedEvents = await prisma.event.count({
      where: { userId, googleEventId: { not: null } },
    }).then((c) => c > 0);

    if (sameAccount || hasLinkedEvents) {
      // Mesma conta reconectada (ou já havia eventos vinculados) — não re-sincroniza
      console.log(`[google-calendar] Reconectado com mesma conta (${email}), pulando sync.`);
    } else {
      if (accountChanged) {
        // Mudou de conta — limpa IDs antigos para forçar re-push na nova conta
        await prisma.event.updateMany({
          where: { userId, googleEventId: { not: null } },
          data: { googleEventId: null },
        });
        console.log(`[google-calendar] Conta trocada (${existing?.email} → ${email}), limpando IDs e re-sincronizando.`);
      }
      // Primeira vez — sincroniza eventos locais para o Google
      syncAllLocalEventsToGoogle(userId).catch((err) =>
        console.error("[google-calendar] Initial sync error:", err)
      );
    }

    return NextResponse.redirect(
      new URL("/agenda?gcal=success", process.env.NEXTAUTH_URL!)
    );
  } catch (error) {
    console.error("Google Calendar callback error:", error);
    return NextResponse.redirect(
      new URL("/agenda?gcal=error&reason=callback_failed", process.env.NEXTAUTH_URL!)
    );
  }
}
