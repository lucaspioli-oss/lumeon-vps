import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { DEFAULT_CATEGORIES } from "@/lib/constants";
import { requireActivePlan } from "@/lib/require-plan";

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

// POST /api/categories - Cria uma categoria customizada
export async function POST(request: Request) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;

    const body = await request.json();
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const emoji = typeof body.emoji === "string" ? body.emoji.trim() : "📌";
    const color = typeof body.color === "string" ? body.color.trim() : "#6366f1";

    if (!name || name.length > 40) {
      return NextResponse.json({ error: "Nome inválido" }, { status: 400 });
    }

    // Verifica duplicata
    const existing = await prisma.category.findFirst({
      where: { userId: session.user.id, name: { equals: name, mode: "insensitive" } },
    });
    if (existing) {
      return NextResponse.json({ error: "Categoria já existe", category: existing }, { status: 409 });
    }

    const category = await prisma.category.create({
      data: {
        name,
        emoji,
        color,
        isDefault: false,
        userId: session.user.id,
      },
    });

    return NextResponse.json(category, { status: 201 });
  } catch (error) {
    console.error("Error creating category:", error);
    return NextResponse.json({ error: "Failed to create category" }, { status: 500 });
  }
}
