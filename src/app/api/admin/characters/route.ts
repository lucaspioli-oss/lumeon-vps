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

    const characters = await prisma.characterTemplate.findMany({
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

    return NextResponse.json({ characters });
  } catch (error) {
    console.error("Error fetching characters:", error);
    return NextResponse.json({ error: "Failed to fetch characters" }, { status: 500 });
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
    const {
      name, slug, description, rarity, priceCoins, requiredLevel,
      previewUrl, thumbnailUrl, blendFile, frames, fps,
      spawnZ, spawnRotZ, collectionHint, isStarter, starterGender,
      available, featured, sortOrder,
    } = body;

    if (!name || !slug || !previewUrl || !blendFile) {
      return NextResponse.json({ error: "name, slug, previewUrl e blendFile obrigatórios" }, { status: 400 });
    }

    const character = await prisma.characterTemplate.create({
      data: {
        name,
        slug,
        description: description || null,
        rarity: rarity || "common",
        priceCoins: priceCoins ?? 0,
        requiredLevel: requiredLevel ?? 1,
        previewUrl,
        thumbnailUrl: thumbnailUrl || null,
        blendFile,
        frames: frames ?? 134,
        fps: fps ?? 24,
        spawnZ: spawnZ ?? 0,
        spawnRotZ: spawnRotZ ?? 0,
        collectionHint: collectionHint || null,
        isStarter: isStarter ?? false,
        starterGender: starterGender || null,
        available: available ?? true,
        featured: featured ?? false,
        sortOrder: sortOrder ?? 0,
      },
    });

    return NextResponse.json({ character }, { status: 201 });
  } catch (error) {
    console.error("Error creating character:", error);
    return NextResponse.json({ error: "Failed to create character" }, { status: 500 });
  }
}
