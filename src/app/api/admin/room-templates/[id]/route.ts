import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { isAdmin } from "@/lib/admin";

async function checkAdmin() {
  const session = await auth();
  if (!session?.user?.id) return null;

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { email: true },
  });

  if (!isAdmin(user?.email)) return null;
  return session.user.id;
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const adminId = await checkAdmin();
    if (!adminId) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { id } = await params;
    const body = await request.json();

    const template = await prisma.roomTemplate.update({
      where: { id },
      data: {
        ...(body.name !== undefined && { name: body.name }),
        ...(body.description !== undefined && { description: body.description }),
        ...(body.rarity !== undefined && { rarity: body.rarity }),
        ...(body.priceCoins !== undefined && { priceCoins: body.priceCoins }),
        ...(body.previewUrl !== undefined && { previewUrl: body.previewUrl }),
        ...(body.thumbnailUrl !== undefined && { thumbnailUrl: body.thumbnailUrl }),
        ...(body.available !== undefined && { available: body.available }),
        ...(body.featured !== undefined && { featured: body.featured }),
        ...(body.sortOrder !== undefined && { sortOrder: body.sortOrder }),
      },
    });

    return NextResponse.json({ template });
  } catch (error) {
    console.error("Error updating room template:", error);
    return NextResponse.json({ error: "Failed to update template" }, { status: 500 });
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const adminId = await checkAdmin();
    if (!adminId) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { id } = await params;

    // Check if any users have this template active
    const activeCount = await prisma.userRoom.count({
      where: { templateId: id },
    });

    if (activeCount > 0) {
      return NextResponse.json(
        { error: `${activeCount} usuário(s) usando este quarto. Desative primeiro.` },
        { status: 400 }
      );
    }

    await prisma.roomTemplate.delete({ where: { id } });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error deleting room template:", error);
    return NextResponse.json({ error: "Failed to delete template" }, { status: 500 });
  }
}
