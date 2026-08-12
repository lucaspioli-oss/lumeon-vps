import { prisma } from "@/lib/db";
import type { Food } from "@prisma/client";
import { defaultLocale, type Locale } from "@/i18n/config";

// Biblioteca de Alimentos (página "Comida").
// Macros sempre por PORÇÃO BASE (portionQty + unit). O cliente escala por
// quantidade / portionQty. kcal validado no servidor via 4/4/9 quando ausente.

export type FoodDTO = {
  id: string;
  name: string; // resolvido para o locale do request (fallback pt-BR → name legado)
  namePt: string | null;
  nameEn: string | null;
  nameEs: string | null;
  brand: string | null;
  unit: string;
  portionQty: number;
  caloriesKcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number | null;
  sugarG: number | null;
  sodiumMg: number | null;
  calciumMg: number | null;
  ironMg: number | null;
  source: string;
  barcode: string | null;
  verified: boolean;
  isFavorite: boolean;
  useCount: number;
  lastUsedAt: string | null;
};

type UserMeta = { isFavorite: boolean; useCount: number; lastUsedAt: string | null };

function num(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

/** Macro opcional: arredonda a 1 casa e nunca negativa; ausente vira null. */
function optMicro(v: unknown): number | null {
  const n = num(v);
  return n === null ? null : round1(Math.max(0, n));
}

function str(v: unknown): string | null {
  return typeof v === "string" && v.trim() ? v.trim() : null;
}

export type NormalizedFoodInput = {
  name: string;
  namePt: string;
  nameEn: string | null;
  nameEs: string | null;
  brand: string | null;
  unit: string;
  portionQty: number;
  caloriesKcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number | null;
  sugarG: number | null;
  sodiumMg: number | null;
  calciumMg: number | null;
  ironMg: number | null;
  barcode: string | null;
};

/**
 * Valida + normaliza o corpo de criação/edição de um alimento.
 * Regras: nome obrigatório; portionQty > 0; ao menos uma macro/kcal > 0;
 * macros a 1 casa, kcal inteiro; kcal ausente/0 é calculado via 4/4/9.
 */
export function normalizeFoodInput(
  body: unknown
): { ok: true; data: NormalizedFoodInput } | { ok: false; error: string } {
  const b = (body ?? {}) as Record<string, unknown>;

  const name = str(b.name);
  if (!name) return { ok: false, error: "Nome é obrigatório" };

  const unit = str(b.unit) ?? "g";

  let portionQty = num(b.portionQty);
  if (portionQty === null) portionQty = 100;
  if (portionQty <= 0) return { ok: false, error: "portionQty deve ser maior que 0" };

  const proteinG = round1(Math.max(0, num(b.proteinG) ?? 0));
  const carbsG = round1(Math.max(0, num(b.carbsG) ?? 0));
  const fatG = round1(Math.max(0, num(b.fatG) ?? 0));

  let caloriesKcal = num(b.caloriesKcal);
  if (caloriesKcal === null || caloriesKcal <= 0) {
    caloriesKcal = Math.round(proteinG * 4 + carbsG * 4 + fatG * 9);
  } else {
    caloriesKcal = Math.round(caloriesKcal);
  }

  if (caloriesKcal <= 0 && proteinG <= 0 && carbsG <= 0 && fatG <= 0) {
    return { ok: false, error: "Informe ao menos uma macro ou calorias maior que 0" };
  }

  return {
    ok: true,
    data: {
      name,
      namePt: name, // alimento criado pelo usuário: pt-BR = texto digitado (fallback)
      nameEn: str(b.nameEn),
      nameEs: str(b.nameEs),
      brand: str(b.brand),
      unit,
      portionQty: round1(portionQty),
      caloriesKcal,
      proteinG,
      carbsG,
      fatG,
      fiberG: optMicro(b.fiberG),
      sugarG: optMicro(b.sugarG),
      sodiumMg: optMicro(b.sodiumMg),
      calciumMg: optMicro(b.calciumMg),
      ironMg: optMicro(b.ironMg),
      barcode: str(b.barcode),
    },
  };
}

/** Nome do alimento resolvido para o locale (fallback: namePt → name legado). */
export function resolveFoodName(
  food: { name: string; namePt?: string | null; nameEn?: string | null; nameEs?: string | null },
  locale: Locale
): string {
  const byLocale = locale === "en" ? food.nameEn : locale === "es" ? food.nameEs : food.namePt;
  return byLocale ?? food.namePt ?? food.name;
}

export function toFoodDTO(food: Food, meta: UserMeta, locale: Locale = defaultLocale): FoodDTO {
  return {
    id: food.id,
    name: resolveFoodName(food, locale),
    namePt: food.namePt,
    nameEn: food.nameEn,
    nameEs: food.nameEs,
    brand: food.brand,
    unit: food.unit,
    portionQty: food.portionQty,
    caloriesKcal: food.caloriesKcal,
    proteinG: food.proteinG,
    carbsG: food.carbsG,
    fatG: food.fatG,
    fiberG: food.fiberG,
    sugarG: food.sugarG,
    sodiumMg: food.sodiumMg,
    calciumMg: food.calciumMg,
    ironMg: food.ironMg,
    source: food.source,
    barcode: food.barcode,
    verified: food.verified,
    isFavorite: meta.isFavorite,
    useCount: meta.useCount,
    lastUsedAt: meta.lastUsedAt,
  };
}

/**
 * Materializa o produto de um scan de código de barras como Food pesquisável e
 * registra FoodUsage — é isso que faz o alimento escaneado aparecer no filtro
 * "Recentes" da biblioteca (o fluxo de barcode salva a refeição com itens sem
 * foodId, então sem este registro o produto nunca entraria nos recentes).
 *
 * - Override pessoal → Food PESSOAL do usuário (valores corrigidos por ele não
 *   vazam para o catálogo global).
 * - Catálogo/OFF → Food GLOBAL com id determinístico `off:<barcode>` (mesma
 *   convenção do materializeOffFoods/off-bulk: corrida não duplica e curadoria
 *   existente é preservada pelo update vazio).
 *
 * Nunca lança: falha aqui não pode derrubar o scan.
 */
export async function recordBarcodeFoodUsage(
  userId: string,
  product: {
    barcode: string;
    name: string;
    brand?: string | null;
    servingSize?: string | null;
    per100g: boolean;
    caloriesKcal: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
    source?: string;
    personalOverride?: boolean;
  }
): Promise<void> {
  try {
    // Porção base do Food: per100g → 100 g; senão tenta extrair "30 g"/"200 ml"
    // do servingSize; senão registra como 1 porção (macros já são por porção).
    let unit = "g";
    let portionQty = 100;
    if (!product.per100g) {
      const m = /(\d+(?:[.,]\d+)?)\s*(g|ml)\b/i.exec(product.servingSize ?? "");
      const qty = m ? parseFloat(m[1].replace(",", ".")) : 0;
      if (qty > 0) {
        portionQty = qty;
        unit = m![2].toLowerCase();
      } else {
        unit = "porção";
        portionQty = 1;
      }
    }

    const values = {
      name: product.name,
      namePt: product.name,
      brand: product.brand ?? null,
      unit,
      portionQty,
      caloriesKcal: Math.round(product.caloriesKcal),
      proteinG: product.proteinG,
      carbsG: product.carbsG,
      fatG: product.fatG,
      source: product.source === "openfoodfacts" ? "openfoodfacts" : "barcode",
      barcode: product.barcode,
      verified: false,
    };

    let foodId: string;
    if (product.personalOverride) {
      const mine = await prisma.food.findFirst({
        where: { userId, barcode: product.barcode },
        select: { id: true },
      });
      if (mine) {
        await prisma.food.update({ where: { id: mine.id }, data: values });
        foodId = mine.id;
      } else {
        const created = await prisma.food.create({ data: { ...values, userId } });
        foodId = created.id;
      }
    } else {
      const existing = await prisma.food.findFirst({
        where: { userId: null, barcode: product.barcode },
        select: { id: true },
      });
      if (existing) {
        foodId = existing.id;
      } else {
        const up = await prisma.food.upsert({
          where: { id: `off:${product.barcode}` },
          update: {},
          create: { ...values, id: `off:${product.barcode}`, userId: null },
        });
        foodId = up.id;
      }
    }

    await prisma.foodUsage.upsert({
      where: { userId_foodId: { userId, foodId } },
      create: { userId, foodId },
      update: { useCount: { increment: 1 }, lastUsedAt: new Date() },
    });
  } catch (error) {
    console.error("[FoodLibrary] recordBarcodeFoodUsage failed:", error);
  }
}

/**
 * Anexa metadados do usuário (favorito / uso) a uma lista de alimentos,
 * preservando a ordem recebida. Faz 2 queries agregadas, não N+1.
 */
export async function attachUserMeta(
  foods: Food[],
  userId: string,
  locale: Locale = defaultLocale
): Promise<FoodDTO[]> {
  const ids = foods.map((f) => f.id);
  if (ids.length === 0) return [];

  const [favs, usages] = await Promise.all([
    prisma.foodFavorite.findMany({
      where: { userId, foodId: { in: ids } },
      select: { foodId: true },
    }),
    prisma.foodUsage.findMany({
      where: { userId, foodId: { in: ids } },
      select: { foodId: true, useCount: true, lastUsedAt: true },
    }),
  ]);

  const favSet = new Set(favs.map((f) => f.foodId));
  const usageMap = new Map(usages.map((u) => [u.foodId, u]));

  return foods.map((f) =>
    toFoodDTO(
      f,
      {
        isFavorite: favSet.has(f.id),
        useCount: usageMap.get(f.id)?.useCount ?? 0,
        lastUsedAt: usageMap.get(f.id)?.lastUsedAt?.toISOString() ?? null,
      },
      locale
    )
  );
}
