import type { ShoppingListItem, ShoppingCategory } from "@/types/meal-plan";

const CATEGORY_ORDER: ShoppingCategory[] = [
  "proteinas",
  "frutas",
  "verduras",
  "graos",
  "laticinios",
  "temperos",
  "outros",
];

const CATEGORY_LABELS: Record<ShoppingCategory, string> = {
  proteinas: "Proteínas",
  frutas: "Frutas",
  verduras: "Verduras & Legumes",
  graos: "Grãos & Cereais",
  laticinios: "Laticínios",
  temperos: "Temperos & Condimentos",
  outros: "Outros",
};

const CATEGORY_EMOJIS: Record<ShoppingCategory, string> = {
  proteinas: "🥩",
  frutas: "🍎",
  verduras: "🥬",
  graos: "🌾",
  laticinios: "🥛",
  temperos: "🧂",
  outros: "📦",
};

export function multiplyShoppingList(
  items: ShoppingListItem[],
  multiplier: number
): ShoppingListItem[] {
  return items.map((item) => ({
    ...item,
    quantity: Math.round(item.quantity * multiplier * 100) / 100,
    estimatedCostBRL: Math.round(item.estimatedCostBRL * multiplier * 100) / 100,
  }));
}

export function groupByCategory(
  items: ShoppingListItem[]
): { category: ShoppingCategory; label: string; emoji: string; items: ShoppingListItem[] }[] {
  const grouped = new Map<ShoppingCategory, ShoppingListItem[]>();

  for (const item of items) {
    const cat = item.category || "outros";
    if (!grouped.has(cat)) grouped.set(cat, []);
    grouped.get(cat)!.push(item);
  }

  return CATEGORY_ORDER
    .filter((cat) => grouped.has(cat))
    .map((cat) => ({
      category: cat,
      label: CATEGORY_LABELS[cat],
      emoji: CATEGORY_EMOJIS[cat],
      items: grouped.get(cat)!,
    }));
}

export function calculateTotal(items: ShoppingListItem[]): number {
  return Math.round(items.reduce((sum, item) => sum + item.estimatedCostBRL, 0) * 100) / 100;
}

export { CATEGORY_LABELS, CATEGORY_EMOJIS, CATEGORY_ORDER };
