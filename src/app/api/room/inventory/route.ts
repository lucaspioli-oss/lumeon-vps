import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";

export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const [purchases, activeRoom] = await Promise.all([
      prisma.userRoomPurchase.findMany({
        where: { userId: session.user.id },
        include: {
          template: {
            select: {
              id: true,
              name: true,
              description: true,
              rarity: true,
              priceCoins: true,
              previewUrl: true,
              thumbnailUrl: true,
              sortOrder: true,
            },
          },
        },
        orderBy: { purchasedAt: "desc" },
      }),
      prisma.userRoom.findUnique({
        where: { userId: session.user.id },
        select: { templateId: true },
      }),
    ]);

    const inventory = purchases.map((p) => ({
      ...p.template,
      isActive: activeRoom?.templateId === p.template.id,
      purchasedAt: p.purchasedAt,
      isFreeGift: p.isFreeGift,
    }));

    return NextResponse.json({ inventory });
  } catch (error) {
    console.error("Error fetching room inventory:", error);
    return NextResponse.json({ error: "Failed to fetch inventory" }, { status: 500 });
  }
}
