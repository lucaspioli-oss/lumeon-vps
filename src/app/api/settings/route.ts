import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";

export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const settings = await prisma.settings.upsert({
      where: { userId: session.user.id },
      create: { userId: session.user.id, checkInTime: "06:00", checkOutTime: "22:00" },
      update: {},
    });
    return NextResponse.json(settings);
  } catch (error) {
    return NextResponse.json({ error: "Failed to fetch settings" }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const settings = await prisma.settings.upsert({
      where: { userId: session.user.id },
      create: {
        userId: session.user.id,
        checkInTime: body.checkInTime,
        checkOutTime: body.checkOutTime,
      },
      update: {
        checkInTime: body.checkInTime,
        checkOutTime: body.checkOutTime,
      },
    });
    return NextResponse.json(settings);
  } catch (error) {
    return NextResponse.json({ error: "Failed to update settings" }, { status: 500 });
  }
}
