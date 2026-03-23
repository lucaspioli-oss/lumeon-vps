import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const integration = await prisma.googleCalendarIntegration.findUnique({
      where: { userId: session.user.id },
      select: { email: true, calendarId: true, createdAt: true },
    });

    return NextResponse.json({
      connected: !!integration,
      email: integration?.email || null,
      calendarId: integration?.calendarId || null,
    });
  } catch (error) {
    return NextResponse.json({ connected: false });
  }
}
