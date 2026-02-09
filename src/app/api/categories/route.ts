import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { DEFAULT_CATEGORIES } from "@/lib/constants";

// GET /api/categories - Retorna todas as categorias do usuário
export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    let categories = await prisma.category.findMany({
      where: { userId: session.user.id },
      orderBy: [{ isDefault: "desc" }, { name: "asc" }],
    });

    // Se não existirem categorias, cria as padrões
    if (categories.length === 0) {
      const defaultCategories = DEFAULT_CATEGORIES.map((cat) => ({
        name: cat.name,
        emoji: cat.emoji,
        color: cat.color,
        isDefault: true,
        userId: session.user.id,
      }));

      await prisma.category.createMany({
        data: defaultCategories,
      });

      categories = await prisma.category.findMany({
        where: { userId: session.user.id },
        orderBy: [{ isDefault: "desc" }, { name: "asc" }],
      });
    }

    return NextResponse.json(categories);
  } catch (error) {
    console.error("Error fetching categories:", error);
    return NextResponse.json({ error: "Failed to fetch categories" }, { status: 500 });
  }
}
