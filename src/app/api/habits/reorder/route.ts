import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { requireActivePlan } from "@/lib/require-plan";

export async function POST(request: NextRequest) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;

    const body = await request.json();
    const { items } = body;

    if (!Array.isArray(items) || items.length === 0) {
      return NextResponse.json({ error: "Invalid items array" }, { status: 400 });
    }

    await prisma.$transaction(
      items.map((item: { id: string; position: number }) =>
        prisma.habit.update({
          where: { id: item.id, userId: session.user.id },
          data: { position: item.position },
        })
      )
    );

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error reordering habits:", error);
    return NextResponse.json({ error: "Failed to reorder habits" }, { status: 500 });
  }
}
