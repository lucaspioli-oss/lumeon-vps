import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { requireActivePlan } from "@/lib/require-plan";
import { attachUserMeta, groupVariants, normalizeFoodInput, rankFoods, scoreFoods, toFoodDTO } from "@/server/meals/foodLibrary";
import { searchOffProducts, type FoodCore } from "@/server/meals/openFoodFacts";
import { getServerLocale } from "@/lib/server-locale";

// Frente A (OFF on-demand): só dispara quando a busca textual local é esparsa.
const OFF_ONDEMAND_MIN_Q = 2; // ignora queries muito curtas (ruído + rate limit)
const OFF_ONDEMAND_THRESHOLD = 8; // local trouxe menos que isto → complementa com OFF ao vivo

// Busca textual/relevância (normalizeText, relevanceScore, rankFoods) vive em
// @/server/meals/foodLibrary — o resolvedor de refeições do bot usa o mesmo
// ranking, então a busca da UI e a do WhatsApp não divergem.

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

    // Filtro textual reaproveitável, TOKENIZADO: cada palavra da query precisa
    // casar em algum campo (nomes em qualquer idioma + brand, case-insensitive),
    // mas não precisam ser contíguas nem no mesmo campo. Antes a frase inteira
    // era um único `contains`, então "leite desnatado" não achava
    // "Leite, de vaca, desnatado, UHT" (vírgulas no meio) — só nomes com a frase
    // literal, tipo "Iogurte, natural, leite desnatado".
    const qTokens = q.split(/\s+/).filter(Boolean);
    const qWhere: any = qTokens.length
      ? {
          AND: qTokens.map((t) => ({
            OR: [
              { name: { contains: t, mode: "insensitive" } },
              { namePt: { contains: t, mode: "insensitive" } },
              { nameEn: { contains: t, mode: "insensitive" } },
              { nameEs: { contains: t, mode: "insensitive" } },
              { brand: { contains: t, mode: "insensitive" } },
            ],
          })),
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
      // Com busca textual, puxa um POOL maior de candidatos e reordena por
      // relevância em memória (ver rankFoods): o `contains` casa "banana" em
      // qualquer ponto do texto, então sem ranking papinhas tipo "Alimento para
      // bebês... banana" subiam só por ordem alfabética ("A" < "B"). Sem query,
      // mantém o comportamento antigo (verificados primeiro, alfabético).
      const poolSize = qWhere ? Math.min(Math.max(limit * 5, 100), 300) : limit;
      foods = await prisma.food.findMany({
        where: { AND: [globalOrMine, ...(qWhere ? [qWhere] : [])] },
        orderBy: [{ verified: "desc" }, { name: "asc" }],
        take: poolSize,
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
            take: poolSize,
          });
        }
      }

      // Reordena o pool por relevância e corta no limite final (só com busca textual).
      // Antes disso, os RECENTES que casam com a busca sobem em bloco para o topo:
      // quem já registrou "Arroz, cozido" três vezes esta semana quer achá-lo na
      // hora, não caçá-lo no meio de 8 mil itens genéricos da TACO/USDA. Os recentes
      // vêm direto do FoodUsage (não dependem de estar no pool paginado do catálogo).
      if (qWhere) {
        const usages = await prisma.foodUsage.findMany({
          where: { userId: me, food: qWhere },
          orderBy: { lastUsedAt: "desc" },
          take: limit,
          include: { food: true },
        });
        // Dentro do bloco: relevância desc; empate mantém a ordem do findMany
        // (lastUsedAt desc) porque Array.sort é estável — logo, desempate por recência.
        const recentFirst = scoreFoods(
          usages.map((u) => u.food),
          q
        )
          .filter((s) => s.score > 0)
          .sort((a, b) => b.score - a.score)
          .map((s) => s.food);

        const recentIds = new Set(recentFirst.map((f) => f.id));
        // groupVariants só no catálogo: o bloco de recentes é a resposta direta
        // à busca e não deve ser reordenado por agrupamento.
        const rest = groupVariants(
          rankFoods(foods, q, locale).filter((f) => !recentIds.has(f.id)),
          locale
        );
        foods = [...recentFirst, ...rest].slice(0, limit);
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
