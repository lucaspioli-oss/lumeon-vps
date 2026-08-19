import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { requireActivePlan } from "@/lib/require-plan";
import {
  attachRecipeUserMeta,
  isRecipeKind,
  normalizeRecipeInput,
  recipeInclude,
  sanitizeFoodIds,
  toRecipeDTO,
} from "@/server/meals/recipeLibrary";

// Busca por nome TOKENIZADA: cada palavra precisa casar, mas não precisam ser
// contíguas — "panqueca banana" acha "Panqueca de banana" (mesma ideia de /foods).
function nameWhere(q: string) {
  const tokens = q.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return {};
  return { AND: tokens.map((t) => ({ name: { contains: t, mode: "insensitive" as const } })) };
}

// GET /api/meals/recipes?kind=&q=&filter=&limit=
// kind: recipe | meal (obrigatório) · filter: recent (default) | favorites | all
export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
    }
    const me = session.user.id;

    const sp = request.nextUrl.searchParams;
    const kind = sp.get("kind");
    if (!isRecipeKind(kind)) {
      return NextResponse.json({ ok: false, error: "kind inválido" }, { status: 400 });
    }

    const q = (sp.get("q") || "").trim();
    const filter = (sp.get("filter") || "recent").toLowerCase();

    let limit = parseInt(sp.get("limit") || "30", 10);
    if (!Number.isFinite(limit) || limit <= 0) limit = 30;
    limit = Math.min(limit, 100);

    // Composição é sempre do próprio usuário — não existe receita global.
    const mine = { userId: me, kind, ...nameWhere(q) };

    let recipes;
    if (filter === "favorites") {
      const favs = await prisma.recipeFavorite.findMany({
        where: { userId: me, recipe: mine },
        orderBy: { createdAt: "desc" },
        take: limit,
        include: { recipe: { include: recipeInclude } },
      });
      recipes = favs.map((f) => f.recipe);
    } else if (filter === "all") {
      recipes = await prisma.recipe.findMany({
        where: mine,
        orderBy: { name: "asc" },
        take: limit,
        include: recipeInclude,
      });
    } else {
      // recent: usadas primeiro, completando com as mais novas. O complemento não é
      // luxo — receita recém-criada ainda não tem RecipeUsage, e sem ele a aba
      // apareceria VAZIA logo depois de salvar a primeira.
      const usages = await prisma.recipeUsage.findMany({
        where: { userId: me, recipe: mine },
        orderBy: { lastUsedAt: "desc" },
        take: limit,
        include: { recipe: { include: recipeInclude } },
      });
      recipes = usages.map((u) => u.recipe);

      if (recipes.length < limit) {
        const usedIds = recipes.map((r) => r.id);
        const fill = await prisma.recipe.findMany({
          where: { ...mine, id: { notIn: usedIds } },
          orderBy: { createdAt: "desc" },
          take: limit - recipes.length,
          include: recipeInclude,
        });
        recipes = [...recipes, ...fill];
      }
    }

    return NextResponse.json({ ok: true, recipes: await attachRecipeUserMeta(recipes, me) });
  } catch (error) {
    console.error("Error listing recipes:", error);
    return NextResponse.json({ ok: false, error: "list_failed" }, { status: 500 });
  }
}

// POST /api/meals/recipes — cria composição (premium)
export async function POST(request: NextRequest) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const me = result.session.user.id;

    const body = await request.json();
    const parsed = normalizeRecipeInput(body);
    if (!parsed.ok) {
      return NextResponse.json({ ok: false, error: parsed.error }, { status: 400 });
    }
    const { items, ...recipeData } = parsed.data;

    const recipe = await prisma.recipe.create({
      data: {
        ...recipeData,
        userId: me,
        items: { create: await sanitizeFoodIds(items) },
      },
      include: recipeInclude,
    });

    return NextResponse.json({
      ok: true,
      recipe: toRecipeDTO(recipe, { isFavorite: false, useCount: 0, lastUsedAt: null }),
    });
  } catch (error) {
    console.error("Error creating recipe:", error);
    return NextResponse.json({ ok: false, error: "create_failed" }, { status: 500 });
  }
}
