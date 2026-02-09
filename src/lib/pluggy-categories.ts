/**
 * Mapeamento de categorias Pluggy (inglês) → nomes em português + emoji + cor + grupo
 * Compartilhado entre API (chart-data) e componentes frontend
 *
 * IMPORTANTE: toda categoria que aparecer no banco deve estar aqui.
 * Categorias ausentes caem em "Outros" automaticamente.
 */
export const pluggyCategoryMap: Record<string, { name: string; emoji: string; color: string; group: string }> = {
  // ── Alimentação ──
  "Eating out": { name: "Alimentação fora", emoji: "🍽️", color: "#f97316", group: "alimentacao" },
  "Food and drinks": { name: "Alimentação", emoji: "🍔", color: "#f97316", group: "alimentacao" },
  "Food delivery": { name: "Delivery de comida", emoji: "🛵", color: "#f97316", group: "alimentacao" },
  "Groceries": { name: "Supermercado", emoji: "🛒", color: "#22c55e", group: "alimentacao" },

  // ── Transporte ──
  "Airport and airlines": { name: "Aeroporto e aéreas", emoji: "✈️", color: "#6366f1", group: "transporte" },
  "Automotive": { name: "Veículos", emoji: "🚗", color: "#6366f1", group: "transporte" },
  "Car rental": { name: "Aluguel de carro", emoji: "🚙", color: "#8b5cf6", group: "transporte" },
  "Gas stations": { name: "Combustível", emoji: "⛽", color: "#eab308", group: "transporte" },
  "Parking": { name: "Estacionamento", emoji: "🅿️", color: "#6b7280", group: "transporte" },
  "Public transportation": { name: "Transporte público", emoji: "🚌", color: "#6366f1", group: "transporte" },
  "Taxi and ride-hailing": { name: "Táxi e aplicativos", emoji: "🚕", color: "#6366f1", group: "transporte" },
  "Tolls and in vehicle payment": { name: "Pedágio e pagamentos veiculares", emoji: "🛣️", color: "#6366f1", group: "transporte" },
  "Transportation": { name: "Transporte", emoji: "🚗", color: "#6366f1", group: "transporte" },
  "Travel": { name: "Viagens", emoji: "✈️", color: "#06b6d4", group: "transporte" },
  "Vehicle maintenance": { name: "Manutenção veicular", emoji: "🔧", color: "#6366f1", group: "transporte" },

  // ── Moradia ──
  "Housing": { name: "Moradia", emoji: "🏠", color: "#f59e0b", group: "moradia" },
  "Houseware": { name: "Itens para casa", emoji: "🏡", color: "#f59e0b", group: "moradia" },
  "Telecommunications": { name: "Telefonia e internet", emoji: "📱", color: "#06b6d4", group: "moradia" },
  "Water": { name: "Água", emoji: "💧", color: "#06b6d4", group: "moradia" },

  // ── Saúde ──
  "Dentist": { name: "Dentista", emoji: "🦷", color: "#10b981", group: "saude" },
  "Healthcare": { name: "Saúde", emoji: "🏥", color: "#10b981", group: "saude" },
  "Hospital clinics and labs": { name: "Hospital, clínicas e labs", emoji: "🏥", color: "#10b981", group: "saude" },
  "Optometry": { name: "Óptica", emoji: "👓", color: "#10b981", group: "saude" },
  "Pet supplies and vet": { name: "Pet e veterinário", emoji: "🐾", color: "#10b981", group: "saude" },
  "Pharmacy": { name: "Farmácia", emoji: "💊", color: "#10b981", group: "saude" },
  "Sports practice": { name: "Atividades físicas", emoji: "🏋️", color: "#22c55e", group: "saude" },
  "Wellness and fitness": { name: "Bem-estar e fitness", emoji: "🧘", color: "#22c55e", group: "saude" },

  // ── Lazer ──
  "Accomodation": { name: "Hospedagem", emoji: "🏨", color: "#a855f7", group: "lazer" },
  "Cinema, theater and concerts": { name: "Cinema, teatro e shows", emoji: "🎬", color: "#a855f7", group: "lazer" },
  "Gambling": { name: "Apostas e jogos", emoji: "🎰", color: "#ef4444", group: "lazer" },
  "Gaming": { name: "Games", emoji: "🎮", color: "#a855f7", group: "lazer" },
  "Leisure": { name: "Lazer", emoji: "🎉", color: "#a855f7", group: "lazer" },
  "Lottery": { name: "Loteria", emoji: "🎲", color: "#a855f7", group: "lazer" },
  "Stadiums and arenas": { name: "Estádios e arenas", emoji: "🏟️", color: "#a855f7", group: "lazer" },
  "Tickets": { name: "Ingressos", emoji: "🎫", color: "#a855f7", group: "lazer" },
  "Video streaming": { name: "Streaming de vídeo", emoji: "📺", color: "#a855f7", group: "lazer" },

  // ── Educação ──
  "Bookstore": { name: "Livraria", emoji: "📚", color: "#3b82f6", group: "educacao" },
  "Education": { name: "Educação", emoji: "🎓", color: "#06b6d4", group: "educacao" },
  "School": { name: "Escola", emoji: "🎓", color: "#06b6d4", group: "educacao" },

  // ── Compras ──
  "Clothing": { name: "Vestuário", emoji: "👗", color: "#ec4899", group: "compras" },
  "Digital services": { name: "Serviços digitais", emoji: "💻", color: "#8b5cf6", group: "compras" },
  "Electronics": { name: "Eletrônicos", emoji: "📱", color: "#ec4899", group: "compras" },
  "Kids and toys": { name: "Infantil e brinquedos", emoji: "🧸", color: "#ec4899", group: "compras" },
  "Office supplies": { name: "Material de escritório", emoji: "📎", color: "#ec4899", group: "compras" },
  "Online shopping": { name: "Compras online", emoji: "🛒", color: "#ec4899", group: "compras" },
  "Shopping": { name: "Compras", emoji: "🛍️", color: "#ec4899", group: "compras" },
  "Sports goods": { name: "Artigos esportivos", emoji: "⚽", color: "#ec4899", group: "compras" },

  // ── Serviços ──
  "Services": { name: "Serviços", emoji: "🔧", color: "#eab308", group: "servicos" },

  // ── Finanças ──
  "Bank fees": { name: "Tarifas bancárias", emoji: "🏦", color: "#3b82f6", group: "financas" },
  "Blocked balances": { name: "Saldos bloqueados", emoji: "🔒", color: "#3b82f6", group: "financas" },
  "Cashback": { name: "Cashback", emoji: "💸", color: "#10b981", group: "financas" },
  "Credit card fees": { name: "Tarifas de cartão", emoji: "💳", color: "#3b82f6", group: "financas" },
  "Credit card payment": { name: "Pagamento de cartão", emoji: "💳", color: "#3b82f6", group: "financas" },
  "Donations": { name: "Doações", emoji: "🤝", color: "#10b981", group: "financas" },
  "Investments": { name: "Investimentos", emoji: "📈", color: "#10b981", group: "financas" },
  "Late payment and overdraft costs": { name: "Multas e juros", emoji: "⚠️", color: "#ef4444", group: "financas" },
  "Loans": { name: "Empréstimos", emoji: "🏦", color: "#ef4444", group: "financas" },
  "Loans and financing": { name: "Empréstimos e financiamentos", emoji: "🏦", color: "#ef4444", group: "financas" },
  "Mileage programs": { name: "Programas de milhas", emoji: "✈️", color: "#3b82f6", group: "financas" },
  "Same person transfer": { name: "Transferência entre contas próprias", emoji: "🔄", color: "#3b82f6", group: "financas" },
  "Tax on financial operations": { name: "IOF", emoji: "📋", color: "#ef4444", group: "financas" },
  "Transfer - Internal": { name: "Transferência interna", emoji: "🔄", color: "#3b82f6", group: "financas" },
  "Transfer - PIX": { name: "Transferências", emoji: "🔄", color: "#3b82f6", group: "financas" },
  "Transfers": { name: "Transferências", emoji: "🔄", color: "#3b82f6", group: "financas" },
};

/** Traduz uma categoria Pluggy para PT-BR. Retorna o original se não encontrar. */
export function translatePluggyCategory(raw: string | null | undefined): { name: string; emoji: string; color: string; group: string } {
  if (!raw) return { name: "Sem categoria", emoji: "📦", color: "#6b7280", group: "outros" };
  return pluggyCategoryMap[raw] ?? { name: raw, emoji: "📦", color: "#6b7280", group: "outros" };
}
