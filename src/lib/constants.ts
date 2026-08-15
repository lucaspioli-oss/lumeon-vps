// XP and Coins rewards
// NOTA: coins de recompensa foram dobrados (jun/2026). STREAK_SHIELD é CUSTO de
// compra (não recompensa) e por isso permanece inalterado.
export const REWARDS = {
  HABIT_COMPLETE: {
    xp: 5,
    coins: 2,
  },
  ALL_HABITS_BONUS: {
    xp: 10,
    coins: 4,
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
    coins: 2,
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
    coins: 2,
  },
  REMINDER_RESOLVE: {
    xp: 3,
    coins: 0,
  },
  STREAK_SHIELD: {
    coins: 10,
  },
  WORKOUT_COMPLETE: {
    xp: 8,
    coins: 2,
  },
  WORKOUT_ALL_SETS_BONUS: {
    xp: 5,
    coins: 2,
  },
  CARDIO_COMPLETE: { xp: 6, coins: 2 },
  CARDIO_5K: { xp: 3, coins: 0 },
  CARDIO_10K: { xp: 5, coins: 2 },
  TERRITORY_CAPTURE_10: { xp: 2, coins: 0 },
  TERRITORY_CAPTURE_50: { xp: 5, coins: 2 },
  TERRITORY_STEAL: { xp: 3, coins: 2 },
  // Metas financeiras — proporcionais ao engajamento, não ao valor monetário
  GOAL_CONTRIBUTION: { xp: 2, coins: 0 },
  GOAL_MILESTONE_25: { xp: 5, coins: 2 },
  GOAL_MILESTONE_50: { xp: 10, coins: 4 },
  GOAL_MILESTONE_75: { xp: 15, coins: 6 },
  GOAL_COMPLETED: { xp: 50, coins: 20 },
  // Estudos
  STUDY_SESSION_COMPLETE: { xp: 4, coins: 2 }, // base; bônus por duração via studySessionXp()
  STUDY_TOPIC_DONE: { xp: 4, coins: 2 },
  STUDY_REVIEW_DONE: { xp: 5, coins: 2 },
  STUDY_GOAL_WEEK: { xp: 15, coins: 6 },
} as const;

/**
 * XP de sessão de estudo proporcional à duração: base + 1 XP a cada 15 min
 * completos, com teto. Evita que sessões de 30s valham o mesmo que 2h e
 * desincentiva spam de sessões curtas.
 */
export function studySessionXp(durationSec: number): number {
  const base = REWARDS.STUDY_SESSION_COMPLETE.xp;
  const bonus = Math.floor(durationSec / (15 * 60));
  return Math.min(base + bonus, 12);
}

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
  // Fase 1 — Início (1-5)
  { level: 1, xpRequired: 0, title: "Iniciante" },
  { level: 2, xpRequired: 30, title: "Aprendiz" },
  { level: 3, xpRequired: 75, title: "Dedicado" },
  { level: 4, xpRequired: 140, title: "Focado" },
  { level: 5, xpRequired: 230, title: "Constante" },
  // Fase 2 — Consistência (6-10)
  { level: 6, xpRequired: 350, title: "Persistente" },
  { level: 7, xpRequired: 500, title: "Disciplinado" },
  { level: 8, xpRequired: 700, title: "Executor" },
  { level: 9, xpRequired: 950, title: "Produtivo" },
  { level: 10, xpRequired: 1250, title: "Eficiente" },
  // Fase 3 — Domínio (11-15)
  { level: 11, xpRequired: 1600, title: "Estratégico" },
  { level: 12, xpRequired: 2000, title: "Influente" },
  { level: 13, xpRequired: 2450, title: "Referência" },
  { level: 14, xpRequired: 2950, title: "Elite" },
  { level: 15, xpRequired: 3500, title: "Dominante" },
  // Fase 4 — Elite (16-20)
  { level: 16, xpRequired: 4100, title: "Lendário" },
  { level: 17, xpRequired: 4800, title: "Visionário" },
  { level: 18, xpRequired: 5600, title: "Titã" },
  { level: 19, xpRequired: 6500, title: "Mestre" },
  { level: 20, xpRequired: 7500, title: "Ícone" },
  // Fase 5 — Ascensão (21-25)
  { level: 21, xpRequired: 8600, title: "Ascendido" },
  { level: 22, xpRequired: 9800, title: "Soberano" },
  { level: 23, xpRequired: 11100, title: "Imortal" },
  { level: 24, xpRequired: 12500, title: "Oráculo" },
  { level: 25, xpRequired: 14000, title: "Mítico" },
  // Fase 6 — Supremacia (26-30)
  { level: 26, xpRequired: 15600, title: "Supremo" },
  { level: 27, xpRequired: 17300, title: "Colosso" },
  { level: 28, xpRequired: 19100, title: "Infinito" },
  { level: 29, xpRequired: 21000, title: "Phantom" },
  { level: 30, xpRequired: 23000, title: "Nexus" },
  // Fase 7 — Transcendência (31-35)
  { level: 31, xpRequired: 25500, title: "Arquiteto" },
  { level: 32, xpRequired: 28200, title: "Sentinel" },
  { level: 33, xpRequired: 31100, title: "Eterno" },
  { level: 34, xpRequired: 34200, title: "Apex" },
  { level: 35, xpRequired: 37500, title: "Omega" },
  // Fase 8 — Absoluto (36-40)
  { level: 36, xpRequired: 41000, title: "Absoluto" },
  { level: 37, xpRequired: 44800, title: "Prime" },
  { level: 38, xpRequired: 48900, title: "Transcendente" },
  { level: 39, xpRequired: 53300, title: "Celestial" },
  { level: 40, xpRequired: 58000, title: "Divino" },
  // Fase 9 — Criação (41-45)
  { level: 41, xpRequired: 63000, title: "Onipotente" },
  { level: 42, xpRequired: 68300, title: "Criador" },
  { level: 43, xpRequired: 73900, title: "Universal" },
  { level: 44, xpRequired: 79800, title: "Atemporal" },
  { level: 45, xpRequired: 86000, title: "Supernova" },
  // Fase 10 — Além (46-50)
  { level: 46, xpRequired: 92500, title: "Paradoxo" },
  { level: 47, xpRequired: 99500, title: "Genesis" },
  { level: 48, xpRequired: 107000, title: "Void" },
  { level: 49, xpRequired: 115000, title: "Singularidade" },
  { level: 50, xpRequired: 123500, title: "Lumeon" },
] as const;

// Para níveis acima de 50, cada nível requer +15000 XP
export const XP_PER_LEVEL_AFTER_MAX = 15000;

// ==================== STREAK MULTIPLIER ====================

export const STREAK_TIERS = [
  { minDays: 30, multiplier: 2.0, label: "2x" },
  { minDays: 14, multiplier: 1.8, label: "1.8x" },
  { minDays: 7,  multiplier: 1.5, label: "1.5x" },
  { minDays: 3,  multiplier: 1.2, label: "1.2x" },
] as const;

export function getStreakMultiplier(streak: number): number {
  for (const tier of STREAK_TIERS) {
    if (streak >= tier.minDays) return tier.multiplier;
  }
  return 1.0;
}

export function getNextStreakTier(streak: number): { daysNeeded: number; multiplier: number; label: string } | null {
  // Find the next tier the user hasn't reached yet
  for (let i = STREAK_TIERS.length - 1; i >= 0; i--) {
    if (streak < STREAK_TIERS[i].minDays) {
      return {
        daysNeeded: STREAK_TIERS[i].minDays - streak,
        multiplier: STREAK_TIERS[i].multiplier,
        label: STREAK_TIERS[i].label,
      };
    }
  }
  return null; // Already at max tier
}

// ==================== STREAK SHIELDS ====================

export const SHIELD_WEEKLY_LIMIT = 3;

// ==================== SISTEMA DE BADGES ====================

import type { BadgeDefinition } from "@/types";

export const BADGE_RARITY_CONFIG = {
  comum:    { label: "Comum",     borderColor: "border-zinc-400",   glowColor: "",                    bgGradient: "from-zinc-500/20 to-zinc-600/20" },
  raro:     { label: "Raro",      borderColor: "border-blue-400",   glowColor: "shadow-blue-500/30",  bgGradient: "from-blue-500/20 to-blue-600/20" },
  epico:    { label: "Épico",     borderColor: "border-purple-400", glowColor: "shadow-purple-500/30", bgGradient: "from-purple-500/20 to-purple-600/20" },
  lendario: { label: "Lendário",  borderColor: "border-yellow-400", glowColor: "shadow-yellow-500/30", bgGradient: "from-yellow-500/20 to-yellow-600/20" },
} as const;

export const BADGE_CATEGORY_CONFIG = {
  primeiros_passos: { label: "Primeiros Passos",       icon: "🌱", order: 0 },
  streaks:          { label: "Streaks & Consistência",  icon: "🔥", order: 1 },
  xp_niveis:        { label: "XP & Níveis",            icon: "⭐", order: 2 },
  habitos:          { label: "Hábitos",                 icon: "🎯", order: 3 },
  financas:         { label: "Finanças",                icon: "💰", order: 4 },
  alimentacao:      { label: "Alimentação & Água",      icon: "🥗", order: 5 },
  produtividade:    { label: "Produtividade",           icon: "⚡", order: 6 },
  especiais:        { label: "Especiais & Secretos",    icon: "🔮", order: 7 },
  social:           { label: "Social",                  icon: "👥", order: 8 },
  treino:           { label: "Treino",                  icon: "💪", order: 9 },
  cardio:           { label: "Cardio & Corrida",       icon: "🏃", order: 10 },
  territorio:       { label: "Território",             icon: "🗺️", order: 11 },
  estudos:          { label: "Estudos",                icon: "📚", order: 12 },
} as const;

export const BADGES: BadgeDefinition[] = [
  // === PRIMEIROS PASSOS (6) ===
  { id: "primeiro_checkin",  name: "Primeiro Check-in",  icon: "☀️",  description: "Faça seu primeiro check-in",              category: "primeiros_passos", rarity: "comum", criteriaType: "first_checkin" },
  { id: "primeiro_habito",   name: "Primeiro Hábito",    icon: "🎯",  description: "Complete seu primeiro hábito",             category: "primeiros_passos", rarity: "comum", criteriaType: "first_habit" },
  { id: "primeira_tarefa",   name: "Primeira Tarefa",    icon: "✅",  description: "Complete sua primeira tarefa",              category: "primeiros_passos", rarity: "comum", criteriaType: "first_task" },
  { id: "primeira_refeicao", name: "Primeira Refeição",  icon: "🍽️",  description: "Registre sua primeira refeição",           category: "primeiros_passos", rarity: "comum", criteriaType: "first_meal" },
  { id: "primeiro_timer",    name: "Primeiro Timer",     icon: "⏱️",  description: "Complete seu primeiro pomodoro",            category: "primeiros_passos", rarity: "comum", criteriaType: "first_pomodoro" },
  { id: "identidade",        name: "Identidade",         icon: "📸",  description: "Preencha foto de perfil e nome",           category: "primeiros_passos", rarity: "comum", criteriaType: "profile_complete" },

  // === STREAKS & CONSISTÊNCIA (8) ===
  { id: "faisca",       name: "Faísca",       icon: "⚡", description: "3 dias de sequência",          category: "streaks", rarity: "comum",    criteriaType: "streak_days", criteriaValue: 3 },
  { id: "chama",        name: "Chama",        icon: "🔥", description: "7 dias de sequência",          category: "streaks", rarity: "raro",     criteriaType: "streak_days", criteriaValue: 7 },
  { id: "fogueira",     name: "Fogueira",     icon: "🏕️", description: "14 dias de sequência",         category: "streaks", rarity: "raro",     criteriaType: "streak_days", criteriaValue: 14 },
  { id: "incendio",     name: "Incêndio",     icon: "🌋", description: "30 dias de sequência",         category: "streaks", rarity: "epico",    criteriaType: "streak_days", criteriaValue: 30 },
  { id: "vulcao",       name: "Vulcão",       icon: "🔥", description: "60 dias de sequência",         category: "streaks", rarity: "epico",    criteriaType: "streak_days", criteriaValue: 60 },
  { id: "fenix",        name: "Fênix",        icon: "🐦‍🔥", description: "100 dias de sequência",       category: "streaks", rarity: "lendario", criteriaType: "streak_days", criteriaValue: 100 },
  { id: "imortal",      name: "Imortal",      icon: "♾️", description: "365 dias de sequência",        category: "streaks", rarity: "lendario", criteriaType: "streak_days", criteriaValue: 365 },
  { id: "escudo_ativo", name: "Escudo Ativo", icon: "🛡️", description: "Use um escudo de streak",     category: "streaks", rarity: "raro",     criteriaType: "shield_used" },

  // === XP & NÍVEIS (8) ===
  { id: "centelha",        name: "Centelha",    icon: "✨", description: "Acumule 100 XP",       category: "xp_niveis", rarity: "comum",    criteriaType: "xp_total",       criteriaValue: 100 },
  { id: "brilho",          name: "Brilho",      icon: "💫", description: "Acumule 500 XP",       category: "xp_niveis", rarity: "comum",    criteriaType: "xp_total",       criteriaValue: 500 },
  { id: "estrela",         name: "Estrela",     icon: "⭐", description: "Acumule 1.000 XP",     category: "xp_niveis", rarity: "raro",     criteriaType: "xp_total",       criteriaValue: 1000 },
  { id: "constelacao",     name: "Constelação", icon: "🌌", description: "Acumule 3.000 XP",     category: "xp_niveis", rarity: "raro",     criteriaType: "xp_total",       criteriaValue: 3000 },
  { id: "supernova",       name: "Supernova",   icon: "💥", description: "Acumule 8.000 XP",     category: "xp_niveis", rarity: "epico",    criteriaType: "xp_total",       criteriaValue: 8000 },
  { id: "big_bang",        name: "Big Bang",    icon: "🔥", description: "Acumule 20.000 XP",    category: "xp_niveis", rarity: "epico",    criteriaType: "xp_total",       criteriaValue: 20000 },
  { id: "universo",        name: "Universo",    icon: "🪐", description: "Acumule 50.000 XP",    category: "xp_niveis", rarity: "lendario", criteriaType: "xp_total",       criteriaValue: 50000 },
  { id: "badge_dedicado",    name: "Dedicado",       icon: "🎯", description: "Alcance o nível 3",   category: "xp_niveis", rarity: "comum",    criteriaType: "level_reached",  criteriaValue: 3 },
  { id: "badge_constante",  name: "Constante",      icon: "⚡", description: "Alcance o nível 5",   category: "xp_niveis", rarity: "comum",    criteriaType: "level_reached",  criteriaValue: 5 },
  { id: "badge_eficiente",  name: "Eficiente",      icon: "⚔️", description: "Alcance o nível 10",  category: "xp_niveis", rarity: "raro",     criteriaType: "level_reached",  criteriaValue: 10 },
  { id: "badge_dominante",  name: "Dominante",      icon: "👑", description: "Alcance o nível 15",  category: "xp_niveis", rarity: "raro",     criteriaType: "level_reached",  criteriaValue: 15 },
  { id: "badge_icone",      name: "Ícone",          icon: "🏛️", description: "Alcance o nível 20",  category: "xp_niveis", rarity: "epico",    criteriaType: "level_reached",  criteriaValue: 20 },
  { id: "badge_mitico",     name: "Mítico",         icon: "🔮", description: "Alcance o nível 25",  category: "xp_niveis", rarity: "epico",    criteriaType: "level_reached",  criteriaValue: 25 },
  { id: "badge_nexus",      name: "Nexus",          icon: "💠", description: "Alcance o nível 30",  category: "xp_niveis", rarity: "epico",    criteriaType: "level_reached",  criteriaValue: 30 },
  { id: "badge_omega",      name: "Omega",          icon: "🌀", description: "Alcance o nível 35",  category: "xp_niveis", rarity: "lendario", criteriaType: "level_reached",  criteriaValue: 35 },
  { id: "badge_divino",     name: "Divino",         icon: "✨", description: "Alcance o nível 40",  category: "xp_niveis", rarity: "lendario", criteriaType: "level_reached",  criteriaValue: 40 },
  { id: "badge_supernova",  name: "Supernova",      icon: "💥", description: "Alcance o nível 45",  category: "xp_niveis", rarity: "lendario", criteriaType: "level_reached",  criteriaValue: 45 },
  { id: "badge_lumeon",     name: "Lumeon",          icon: "🌟", description: "Alcance o nível 50",  category: "xp_niveis", rarity: "lendario", criteriaType: "level_reached",  criteriaValue: 50 },

  // === HÁBITOS (8) ===
  { id: "dia_perfeito",    name: "Dia Perfeito",      icon: "🏆", description: "Complete todos os hábitos do dia",         category: "habitos", rarity: "raro",     criteriaType: "perfect_day" },
  { id: "semana_perfeita", name: "Semana Perfeita",   icon: "🗓️", description: "7 dias perfeitos consecutivos",            category: "habitos", rarity: "epico",    criteriaType: "perfect_streak", criteriaValue: 7 },
  { id: "mes_perfeito",    name: "Mês Perfeito",      icon: "📅", description: "30 dias perfeitos consecutivos",           category: "habitos", rarity: "lendario", criteriaType: "perfect_streak", criteriaValue: 30 },
  { id: "colecionador",    name: "Colecionador",      icon: "📚", description: "Crie 10 hábitos diferentes",               category: "habitos", rarity: "raro",     criteriaType: "habit_count",    criteriaValue: 10 },
  { id: "farmaceutico",    name: "Farmacêutico",      icon: "💊", description: "30 dias sem perder hábito de medicamento", category: "habitos", rarity: "epico",    criteriaType: "medicine_streak", criteriaValue: 30 },
  { id: "madrugador",      name: "Madrugador",        icon: "🌅", description: "Check-in antes das 7h por 7 dias",        category: "habitos", rarity: "raro",     criteriaType: "early_checkin_streak", criteriaValue: 7 },
  { id: "coruja",          name: "Coruja",            icon: "🦉", description: "Check-out após 23h por 7 dias",           category: "habitos", rarity: "raro",     criteriaType: "late_checkout_streak",  criteriaValue: 7 },
  { id: "metade_caminho",  name: "Metade do Caminho", icon: "🎯", description: "Alcance 50% da meta mensal de um hábito", category: "habitos", rarity: "comum",    criteriaType: "habit_goal_half" },

  // === FINANÇAS (6) ===
  { id: "contador",       name: "Contador",       icon: "🧮", description: "Registre 50 transações",                  category: "financas", rarity: "raro",  criteriaType: "transaction_count",     criteriaValue: 50 },
  { id: "open_finance",   name: "Open Finance",   icon: "🏦", description: "Conecte uma conta via Pluggy",            category: "financas", rarity: "raro",  criteriaType: "pluggy_connected" },
  { id: "analista",       name: "Analista",       icon: "📊", description: "Use a análise AI de finanças",            category: "financas", rarity: "raro",  criteriaType: "finance_analysis" },
  { id: "sem_vermelho",   name: "Sem Vermelho",   icon: "💚", description: "Mês com saldo positivo",                  category: "financas", rarity: "raro",  criteriaType: "positive_month" },
  { id: "economista",     name: "Economista",     icon: "📈", description: "3 meses consecutivos com saldo positivo", category: "financas", rarity: "epico", criteriaType: "positive_months_streak", criteriaValue: 3 },
  { id: "lembrete_pago",  name: "Lembrete Pago",  icon: "🔔", description: "Resolva 10 lembretes financeiros",        category: "financas", rarity: "raro",  criteriaType: "reminders_resolved",    criteriaValue: 10 },

  // === ALIMENTAÇÃO & ÁGUA (6) ===
  { id: "hidratado",      name: "Hidratado",        icon: "💧", description: "Atinja a meta de água 1 vez",              category: "alimentacao", rarity: "comum", criteriaType: "water_goal_once" },
  { id: "oceano",         name: "Oceano",           icon: "🌊", description: "Atinja a meta de água por 30 dias",        category: "alimentacao", rarity: "epico", criteriaType: "water_goal_days", criteriaValue: 30 },
  { id: "scanner",        name: "Scanner",          icon: "📷", description: "Registre refeição por foto",               category: "alimentacao", rarity: "comum", criteriaType: "meal_photo" },
  { id: "nutricionista",  name: "Nutricionista",    icon: "🥗", description: "Registre todas refeições por 7 dias",      category: "alimentacao", rarity: "epico", criteriaType: "meal_all_days",   criteriaValue: 7 },
  { id: "plano_dieta",    name: "Plano de Dieta",   icon: "📋", description: "Gere um plano alimentar com IA",           category: "alimentacao", rarity: "raro",  criteriaType: "meal_plan_generated" },
  { id: "codigo_barras",  name: "Código de Barras", icon: "📱", description: "Registre refeição por código de barras",   category: "alimentacao", rarity: "comum", criteriaType: "meal_barcode" },

  // === PRODUTIVIDADE (4) ===
  { id: "focado",      name: "Focado",      icon: "🎧", description: "Complete 10 pomodoros",                category: "produtividade", rarity: "raro",     criteriaType: "pomodoro_count",    criteriaValue: 10 },
  { id: "deep_work",   name: "Deep Work",   icon: "🧠", description: "4h acumuladas no timer de trabalho",  category: "produtividade", rarity: "epico",    criteriaType: "work_hours_total",  criteriaValue: 4 },
  { id: "maratonista", name: "Maratonista", icon: "🏃", description: "8h de trabalho em um dia",            category: "produtividade", rarity: "lendario", criteriaType: "work_hours_day",    criteriaValue: 8 },
  { id: "produtivo",   name: "Produtivo",   icon: "⚡", description: "Complete 5 tarefas em um dia",        category: "produtividade", rarity: "raro",     criteriaType: "tasks_in_day",      criteriaValue: 5 },

  // === ESPECIAIS & SECRETOS (5) ===
  { id: "voz_da_lu",   name: "Voz da Lu",   icon: "🎤", description: "Use um comando de voz pela primeira vez", category: "especiais", rarity: "raro",     criteriaType: "voice_used",      secret: true },
  { id: "agenda_sync", name: "Agenda Sync", icon: "📆", description: "Conecte o Google Calendar",               category: "especiais", rarity: "raro",     criteriaType: "google_calendar" },
  { id: "explorador",  name: "Explorador",  icon: "🗺️", description: "Visite todas as páginas do app",          category: "especiais", rarity: "epico",    criteriaType: "all_pages",       secret: true },
  { id: "noturno",     name: "Noturno",     icon: "🌙", description: "Use o app entre 2h e 5h da manhã",        category: "especiais", rarity: "raro",     criteriaType: "night_usage",     secret: true },
  { id: "vampiro",     name: "Vampiro",     icon: "🧛", description: "Ativou a rotina noturna — horários invertidos, vida ao contrário", category: "especiais", rarity: "lendario", criteriaType: "vampiro", secret: true },

  // === SOCIAL (3) ===
  { id: "primeiro_amigo", name: "Primeiro Amigo", icon: "🤝", description: "Adicione seu primeiro amigo",  category: "social", rarity: "comum", criteriaType: "friend_count", criteriaValue: 1 },
  { id: "sociavel",       name: "Sociável",       icon: "👥", description: "Tenha 5 amigos",               category: "social", rarity: "raro",  criteriaType: "friend_count", criteriaValue: 5 },
  { id: "popular",        name: "Popular",        icon: "🌟", description: "Tenha 10 amigos",              category: "social", rarity: "epico", criteriaType: "friend_count", criteriaValue: 10 },

  // === TREINO (8) ===
  { id: "primeiro_treino",    name: "Primeiro Treino",     icon: "💪", description: "Complete seu primeiro treino",                       category: "treino", rarity: "comum",    criteriaType: "first_workout" },
  { id: "ficha_completa",     name: "Ficha Completa",      icon: "📋", description: "Crie sua primeira ficha de treino",                  category: "treino", rarity: "comum",    criteriaType: "first_template" },
  { id: "consistente_gym",    name: "Consistente",         icon: "🏋️", description: "Treine 3 dias na mesma semana",                     category: "treino", rarity: "raro",     criteriaType: "training_week_count", criteriaValue: 3 },
  { id: "dedicado_gym",       name: "Rato de Academia",    icon: "🐀", description: "Treine 5 dias na mesma semana",                     category: "treino", rarity: "epico",    criteriaType: "training_week_count", criteriaValue: 5 },
  { id: "streak_treino_4",    name: "Sequência de Ferro",  icon: "⛓️", description: "4 semanas consecutivas treinando 3+ vezes",          category: "treino", rarity: "epico",    criteriaType: "training_streak_weeks", criteriaValue: 4 },
  { id: "streak_treino_12",   name: "Máquina",             icon: "🤖", description: "12 semanas consecutivas treinando 3+ vezes",         category: "treino", rarity: "lendario", criteriaType: "training_streak_weeks", criteriaValue: 12 },
  { id: "volume_100",         name: "Centenário",          icon: "🏆", description: "Complete 100 treinos",                               category: "treino", rarity: "epico",    criteriaType: "workout_total_count", criteriaValue: 100 },
  { id: "pr_hunter",          name: "Caçador de PR",       icon: "🎯", description: "Bata 10 recordes pessoais",                          category: "treino", rarity: "raro",     criteriaType: "pr_count", criteriaValue: 10 },

  // === CARDIO & CORRIDA (8) ===
  { id: "primeira_corrida",  name: "Primeira Corrida",      icon: "🏃", description: "Complete sua primeira corrida",                         category: "cardio", rarity: "comum",    criteriaType: "first_cardio" },
  { id: "corredor_5k",       name: "Corredor 5K",           icon: "🎯", description: "Complete uma corrida de 5km",                           category: "cardio", rarity: "raro",     criteriaType: "cardio_distance", criteriaValue: 5000 },
  { id: "corredor_10k",      name: "Corredor 10K",          icon: "🏅", description: "Complete uma corrida de 10km",                          category: "cardio", rarity: "epico",    criteriaType: "cardio_distance", criteriaValue: 10000 },
  { id: "meia_maratona",     name: "Meia Maratona",         icon: "🏆", description: "Complete uma corrida de 21km",                          category: "cardio", rarity: "lendario", criteriaType: "cardio_distance", criteriaValue: 21000 },
  { id: "strava_sync",       name: "Sync Ativado",          icon: "🔗", description: "Conecte um dispositivo",                                      category: "cardio", rarity: "raro",     criteriaType: "strava_connected" },
  { id: "cardio_streak_4",   name: "Ritmo Constante",       icon: "⚡", description: "4 semanas consecutivas com 2+ corridas",                category: "cardio", rarity: "epico",    criteriaType: "cardio_streak_weeks", criteriaValue: 4 },
  { id: "total_50km",        name: "Ultrapassando Limites", icon: "🌍", description: "Acumule 50km de corrida",                               category: "cardio", rarity: "raro",     criteriaType: "cardio_total_km", criteriaValue: 50 },
  { id: "total_500km",       name: "Explorador Urbano",     icon: "🗺️", description: "Acumule 500km de corrida",                              category: "cardio", rarity: "lendario", criteriaType: "cardio_total_km", criteriaValue: 500 },

  // === TERRITÓRIO (6) ===
  { id: "primeiro_hex",      name: "Primeiro Hexágono",     icon: "⬡",  description: "Capture seu primeiro hexágono",                         category: "territorio", rarity: "comum",    criteriaType: "first_hex_capture" },
  { id: "conquistador_100",  name: "Conquistador",          icon: "🏴", description: "Possua 100 hexágonos",                                  category: "territorio", rarity: "raro",     criteriaType: "hex_owned_count", criteriaValue: 100 },
  { id: "imperio_500",       name: "Império",               icon: "👑", description: "Possua 500 hexágonos",                                  category: "territorio", rarity: "epico",    criteriaType: "hex_owned_count", criteriaValue: 500 },
  { id: "invasor",           name: "Invasor",               icon: "⚔️", description: "Roube 50 hexágonos de amigos",                          category: "territorio", rarity: "raro",     criteriaType: "hex_stolen_count", criteriaValue: 50 },
  { id: "defensor",          name: "Defensor",              icon: "🛡️", description: "Recapture 20 hexágonos roubados",                       category: "territorio", rarity: "epico",    criteriaType: "hex_recaptured", criteriaValue: 20 },
  { id: "dominador_bairro",  name: "Dominador de Bairro",   icon: "🏘️", description: "Domine todos os hexágonos em 1km²",                    category: "territorio", rarity: "lendario", criteriaType: "hex_area_domination" },

  // === ESTUDOS (5) ===
  { id: "primeiro_estudo",   name: "Primeira Sessão",       icon: "📖", description: "Registre sua primeira sessão de estudo",               category: "estudos", rarity: "comum",    criteriaType: "first_study_session" },
  { id: "estudante_dedicado",name: "Estudante Dedicado",    icon: "📚", description: "Complete 10 sessões de estudo",                        category: "estudos", rarity: "raro",     criteriaType: "study_session_count", criteriaValue: 10 },
  { id: "rato_biblioteca",   name: "Rato de Biblioteca",    icon: "🦉", description: "Complete 50 sessões de estudo",                        category: "estudos", rarity: "epico",    criteriaType: "study_session_count", criteriaValue: 50 },
  { id: "topicos_dominados", name: "Conhecimento Sólido",   icon: "🧠", description: "Domine 10 tópicos",                                    category: "estudos", rarity: "raro",     criteriaType: "topic_mastered_count", criteriaValue: 10 },
  { id: "revisor_fiel",      name: "Revisor Fiel",          icon: "🔁", description: "Complete 20 revisões agendadas",                       category: "estudos", rarity: "epico",    criteriaType: "review_done_count", criteriaValue: 20 },
];

export const BADGE_MAP = new Map(BADGES.map(b => [b.id, b]));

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

// ==================== MÓDULO AGENDA (EVENTOS) ====================

export const EVENT_CATEGORIES = [
  { value: "trabalho", label: "Trabalho", emoji: "💼" },
  { value: "pessoal", label: "Pessoal", emoji: "👤" },
  { value: "saude", label: "Saúde", emoji: "💊" },
  { value: "educacao", label: "Educação", emoji: "📚" },
  { value: "outro", label: "Outro", emoji: "📌" },
] as const;

export const EVENT_COLORS = [
  { value: "#3B82F6", label: "Azul" },
  { value: "#8B5CF6", label: "Violeta" },
  { value: "#EC4899", label: "Pink" },
  { value: "#10B981", label: "Esmeralda" },
  { value: "#F59E0B", label: "Âmbar" },
  { value: "#EF4444", label: "Vermelho" },
  { value: "#06B6D4", label: "Ciano" },
] as const;

// ==================== LOJA DE QUARTOS ====================

export const ROOM_RARITY_CONFIG = {
  common: {
    label: "Comum",
    colors: {
      border: "border-zinc-400/50",
      glow: "shadow-zinc-400/20",
      bg: "bg-zinc-500/10",
      text: "text-zinc-400",
      badge: "bg-zinc-500/20 text-zinc-300 border-zinc-500/30",
      glowIntense: "",
      accentLine: "via-zinc-400/40",
    },
    priceRange: { min: 0, max: 15 },
  },
  rare: {
    label: "Raro",
    colors: {
      border: "border-blue-400/50",
      glow: "shadow-blue-400/25",
      bg: "bg-blue-500/10",
      text: "text-blue-400",
      badge: "bg-blue-500/20 text-blue-300 border-blue-500/30",
      glowIntense: "shadow-[0_0_30px_rgba(59,130,246,0.2)]",
      accentLine: "via-blue-400/60",
    },
    priceRange: { min: 20, max: 50 },
  },
  epic: {
    label: "Épico",
    colors: {
      border: "border-purple-400/50",
      glow: "shadow-purple-400/25",
      bg: "bg-purple-500/10",
      text: "text-purple-400",
      badge: "bg-purple-500/20 text-purple-300 border-purple-500/30",
      glowIntense: "shadow-[0_0_40px_rgba(168,85,247,0.25)]",
      accentLine: "via-purple-400/70",
    },
    priceRange: { min: 60, max: 120 },
  },
  legendary: {
    label: "Lendário",
    colors: {
      border: "border-amber-400/50",
      glow: "shadow-amber-400/25",
      bg: "bg-amber-500/10",
      text: "text-amber-400",
      badge: "bg-amber-500/20 text-amber-300 border-amber-500/30",
      glowIntense: "shadow-[0_0_50px_rgba(245,158,11,0.3)]",
      accentLine: "via-amber-400/80",
    },
    priceRange: { min: 150, max: 300 },
  },
  exclusive: {
    label: "Exclusivo",
    colors: {
      border: "border-red-400/50",
      glow: "shadow-red-400/25",
      bg: "bg-red-500/10",
      text: "text-red-400",
      badge: "bg-red-500/20 text-red-300 border-red-500/30",
      glowIntense: "shadow-[0_0_50px_rgba(244,63,94,0.3)]",
      accentLine: "via-rose-400/80",
    },
    priceRange: { min: 0, max: 0 },
  },
} as const;

export const ROOM_RARITY_ORDER = ["common", "rare", "epic", "legendary", "exclusive"] as const;

// Personagens usam o mesmo sistema de raridade
export const CHARACTER_RARITY_CONFIG = ROOM_RARITY_CONFIG;
export const CHARACTER_RARITY_ORDER = ROOM_RARITY_ORDER;

// Tags predefinidas para hábitos e tarefas
export const PREDEFINED_TAGS = [
  { id: "trabalho", label: "Trabalho", color: "#3B82F6", icon: "💼" },
  { id: "pessoal", label: "Pessoal", color: "#8B5CF6", icon: "🏠" },
  { id: "saude", label: "Saúde", color: "#10B981", icon: "❤️" },
  { id: "estudo", label: "Estudo", color: "#F59E0B", icon: "📚" },
  { id: "fitness", label: "Fitness", color: "#EF4444", icon: "💪" },
  { id: "financas", label: "Finanças", color: "#06B6D4", icon: "💰" },
  { id: "hobby", label: "Hobby", color: "#EC4899", icon: "🎨" },
] as const;

// Dias da semana (1=Seg, 7=Dom)
export const WEEKDAY_LABELS = [
  { value: 1, short: "Seg", long: "Segunda" },
  { value: 2, short: "Ter", long: "Terça" },
  { value: 3, short: "Qua", long: "Quarta" },
  { value: 4, short: "Qui", long: "Quinta" },
  { value: 5, short: "Sex", long: "Sexta" },
  { value: 6, short: "Sáb", long: "Sábado" },
  { value: 7, short: "Dom", long: "Domingo" },
] as const;
