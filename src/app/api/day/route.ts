import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { getServerDate } from "@/lib/server-date";

export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // SEGURANÇA: Usa data do servidor
    const date = getServerDate();

    const day = await prisma.day.findFirst({ 
      where: { date, userId: session.user.id } 
    });
    return NextResponse.json(day);
  } catch (error) {
    return NextResponse.json({ error: "Failed to fetch day" }, { status: 500 });
  }
}
