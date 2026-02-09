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
// Inclui tanto nomes vindos do Pluggy (translatePluggyCategory) quanto gerados pela IA
// Keys are stored lowercase for case-insensitive lookup
const SUBCATEGORY_TO_GROUP: Record<string, string> = {
  // ── Alimentação ──
  "alimentação": "alimentacao",
  "alimentação fora": "alimentacao",
  "alimentação rápida": "alimentacao",
  "alimentos": "alimentacao",
  "alimentos naturais": "alimentacao",
  "atacadista": "alimentacao",
  "atacado": "alimentacao",
  "bar": "alimentacao",
  "cafeteria": "alimentacao",
  "carnes": "alimentacao",
  "confeitaria": "alimentacao",
  "conveniência": "alimentacao",
  "delivery de comida": "alimentacao",
  "distribuição de alimentos": "alimentacao",
  "doceria": "alimentacao",
  "doces": "alimentacao",
  "doces e chocolates": "alimentacao",
  "fast food": "alimentacao",
  "hortifruti": "alimentacao",
  "lanchonete": "alimentacao",
  "padaria": "alimentacao",
  "pizzaria": "alimentacao",
  "produtos naturais": "alimentacao",
  "restaurante": "alimentacao",
  "rotisserie": "alimentacao",
  "sorveteria": "alimentacao",
  "supermercado": "alimentacao",
  "supermercado online": "alimentacao",

  // ── Transporte ──
  "aeroporto e aéreas": "transporte",
  "aluguel de carro": "transporte",
  "aluguel de carros": "transporte",
  "autopeças": "transporte",
  "combustível": "transporte",
  "estacionamento": "transporte",
  "locadora de veículos": "transporte",
  "manutenção veicular": "transporte",
  "oficina mecânica": "transporte",
  "pedágio e pagamentos veiculares": "transporte",
  "pedágio": "transporte",
  "posto de combustível": "transporte",
  "posto de gasolina": "transporte",
  "serviços automotivos": "transporte",
  "serviços de oficina": "transporte",
  "táxi e aplicativos": "transporte",
  "transporte": "transporte",
  "transporte aéreo": "transporte",
  "transporte por aplicativo": "transporte",
  "transporte público": "transporte",
  "veículos": "transporte",
  "viagens": "transporte",

  // ── Moradia ──
  "água": "moradia",
  "condomínio": "moradia",
  "energia elétrica": "moradia",
  "gás": "moradia",
  "itens para casa": "moradia",
  "material de construção": "moradia",
  "moradia": "moradia",
  "mudança": "moradia",
  "telefonia e internet": "moradia",
  "lavanderia": "moradia",

  // ── Saúde ──
  "academia": "saude",
  "atividades físicas": "saude",
  "assinatura": "saude",
  "bem-estar e fitness": "saude",
  "beleza": "saude",
  "cosméticos": "saude",
  "dentista": "saude",
  "farmácia": "saude",
  "farmácia online": "saude",
  "fisioterapia": "saude",
  "hospital, clínicas e labs": "saude",
  "nutrição": "saude",
  "óptica": "saude",
  "perfumes": "saude",
  "pet e veterinário": "saude",
  "pet shop": "saude",
  "plano de saúde": "saude",
  "salão de beleza": "saude",
  "saúde": "saude",
  "saúde e beleza": "saude",
  "saúde online": "saude",

  // ── Lazer ──
  "apostas e jogos": "lazer",
  "cinema, teatro e shows": "lazer",
  "estádios e arenas": "lazer",
  "games": "lazer",
  "hospedagem": "lazer",
  "ingressos": "lazer",
  "lazer": "lazer",
  "leisure": "lazer",
  "loteria": "lazer",
  "reserva de hotéis": "lazer",
  "streaming de vídeo": "lazer",
  "turismo": "lazer",
  "venda de ingressos": "lazer",

  // ── Educação ──
  "cursos": "educacao",
  "educação": "educacao",
  "escola": "educacao",
  "livraria": "educacao",
  "livros": "educacao",
  "material escolar": "educacao",

  // ── Compras ──
  "artigos esportivos": "compras",
  "brinquedos": "compras",
  "compras": "compras",
  "compras online": "compras",
  "duty free": "compras",
  "e-commerce": "compras",
  "eletrônicos": "compras",
  "infantil e brinquedos": "compras",
  "joias": "compras",
  "material de escritório": "compras",
  "moda": "compras",
  "moda infantil": "compras",
  "papelaria": "compras",
  "presentes": "compras",
  "serviços digitais": "compras",
  "shopping": "compras",
  "tecnologia": "compras",
  "vestuário": "compras",

  // ── Serviços ──
  "assinatura de ia": "servicos",
  "inteligência artificial": "servicos",
  "intermediação de serviços": "servicos",
  "serviços": "servicos",
  "serviços de cobrança": "servicos",
  "serviços de hospedagem": "servicos",
  "serviços de internet": "servicos",
  "serviços de pagamento": "servicos",
  "serviços jurídicos": "servicos",

  // ── Finanças ──
  "cashback": "financas",
  "doações": "financas",
  "empréstimos": "financas",
  "empréstimos e financiamentos": "financas",
  "finanças": "financas",
  "impostos": "financas",
  "investimentos": "financas",
  "iof": "financas",
  "juros": "financas",
  "multas": "financas",
  "multas e juros": "financas",
  "pagamento de cartão": "financas",
  "parcelamento": "financas",
  "pix": "financas",
  "programa de pontos": "financas",
  "programas de milhas": "financas",
  "saldos bloqueados": "financas",
  "tarifas bancárias": "financas",
  "tarifas de cartão": "financas",
  "transação financeira": "financas",
  "transferência entre contas próprias": "financas",
  "transferência interna": "financas",
  "transferências": "financas",

  // ── Outros ──
  "outros": "outros",
  "sem categoria": "outros",
};

const FALLBACK_MACRO = MACRO_BY_ID.get("outros")!;

/**
 * Resolve o nome de uma subcategoria para sua macro categoria.
 * Case-insensitive. Retorna "Outros" se a subcategoria não estiver mapeada.
 */
export function getCategoryGroup(subcategoryName: string): MacroCategory {
  const groupId = SUBCATEGORY_TO_GROUP[subcategoryName.toLowerCase()];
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
