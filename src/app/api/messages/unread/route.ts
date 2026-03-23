import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const userId = session.user.id;

  const count = await prisma.message.count({
    where: {
      senderId: { not: userId },
      readAt: null,
      conversation: {
        OR: [{ user1Id: userId }, { user2Id: userId }],
      },
    },
  });

  return NextResponse.json({ count });
}
