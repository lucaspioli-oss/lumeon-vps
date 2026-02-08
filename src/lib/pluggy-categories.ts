/**
 * Mapeamento de categorias Pluggy (inglês) → nomes em português + emoji + cor + grupo
 * Compartilhado entre API (chart-data) e componentes frontend
 */
export const pluggyCategoryMap: Record<string, { name: string; emoji: string; color: string; group: string }> = {
  "Automotive": { name: "Veículos", emoji: "🚗", color: "#6366f1", group: "transporte" },
  "Bookstore": { name: "Livraria", emoji: "📚", color: "#3b82f6", group: "educacao" },
  "Car rental": { name: "Aluguel de carro", emoji: "🚙", color: "#8b5cf6", group: "transporte" },
  "Cinema, theater and concerts": { name: "Cinema, teatro e shows", emoji: "🎬", color: "#a855f7", group: "lazer" },
  "Digital services": { name: "Serviços digitais", emoji: "💻", color: "#8b5cf6", group: "compras" },
  "Donations": { name: "Doações", emoji: "🤝", color: "#10b981", group: "financas" },
  "Eating out": { name: "Alimentação fora", emoji: "🍽️", color: "#f97316", group: "alimentacao" },
  "Food and drinks": { name: "Alimentação", emoji: "🍔", color: "#f97316", group: "alimentacao" },
  "Gambling": { name: "Apostas e jogos", emoji: "🎰", color: "#ef4444", group: "lazer" },
  "Gas stations": { name: "Combustível", emoji: "⛽", color: "#eab308", group: "transporte" },
  "Groceries": { name: "Supermercado", emoji: "🛒", color: "#22c55e", group: "alimentacao" },
  "Housing": { name: "Moradia", emoji: "🏠", color: "#f59e0b", group: "moradia" },
  "Investments": { name: "Investimentos", emoji: "📈", color: "#10b981", group: "financas" },
  "Loans": { name: "Empréstimos", emoji: "🏦", color: "#ef4444", group: "financas" },
  "Loans and financing": { name: "Empréstimos e financiamentos", emoji: "🏦", color: "#ef4444", group: "financas" },
  "Parking": { name: "Estacionamento", emoji: "🅿️", color: "#6b7280", group: "transporte" },
  "Pharmacy": { name: "Farmácia", emoji: "💊", color: "#10b981", group: "saude" },
  "Public transportation": { name: "Transporte público", emoji: "🚌", color: "#6366f1", group: "transporte" },
  "Same person transfer": { name: "Transferência entre contas próprias", emoji: "🔄", color: "#3b82f6", group: "financas" },
  "Services": { name: "Serviços", emoji: "🔧", color: "#eab308", group: "servicos" },
  "Shopping": { name: "Compras", emoji: "🛍️", color: "#ec4899", group: "compras" },
  "Sports practice": { name: "Atividades físicas", emoji: "🏋️", color: "#22c55e", group: "saude" },
  "Taxi and ride-hailing": { name: "Táxi e aplicativos", emoji: "🚕", color: "#6366f1", group: "transporte" },
  "Telecommunications": { name: "Telefonia e internet", emoji: "📱", color: "#06b6d4", group: "moradia" },
  "Transfer - Internal": { name: "Transferência interna", emoji: "🔄", color: "#3b82f6", group: "financas" },
  "Transfer - PIX": { name: "PIX", emoji: "⚡", color: "#3b82f6", group: "financas" },
  "Transfers": { name: "Transferências", emoji: "🔄", color: "#3b82f6", group: "financas" },
  "Travel": { name: "Viagens", emoji: "✈️", color: "#06b6d4", group: "transporte" },
};

/** Traduz uma categoria Pluggy para PT-BR. Retorna o original se não encontrar. */
export function translatePluggyCategory(raw: string | null | undefined): { name: string; emoji: string; color: string; group: string } {
  if (!raw) return { name: "Sem categoria", emoji: "📦", color: "#6b7280", group: "outros" };
  return pluggyCategoryMap[raw] ?? { name: raw, emoji: "📦", color: "#6b7280", group: "outros" };
}
