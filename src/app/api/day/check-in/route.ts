import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const { date } = body;

    const existing = await prisma.day.findFirst({
      where: { date, userId: session.user.id }
    });

    let day;
    if (existing) {
      day = await prisma.day.update({
        where: { id: existing.id },
        data: {
          checkInAt: new Date(),
          status: "active",
        },
      });
    } else {
      day = await prisma.day.create({
        data: {
          date,
          userId: session.user.id,
          checkInAt: new Date(),
          status: "active",
        },
      });
    }

    return NextResponse.json(day);
  } catch (error) {
    return NextResponse.json({ error: "Failed to check in" }, { status: 500 });
  }
}
