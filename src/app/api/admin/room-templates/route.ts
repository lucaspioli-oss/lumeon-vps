import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { isAdmin } from "@/lib/admin";

export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const currentUser = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { email: true },
    });

    if (!isAdmin(currentUser?.email)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const templates = await prisma.roomTemplate.findMany({
      orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
      include: {
        _count: {
          select: {
            purchases: true,
            activeUsers: true,
          },
        },
      },
    });

    return NextResponse.json({ templates });
  } catch (error) {
    console.error("Error fetching room templates:", error);
    return NextResponse.json({ error: "Failed to fetch templates" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const currentUser = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { email: true },
    });

    if (!isAdmin(currentUser?.email)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = await request.json();
    const { name, description, rarity, priceCoins, previewUrl, thumbnailUrl, available, featured, sortOrder } = body;

    if (!name || !previewUrl) {
      return NextResponse.json({ error: "name e previewUrl obrigatórios" }, { status: 400 });
    }

    const template = await prisma.roomTemplate.create({
      data: {
        name,
        description: description || null,
        rarity: rarity || "common",
        priceCoins: priceCoins ?? 0,
        previewUrl,
        thumbnailUrl: thumbnailUrl || null,
        available: available ?? true,
        featured: featured ?? false,
        sortOrder: sortOrder ?? 0,
      },
    });

    return NextResponse.json({ template }, { status: 201 });
  } catch (error) {
    console.error("Error creating room template:", error);
    return NextResponse.json({ error: "Failed to create template" }, { status: 500 });
  }
}
