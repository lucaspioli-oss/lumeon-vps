import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { requireActivePlan } from "@/lib/require-plan";
import { attachUserMeta, normalizeFoodInput, toFoodDTO } from "@/server/meals/foodLibrary";
import { searchOffProducts, type FoodCore } from "@/server/meals/openFoodFacts";
import { getServerLocale } from "@/lib/server-locale";

// Frente A (OFF on-demand): só dispara quando a busca textual local é esparsa.
const OFF_ONDEMAND_MIN_Q = 2; // ignora queries muito curtas (ruído + rate limit)
const OFF_ONDEMAND_THRESHOLD = 8; // local trouxe menos que isto → complementa com OFF ao vivo

/**
 * Materializa resultados do OpenFoodFacts como alimentos GLOBAIS pesquisáveis.
 * id determinístico `off:<barcode>` + upsert: idempotente e tolerante a corrida
 * (duas buscas simultâneas pelo mesmo produto não duplicam — o seed-foods off-bulk
 * usa o mesmo id). Nunca verified. Falha de upsert individual nunca derruba a busca.
 */
async function materializeOffFoods(cores: FoodCore[]): Promise<void> {
  await Promise.all(
    cores.map((c) =>
      prisma.food
        .upsert({
          where: { id: `off:${c.barcode}` },
          update: {}, // já materializado → não sobrescreve (preserva curadoria futura)
          create: {
            id: `off:${c.barcode}`,
            userId: null,
            name: c.name,
            namePt: c.name, // placeholder pt-BR; nomes por idioma do OFF entram na Fase 5
            brand: c.brand,
            unit: "g",
            portionQty: 100,
            caloriesKcal: c.caloriesKcal,
            proteinG: c.proteinG,
            carbsG: c.carbsG,
            fatG: c.fatG,
            source: "openfoodfacts",
            barcode: c.barcode,
            verified: false,
          },
        })
        .catch(() => undefined)
    )
  );
}

// GET /api/meals/foods?q=&filter=&limit=
// filter: recent (default) | favorites | personal | all
export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
    }
    const me = session.user.id;
    const locale = await getServerLocale();

    const sp = request.nextUrl.searchParams;
    const q = (sp.get("q") || "").trim();
    const filter = (sp.get("filter") || "recent").toLowerCase();

    let limit = parseInt(sp.get("limit") || "30", 10);
    if (!Number.isFinite(limit) || limit <= 0) limit = 30;
    limit = Math.min(limit, 100);

    // Filtro textual reaproveitável (nomes em qualquer idioma + brand, case-insensitive).
    const qWhere: any = q
      ? {
          OR: [
            { name: { contains: q, mode: "insensitive" } },
            { namePt: { contains: q, mode: "insensitive" } },
            { nameEn: { contains: q, mode: "insensitive" } },
            { nameEs: { contains: q, mode: "insensitive" } },
            { brand: { contains: q, mode: "insensitive" } },
          ],
        }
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
      // all / busca: próprios do usuário + TODOS os globais. WHERE ampliado:
      // antes só `userId: null, verified: true`; agora qualquer `userId: null`,
      // então globais do OFF (verified=false, do off-bulk ou da Frente A) também
      // aparecem na busca. Outros usuários (userId != me) seguem invisíveis.
      const globalOrMine = { OR: [{ userId: me }, { userId: null }] };
      foods = await prisma.food.findMany({
        where: { AND: [globalOrMine, ...(qWhere ? [qWhere] : [])] },
        orderBy: [{ verified: "desc" }, { name: "asc" }],
        take: limit,
      });

      // Frente A — complemento OFF on-demand: quando a busca textual traz pouco
      // do catálogo local, consulta o OpenFoodFacts AO VIVO, materializa os
      // resultados como Food globais (verified=false) e devolve já incluindo-os.
      // Poucas chamadas (só quando local < THRESHOLD) → abaixo do rate limit do OFF.
      if (q.length >= OFF_ONDEMAND_MIN_Q && foods.length < OFF_ONDEMAND_THRESHOLD) {
        const cores = await searchOffProducts(q, { limit: 20 });
        if (cores.length > 0) {
          await materializeOffFoods(cores);
          const offIds = cores.map((c) => `off:${c.barcode}`);
          // Reconsulta incluindo explicitamente os ids recém-materializados: o OFF
          // casa por tokens, então um produto pode não conter `q` como substring —
          // o `id IN` garante que o que veio do OFF apareça nesta resposta.
          foods = await prisma.food.findMany({
            where: { AND: [globalOrMine, { OR: [qWhere, { id: { in: offIds } }] }] },
            orderBy: [{ verified: "desc" }, { name: "asc" }],
            take: limit,
          });
        }
      }
    }

    const dto = await attachUserMeta(foods, me, locale);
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

    const locale = await getServerLocale();
    return NextResponse.json({
      ok: true,
      food: toFoodDTO(food, { isFavorite: false, useCount: 0, lastUsedAt: null }, locale),
    });
  } catch (error) {
    console.error("Error creating food:", error);
    return NextResponse.json({ ok: false, error: "create_failed" }, { status: 500 });
  }
}
