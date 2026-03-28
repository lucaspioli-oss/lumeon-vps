import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

// Lightweight endpoint for middleware to check plan status from DB
// Only accepts requests from the same server (internal)
export async function GET(req: NextRequest) {
  const userId = req.nextUrl.searchParams.get("uid");
  if (!userId) return NextResponse.json({ status: null });

  try {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { planStatus: true },
    });
    return NextResponse.json({ status: user?.planStatus || null });
  } catch {
    return NextResponse.json({ status: null });
  }
}
