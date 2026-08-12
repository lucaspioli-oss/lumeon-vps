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

// Normaliza para comparação: minúsculas + sem acentos ("maçã" → "maca").
function normalizeText(s: string): string {
  return s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "") // remove diacríticos combinantes
    .toLowerCase()
    .trim();
}

const WORD_SEP = /[\s,;/()\-]+/;

// Score de UM token da query contra um texto normalizado. Início do texto >
// palavra inteira > palavra-prefixo > substring solta no meio.
function tokenScore(t: string, words: string[], qt: string): number {
  if (t.startsWith(qt)) return 70; // "leite, de vaca..." começa com "leite"
  if (words.includes(qt)) return 60; // "vitamina de banana" tem a palavra "banana"
  if (words.some((w) => w.startsWith(qt))) return 40; // "bananada" começa com "banana"
  if (t.includes(qt)) return 20; // substring no meio de uma palavra
  return 0;
}

// Relevância de um alimento contra a query tokenizada. Frase inteira exata/prefixo
// num campo de nome ganha; senão TODOS os tokens precisam casar em algum campo
// (nomes valem cheio, marca vale menos) e o score é a média por token. Assim
// "leite desnatado" ranqueia "Leite, de vaca, desnatado, UHT" (começa com "leite")
// acima de "Iogurte, natural, leite desnatado" (tokens só no meio do nome).
function relevanceScore(food: any, nq: string, nqTokens: string[]): number {
  const names: string[] = [food.name, food.namePt, food.nameEn, food.nameEs]
    .filter(Boolean)
    .map(normalizeText);
  if (names.some((t) => t === nq)) return 100; // "banana" === "banana"
  if (names.some((t) => t.startsWith(nq))) return 80; // "banana-prata" começa com "banana"
  const nameWords = names.map((t) => t.split(WORD_SEP).filter(Boolean));
  const brand = food.brand ? normalizeText(food.brand) : null;
  const brandWords = brand ? brand.split(WORD_SEP).filter(Boolean) : [];
  const perToken = nqTokens.map((qt) => {
    let best = 0;
    for (let i = 0; i < names.length; i++) best = Math.max(best, tokenScore(names[i], nameWords[i], qt));
    if (brand) best = Math.max(best, Math.min(tokenScore(brand, brandWords, qt), 50));
    return best;
  });
  if (perToken.some((s) => s === 0)) return 0; // algum token não casou em campo nenhum
  return perToken.reduce((a, b) => a + b, 0) / perToken.length;
}

// Reordena o pool por relevância (desc) → verificados → nome mais curto → alfabético.
// Resolve o problema da ordenação alfabética pura, que jogava "Alimento para
// bebês... banana" acima de "Banana" só porque "A" < "B".
function rankFoods(foods: any[], q: string, locale: string): any[] {
  const nq = normalizeText(q);
  const nqTokens = nq.split(WORD_SEP).filter(Boolean);
  const displayName = (f: any): string =>
    (locale === "en" ? f.nameEn : locale === "es" ? f.nameEs : f.namePt) || f.namePt || f.name || "";
  const scored = foods.map((f) => ({
    f,
    score: relevanceScore(f, nq, nqTokens),
    dn: displayName(f),
  }));
  scored.sort((a, b) => {
    if (a.score !== b.score) return b.score - a.score;
    const byVerified = (b.f.verified ? 1 : 0) - (a.f.verified ? 1 : 0);
    if (byVerified !== 0) return byVerified;
    if (a.dn.length !== b.dn.length) return a.dn.length - b.dn.length;
    return a.dn.localeCompare(b.dn);
  });
  return scored.map((s) => s.f);
}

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
      if (qWhere) foods = rankFoods(foods, q, locale).slice(0, limit);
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
