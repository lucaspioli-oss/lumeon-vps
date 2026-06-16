import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { requireActivePlan } from "@/lib/require-plan";
import { attachUserMeta, normalizeFoodInput, toFoodDTO } from "@/server/meals/foodLibrary";

// GET /api/meals/foods?q=&filter=&limit=
// filter: recent (default) | favorites | personal | all
export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
    }
    const me = session.user.id;

    const sp = request.nextUrl.searchParams;
    const q = (sp.get("q") || "").trim();
    const filter = (sp.get("filter") || "recent").toLowerCase();

    let limit = parseInt(sp.get("limit") || "30", 10);
    if (!Number.isFinite(limit) || limit <= 0) limit = 30;
    limit = Math.min(limit, 100);

    // Filtro textual reaproveitável (name/brand, case-insensitive).
    const qWhere: any = q
      ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { brand: { contains: q, mode: "insensitive" } }] }
      : undefined;

    let foods;
    if (filter === "recent") {
      const usages = await prisma.foodUsage.findMany({
        where: { userId: me, ...(qWhere ? { food: qWhere } : {}) },
        orderBy: { lastUsedAt: "desc" },
        take: limit,
        include: { food: true },
      });
      foods = usages.map((u) => u.food);
    } else if (filter === "favorites") {
      const favs = await prisma.foodFavorite.findMany({
        where: { userId: me, ...(qWhere ? { food: qWhere } : {}) },
        orderBy: { createdAt: "desc" },
        take: limit,
        include: { food: true },
      });
      foods = favs.map((f) => f.food);
    } else if (filter === "personal") {
      foods = await prisma.food.findMany({
        where: { userId: me, ...(qWhere ?? {}) },
        orderBy: { updatedAt: "desc" },
        take: limit,
      });
    } else {
      // all / busca: próprios do usuário + globais verificados
      foods = await prisma.food.findMany({
        where: {
          AND: [{ OR: [{ userId: me }, { userId: null, verified: true }] }, ...(qWhere ? [qWhere] : [])],
        },
        orderBy: [{ verified: "desc" }, { name: "asc" }],
        take: limit,
      });
    }

    const dto = await attachUserMeta(foods, me);
    return NextResponse.json({ ok: true, foods: dto });
  } catch (error) {
    console.error("Error listing foods:", error);
    return NextResponse.json({ ok: false, error: "list_failed" }, { status: 500 });
  }
}

// POST /api/meals/foods — cria alimento pessoal (premium)
export async function POST(request: NextRequest) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const me = result.session.user.id;

    const body = await request.json();
    const parsed = normalizeFoodInput(body);
    if (!parsed.ok) {
      return NextResponse.json({ ok: false, error: parsed.error }, { status: 400 });
    }

    const food = await prisma.food.create({
      data: { ...parsed.data, userId: me, source: "user", verified: false },
    });

    return NextResponse.json({
      ok: true,
      food: toFoodDTO(food, { isFavorite: false, useCount: 0, lastUsedAt: null }),
    });
  } catch (error) {
    console.error("Error creating food:", error);
    return NextResponse.json({ ok: false, error: "create_failed" }, { status: 500 });
  }
}
