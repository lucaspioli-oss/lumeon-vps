import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";

export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const date = searchParams.get("date");
    const year = searchParams.get("year");
    const month = searchParams.get("month");

    if (date) {
      const completions = await prisma.completion.findMany({
        where: { date, userId: session.user.id },
      });
      return NextResponse.json(completions);
    }

    if (year && month) {
      const monthNum = String(Number(month) + 1).padStart(2, "0");
      const startDate = year + "-" + monthNum + "-01";
      const endDate = year + "-" + monthNum + "-31";

      const completions = await prisma.completion.findMany({
        where: {
          userId: session.user.id,
          date: {
            gte: startDate,
            lte: endDate,
          },
        },
      });
      return NextResponse.json(completions);
    }

    const completions = await prisma.completion.findMany({
      where: { userId: session.user.id }
    });
    return NextResponse.json(completions);
  } catch (error) {
    return NextResponse.json({ error: "Failed to fetch completions" }, { status: 500 });
  }
}
