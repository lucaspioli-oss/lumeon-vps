import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";

export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const logs = await prisma.notificationLog.findMany({
      where: { userId: session.user.id },
      orderBy: { createdAt: "desc" },
      take: 50,
      select: {
        id: true,
        category: true,
        title: true,
        body: true,
        status: true,
        sentAt: true,
        createdAt: true,
      },
    });

    return NextResponse.json(logs);
  } catch (error) {
    return NextResponse.json(
      { error: "Falha ao buscar histórico" },
      { status: 500 }
    );
  }
}
