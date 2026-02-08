// ────────────────────────────────────────────
// Macro Categorias — Agrupamento hierárquico
// ────────────────────────────────────────────

export interface MacroCategory {
  id: string;
  name: string;
  emoji: string;
  color: string;
}

export const MACRO_CATEGORIES: MacroCategory[] = [
  { id: "alimentacao", name: "Alimentação", emoji: "🍽️", color: "#f97316" },
  { id: "transporte", name: "Transporte", emoji: "🚗", color: "#6366f1" },
  { id: "moradia", name: "Moradia", emoji: "🏠", color: "#f59e0b" },
  { id: "saude", name: "Saúde", emoji: "💊", color: "#10b981" },
  { id: "lazer", name: "Lazer", emoji: "🎮", color: "#a855f7" },
  { id: "educacao", name: "Educação", emoji: "📚", color: "#06b6d4" },
  { id: "compras", name: "Compras", emoji: "🛍️", color: "#ec4899" },
  { id: "servicos", name: "Serviços", emoji: "🔧", color: "#eab308" },
  { id: "financas", name: "Finanças", emoji: "💰", color: "#3b82f6" },
  { id: "outros", name: "Outros", emoji: "📦", color: "#6b7280" },
];

// Lookup rápido por id
const MACRO_BY_ID = new Map(MACRO_CATEGORIES.map((m) => [m.id, m]));

// Mapa: nome da subcategoria (pt-BR) → macro id
const SUBCATEGORY_TO_GROUP: Record<string, string> = {
  // Alimentação
  "Alimentação": "alimentacao",
  "Alimentação fora": "alimentacao",
  "Supermercado": "alimentacao",

  // Transporte
  "Transporte": "transporte",
  "Veículos": "transporte",
  "Aluguel de carro": "transporte",
  "Combustível": "transporte",
  "Estacionamento": "transporte",
  "Transporte público": "transporte",
  "Táxi e aplicativos": "transporte",
  "Viagens": "transporte",

  // Moradia
  "Moradia": "moradia",
  "Telefonia e internet": "moradia",

  // Saúde
  "Saúde": "saude",
  "Farmácia": "saude",
  "Atividades físicas": "saude",

  // Lazer
  "Lazer": "lazer",
  "Cinema, teatro e shows": "lazer",
  "Apostas e jogos": "lazer",

  // Educação
  "Educação": "educacao",
  "Livraria": "educacao",

  // Compras
  "Compras": "compras",
  "Serviços digitais": "compras",

  // Serviços
  "Serviços": "servicos",

  // Finanças
  "Investimentos": "financas",
  "Empréstimos": "financas",
  "Empréstimos e financiamentos": "financas",
  "Transferência entre contas próprias": "financas",
  "Transferência interna": "financas",
  "PIX": "financas",
  "Transferências": "financas",
  "Doações": "financas",

  // Outros
  "Outros": "outros",
  "Sem categoria": "outros",
};

const FALLBACK_MACRO = MACRO_BY_ID.get("outros")!;

/**
 * Resolve o nome de uma subcategoria para sua macro categoria.
 * Retorna "Outros" se a subcategoria não estiver mapeada.
 */
export function getCategoryGroup(subcategoryName: string): MacroCategory {
  const groupId = SUBCATEGORY_TO_GROUP[subcategoryName];
  if (!groupId) return FALLBACK_MACRO;
  return MACRO_BY_ID.get(groupId) ?? FALLBACK_MACRO;
}

/**
 * Resolve um macro group ID para sua MacroCategory.
 * Retorna "Outros" se o ID não existir.
 */
export function getGroupById(groupId: string): MacroCategory {
  return MACRO_BY_ID.get(groupId) ?? FALLBACK_MACRO;
}
