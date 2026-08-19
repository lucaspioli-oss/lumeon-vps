import { prisma } from "@/lib/db";

/**
 * Composições da biblioteca de alimentos: vários Food agrupados num item reutilizável.
 * Os dois tipos compartilham este CRUD e se separam só por `kind` — quem decide como
 * a composição vira diário é o cliente (recipe = 1 item com o nome da receita;
 * meal = N itens, um por alimento). O backend só guarda e devolve.
 */
export const RECIPE_KINDS = ["recipe", "meal"] as const;
export type RecipeKind = (typeof RECIPE_KINDS)[number];

export function isRecipeKind(v: unknown): v is RecipeKind {
  return typeof v === "string" && (RECIPE_KINDS as readonly string[]).includes(v);
}

// Mesmos arredondamentos de /api/meals: kcal inteiro, macros com 1 casa.
// Negativo vira 0 — os totais são somas, e macro negativa só entra por erro do cliente.
const kcal = (v: unknown): number => Math.max(0, Math.round(Number(v) || 0));
const macro = (v: unknown): number => Math.max(0, Math.round((Number(v) || 0) * 10) / 10);

const str = (v: unknown): string | null => {
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t.length > 0 ? t : null;
};

export type NormalizedRecipeItem = {
  foodId: string | null;
  name: string;
  brand: string | null;
  unit: string;
  quantity: number;
  caloriesKcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  position: number;
};

export type NormalizedRecipeInput = {
  kind: RecipeKind;
  name: string;
  note: string | null;
  servings: number;
  caloriesKcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  items: NormalizedRecipeItem[];
};

/**
 * Valida e normaliza o corpo de POST/PATCH. Os agregados do Recipe são somados AQUI
 * (nunca vêm do cliente) — os itens já chegam com o valor TOTAL da quantidade,
 * congelado na hora de montar, então a soma é direta.
 */
export function normalizeRecipeInput(
  body: unknown
): { ok: true; data: NormalizedRecipeInput } | { ok: false; error: string } {
  const b = (body ?? {}) as Record<string, unknown>;

  const kind = isRecipeKind(b.kind) ? b.kind : "recipe";

  const name = str(b.name);
  if (!name) return { ok: false, error: "Nome é obrigatório" };

  const rawItems = Array.isArray(b.items) ? b.items : [];
  if (rawItems.length === 0) return { ok: false, error: "Adicione ao menos um alimento" };

  const items: NormalizedRecipeItem[] = rawItems.map((raw, idx) => {
    const it = (raw ?? {}) as Record<string, unknown>;
    return {
      foodId: str(it.foodId),
      name: str(it.name) ?? "Item",
      brand: str(it.brand),
      unit: str(it.unit) ?? "g",
      quantity: Math.max(0, Number(it.quantity) || 0),
      caloriesKcal: kcal(it.caloriesKcal),
      proteinG: macro(it.proteinG),
      carbsG: macro(it.carbsG),
      fatG: macro(it.fatG),
      position: idx,
    };
  });

  // Refeição salva não tem rendimento: é sempre o prato inteiro, uma porção só.
  const rawServings = Math.round(Number(b.servings) || 1);
  const servings = kind === "meal" ? 1 : Math.max(1, rawServings);

  return {
    ok: true,
    data: {
      kind,
      name,
      note: str(b.note),
      servings,
      caloriesKcal: kcal(items.reduce((s, i) => s + i.caloriesKcal, 0)),
      proteinG: macro(items.reduce((s, i) => s + i.proteinG, 0)),
      carbsG: macro(items.reduce((s, i) => s + i.carbsG, 0)),
      fatG: macro(items.reduce((s, i) => s + i.fatG, 0)),
      items,
    },
  };
}

/**
 * `foodId` é FK opcional e TOLERANTE: alimento apagado (ou id que o cliente inventou)
 * vira null em vez de estourar a FK — mesmo contrato que POST /api/meals dá aos itens.
 * A composição sobrevive ao sumiço do alimento porque os macros já estão congelados nela.
 */
export async function sanitizeFoodIds(items: NormalizedRecipeItem[]): Promise<NormalizedRecipeItem[]> {
  const ids = [...new Set(items.map((i) => i.foodId).filter((x): x is string => !!x))];
  if (ids.length === 0) return items;

  const found = await prisma.food.findMany({ where: { id: { in: ids } }, select: { id: true } });
  const valid = new Set(found.map((f) => f.id));
  return items.map((i) => (i.foodId && !valid.has(i.foodId) ? { ...i, foodId: null } : i));
}

// Itens sempre por `position` — a ordem em que o usuário montou a composição.
export const recipeInclude = { items: { orderBy: { position: "asc" } } } as const;

type RecipeWithItems = {
  id: string;
  kind: string;
  name: string;
  note: string | null;
  servings: number;
  caloriesKcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  createdAt: Date;
  updatedAt: Date;
  items: Array<{
    id: string;
    foodId: string | null;
    name: string;
    brand: string | null;
    unit: string;
    quantity: number;
    caloriesKcal: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
  }>;
};

export type RecipeUserMeta = { isFavorite: boolean; useCount: number; lastUsedAt: Date | null };

export function toRecipeDTO(recipe: RecipeWithItems, meta: RecipeUserMeta) {
  return {
    id: recipe.id,
    kind: recipe.kind,
    name: recipe.name,
    note: recipe.note,
    servings: recipe.servings,
    caloriesKcal: recipe.caloriesKcal,
    proteinG: recipe.proteinG,
    carbsG: recipe.carbsG,
    fatG: recipe.fatG,
    isFavorite: meta.isFavorite,
    useCount: meta.useCount,
    lastUsedAt: meta.lastUsedAt ? meta.lastUsedAt.toISOString() : null,
    createdAt: recipe.createdAt.toISOString(),
    updatedAt: recipe.updatedAt.toISOString(),
    items: recipe.items.map((i) => ({
      id: i.id,
      foodId: i.foodId,
      name: i.name,
      brand: i.brand,
      unit: i.unit,
      quantity: i.quantity,
      caloriesKcal: i.caloriesKcal,
      proteinG: i.proteinG,
      carbsG: i.carbsG,
      fatG: i.fatG,
    })),
  };
}

/** Favorito/uso são do usuário atual — mesmo padrão do attachUserMeta dos alimentos. */
export async function attachRecipeUserMeta(recipes: RecipeWithItems[], userId: string) {
  const ids = recipes.map((r) => r.id);
  if (ids.length === 0) return [];

  const [favs, usages] = await Promise.all([
    prisma.recipeFavorite.findMany({
      where: { userId, recipeId: { in: ids } },
      select: { recipeId: true },
    }),
    prisma.recipeUsage.findMany({
      where: { userId, recipeId: { in: ids } },
      select: { recipeId: true, useCount: true, lastUsedAt: true },
    }),
  ]);

  const favSet = new Set(favs.map((f) => f.recipeId));
  const usageMap = new Map(usages.map((u) => [u.recipeId, u]));

  return recipes.map((r) => {
    const u = usageMap.get(r.id);
    return toRecipeDTO(r, {
      isFavorite: favSet.has(r.id),
      useCount: u?.useCount ?? 0,
      lastUsedAt: u?.lastUsedAt ?? null,
    });
  });
}
