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
  WATER_GLASS: {
    xp: 1,
    coins: 0,
  },
  WATER_GOAL_REACHED: {
    xp: 5,
    coins: 1,
  },
  REMINDER_RESOLVE: {
    xp: 3,
    coins: 0,
  },
} as const;

// ==================== META DE ÁGUA ====================

export const WATER_GOAL_ML = 2500; // meta diária em ml (2.5 litros)
export const WATER_GOAL_LITERS = 2.5; // meta diária em litros

// Opções rápidas para adicionar água
export const WATER_QUICK_ADD = [
  { ml: 250, label: "250ml" },
  { ml: 500, label: "500ml" },
  { ml: 750, label: "750ml" },
  { ml: 1000, label: "1L" },
] as const;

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
  { name: "Alimentação", emoji: "🍔", color: "orange", group: "alimentacao" },
  { name: "Transporte", emoji: "🚗", color: "blue", group: "transporte" },
  { name: "Moradia", emoji: "🏠", color: "amber", group: "moradia" },
  { name: "Saúde", emoji: "💊", color: "green", group: "saude" },
  { name: "Lazer", emoji: "🎮", color: "purple", group: "lazer" },
  { name: "Educação", emoji: "📚", color: "cyan", group: "educacao" },
  { name: "Compras", emoji: "🛒", color: "pink", group: "compras" },
  { name: "Outros", emoji: "📦", color: "zinc", group: "outros" },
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
