// XP and Coins rewards
export const REWARDS = {
  HABIT_COMPLETE: {
    xp: 5,
    coins: 1,
  },
  ALL_HABITS_BONUS: {
    xp: 10,
    coins: 2,
  },
  STREAK_BONUS_PER_DAY: {
    xp: 2,
    coins: 0,
  },
  TRANSACTION_REGISTER: {
    xp: 2,
    coins: 0,
  },
  MEAL_REGISTER: {
    xp: 2,
    coins: 0,
  },
  ALL_MEALS_BONUS: {
    xp: 5,
    coins: 1,
  },
  TASK_COMPLETE: {
    xp: 3,
    coins: 0,
  },
} as const;

// Default settings
export const DEFAULT_SETTINGS = {
  checkInTime: "06:00",
  checkOutTime: "22:00",
} as const;

// Month names
export const MONTHS = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
] as const;

// Day names short
export const DAYS_SHORT = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"] as const;

// ==================== SISTEMA DE NÍVEIS ====================

export const LEVELS = [
  { level: 1, xpRequired: 0, title: "Iniciante" },
  { level: 2, xpRequired: 50, title: "Aprendiz" },
  { level: 3, xpRequired: 150, title: "Praticante" },
  { level: 4, xpRequired: 300, title: "Dedicado" },
  { level: 5, xpRequired: 500, title: "Consistente" },
  { level: 6, xpRequired: 800, title: "Disciplinado" },
  { level: 7, xpRequired: 1200, title: "Guerreiro" },
  { level: 8, xpRequired: 1700, title: "Veterano" },
  { level: 9, xpRequired: 2450, title: "Mestre" },
  { level: 10, xpRequired: 3450, title: "Lenda" },
] as const;

// Para níveis acima de 10, cada nível requer +500 XP
export const XP_PER_LEVEL_AFTER_10 = 500;

// ==================== CATEGORIAS FINANCEIRAS ====================

export const DEFAULT_CATEGORIES = [
  { name: "Alimentação", emoji: "🍔", color: "orange" },
  { name: "Transporte", emoji: "🚗", color: "blue" },
  { name: "Moradia", emoji: "🏠", color: "amber" },
  { name: "Saúde", emoji: "💊", color: "green" },
  { name: "Lazer", emoji: "🎮", color: "purple" },
  { name: "Educação", emoji: "📚", color: "cyan" },
  { name: "Compras", emoji: "🛒", color: "pink" },
  { name: "Outros", emoji: "📦", color: "zinc" },
] as const;

// ==================== TIPOS DE REFEIÇÃO ====================

export const MEAL_TYPES = [
  { type: "breakfast", label: "Café da Manhã", emoji: "☕" },
  { type: "lunch", label: "Almoço", emoji: "🍽️" },
  { type: "dinner", label: "Jantar", emoji: "🌙" },
  { type: "snack", label: "Lanche", emoji: "🍎" },
] as const;

export const MEAL_QUALITIES = [
  { quality: "healthy", label: "Saudável", emoji: "🟢", color: "green" },
  { quality: "ok", label: "OK", emoji: "🟡", color: "yellow" },
  { quality: "heavy", label: "Pesado", emoji: "🔴", color: "red" },
] as const;

// ==================== PRIORIDADES DE TAREFAS ====================

export const TASK_PRIORITIES = [
  { priority: "low", label: "Baixa", color: "green" },
  { priority: "medium", label: "Média", color: "yellow" },
  { priority: "high", label: "Alta", color: "red" },
] as const;
