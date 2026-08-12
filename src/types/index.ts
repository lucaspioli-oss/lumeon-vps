export interface Habit {
  id: string;
  name: string;
  icon: string;
  monthlyGoal: number;
  dailyFrequency: number;
  category: string; // "general" | "medicine"
  time?: string | null;
  weekdays?: number[] | null;
  notes?: string | null;
  tag?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface Day {
  id: string;
  date: string;
  checkInAt: Date | null;
  checkOutAt: Date | null;
  status: "pending" | "active" | "completed";
  createdAt: Date;
  updatedAt: Date;
}

export interface Completion {
  id: string;
  habitId: string;
  date: string;
  count: number;
  createdAt: Date;
}

export interface UserStats {
  id: string;
  totalXp: number;
  totalCoins: number;
  globalStreak: number;
  bestStreak: number;
  perfectStreak: number;
  streakShields: number;
  shieldedDates: string;
  level: number;
  title: string;
  updatedAt: Date;
}

export interface Settings {
  id: string;
  checkInTime: string;
  checkOutTime: string;
  waterGoalMl: number;
  mealPlanDismissed: boolean;
  macrosDismissed: boolean;
  palette: string;
  colorMode: string;
  // WhatsApp Notifications
  whatsappPhone?: string | null;
  whatsappVerified?: boolean;
  whatsappOptIn?: boolean;
  notifCheckIn?: boolean;
  notifCheckOut?: boolean;
  notifHabitReminder?: boolean;
  notifReminderDue?: boolean;
  notifStreakRisk?: boolean;
  notifDailySummary?: boolean;
  notifEventReminder?: boolean;
  notifMedicineReminder?: boolean;
  notifMedicineFollowup?: boolean;
  notifHabitIncomplete?: boolean;
  notifAgendaMorning?: boolean;
  notifDailyInsight?: boolean;
  notifQuietStart?: string | null;
  notifQuietEnd?: string | null;
  nightRoutine?: boolean;
  notifTerritoryStolen?: boolean;
  activityVersion?: number;
}

export interface HabitWithProgress extends Habit {
  completedThisMonth: number;
  streak: number;
  completedToday: boolean;
  completionCountToday: number;
}

export interface DayProgress {
  total: number;
  completed: number;
  percentage: number;
}

export interface MonthProgress {
  totalPossible: number;
  totalCompleted: number;
  percentage: number;
}

export interface Toast {
  id: string;
  message: string;
  type: "success" | "error" | "info" | "levelup" | "badge";
  xp?: number;
  coins?: number;
  level?: number;
  title?: string;
  duration?: number;
  badgeIcon?: string;
  badgeRarity?: BadgeRarity;
}

// ==================== SISTEMA DE BADGES ====================

export type BadgeRarity = "comum" | "raro" | "epico" | "lendario";

export type BadgeCategory =
  | "primeiros_passos"
  | "streaks"
  | "xp_niveis"
  | "habitos"
  | "financas"
  | "alimentacao"
  | "produtividade"
  | "especiais"
  | "social"
  | "treino"
  | "cardio"
  | "territorio"
  | "estudos";

export type BadgeCriteriaType =
  | "first_checkin"
  | "first_habit"
  | "first_task"
  | "first_meal"
  | "first_pomodoro"
  | "profile_complete"
  | "streak_days"
  | "shield_used"
  | "xp_total"
  | "level_reached"
  | "perfect_day"
  | "perfect_streak"
  | "habit_count"
  | "medicine_streak"
  | "early_checkin_streak"
  | "late_checkout_streak"
  | "habit_goal_half"
  | "transaction_count"
  | "pluggy_connected"
  | "finance_analysis"
  | "positive_month"
  | "positive_months_streak"
  | "reminders_resolved"
  | "water_goal_once"
  | "water_goal_days"
  | "meal_photo"
  | "meal_all_days"
  | "meal_plan_generated"
  | "meal_barcode"
  | "pomodoro_count"
  | "work_hours_total"
  | "work_hours_day"
  | "tasks_in_day"
  | "voice_used"
  | "google_calendar"
  | "all_pages"
  | "night_usage"
  | "vampiro"
  | "friend_count"
  | "first_workout"
  | "first_template"
  | "training_week_count"
  | "training_streak_weeks"
  | "workout_total_count"
  | "pr_count"
  | "first_cardio"
  | "cardio_distance"
  | "strava_connected"
  | "cardio_streak_weeks"
  | "cardio_total_km"
  | "first_hex_capture"
  | "hex_owned_count"
  | "hex_stolen_count"
  | "hex_recaptured"
  | "hex_area_domination"
  | "first_study_session"
  | "study_session_count"
  | "topic_mastered_count"
  | "review_done_count";

export interface BadgeDefinition {
  id: string;
  name: string;
  icon: string;
  description: string;
  category: BadgeCategory;
  rarity: BadgeRarity;
  criteriaType: BadgeCriteriaType;
  criteriaValue?: number;
  secret?: boolean;
}

export interface BadgeWithStatus extends BadgeDefinition {
  unlocked: boolean;
  unlockedAt?: string;
}

export interface NewBadgeUnlock {
  badge: BadgeDefinition;
  unlockedAt: Date;
}

// ==================== MÓDULO FINANCEIRO ====================

export interface Category {
  id: string;
  name: string;
  emoji: string;
  color: string;
  isDefault: boolean;
}

export interface Transaction {
  id: string;
  type: "income" | "expense";
  amount: number;
  date: string;
  note?: string;
  categoryId: string;
  category?: Category;
  createdAt: Date;
}

export interface FinanceSummary {
  totalIncome: number;
  totalExpense: number;
  periodBalance: number;
  currentBalance: number;
  todayExpense: number;
  bankBalance: number;
}

export interface CategoryBreakdown {
  name: string;
  emoji: string;
  amount: number;
  color: string;
  percentage: number;
}

// ==================== MÓDULO ALIMENTAÇÃO ====================

export type MealType = "breakfast" | "lunch" | "dinner" | "snack";
export type MealQuality = "healthy" | "ok" | "heavy";

export interface Meal {
  id: string;
  date: string;
  type: MealType;
  quality: MealQuality;
  time?: string;
  note?: string;
  createdAt: Date;
}

export interface MealSummary {
  mealsToday: number;
  healthyCount: number;
  okCount: number;
  heavyCount: number;
}

export interface WaterIntake {
  id: string;
  date: string;
  milliliters: number;
  goalReached: boolean;
  createdAt: Date;
  updatedAt: Date;
}

// ==================== MÓDULO TAREFAS ====================

export type TaskType = "normal" | "draggable" | "recurring";
export type TaskPriority = "low" | "medium" | "high";

export interface Subtask {
  id: string;
  text: string;
  completed: boolean;
  position: number;
}

export interface TaskRecurrence {
  type: "daily" | "weekly" | "monthly";
  weekdays?: number[];
  dayOfMonth?: number;
}

export interface Task {
  id: string;
  title: string;
  date: string;
  type: TaskType;
  priority: TaskPriority;
  completed: boolean;
  completedAt?: Date;
  position?: number;
  time?: string;
  description?: string | null;
  subtasks?: Subtask[];
  recurrence?: TaskRecurrence | null;
  parentTaskId?: string | null;
  tag?: string | null;
  createdAt: Date;
}

export interface TaskSummary {
  totalToday: number;
  completedToday: number;
  pendingToday: number;
}

// ==================== MÓDULO OPEN FINANCE (PLUGGY) ====================

export type PluggyItemStatus = "CONNECTING" | "CONNECTED" | "UPDATING" | "ERROR" | "DISCONNECTED";

export interface PluggyAccount {
  id: string;
  pluggyAccountId: string;
  type: "BANK" | "CREDIT";
  subtype: string | null;
  name: string;
  balance: number;
  currencyCode: string;
  creditLimit: number | null;
  lastSyncAt: string | null;
}

export interface PluggyItem {
  id: string;
  pluggyItemId: string;
  connectorName: string | null;
  connectorId: number | null;
  status: PluggyItemStatus;
  lastSyncAt: string | null;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
  accounts: PluggyAccount[];
}

export interface PluggyTransaction {
  id: string;
  pluggyTransactionId: string;
  description: string;
  descriptionRaw: string | null;
  amount: number;
  date: string;
  type: "DEBIT" | "CREDIT";
  status: "PENDING" | "POSTED";
  category: string | null;
  paymentMethod: string | null;
  currencyCode: string;
  aiCategory: string | null;
  aiEmoji: string | null;
  aiMerchant: string | null;
  pluggyAccount: {
    id: string;
    name: string;
    type: "BANK" | "CREDIT";
    pluggyItem: { connectorName: string | null };
  };
}

export interface PluggyAccountsSummary {
  accounts: (PluggyAccount & {
    pluggyItem: { id: string; connectorName: string | null; status: string };
  })[];
  summary: {
    totalBalance: number;
    totalCreditUsed: number;
  };
}

// ==================== MÓDULO AGENDA (EVENTOS) ====================

export type EventCategory = "trabalho" | "pessoal" | "saude" | "educacao" | "outro";
export type EventRecurrence = "daily" | "weekly" | "biweekly" | "monthly" | "yearly";

export interface CalendarEvent {
  id: string;
  title: string;
  description?: string | null;
  startDate: string;  // YYYY-MM-DD
  startTime: string;  // HH:MM
  endDate: string;    // YYYY-MM-DD
  endTime: string;    // HH:MM
  color: string;
  category: EventCategory | "google";
  recurrence?: EventRecurrence | null;
  recurrenceEnd?: string | null;
  weekdays?: string | null;
  exceptions?: string | null;
  isGoogleEvent?: boolean;
  isGoogleTask?: boolean;
  isAllDay?: boolean;
  googleEventId?: string | null;
  googleCalendarId?: string | null;
  googleRecurringEventId?: string | null;
  htmlLink?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface EventOccurrence extends CalendarEvent {
  isRecurring: boolean;
  originalEventId: string;
  occurrenceDate: string;  // YYYY-MM-DD da ocorrência específica
}

// ==================== MÓDULO LEMBRETES ====================

export interface Reminder {
  id: string;
  title: string;
  note?: string | null;
  amount?: number | null;
  dueDate?: string | null;
  resolved: boolean;
  resolvedAt?: Date | null;
  deletedAt?: Date | null;
  createdAt: Date;
}

// ==================== RANKING ====================

export type RankingTitleAnimation =
  | "NONE"
  | "PULSE"
  | "SHIMMER"
  | "HOLOGRAPHIC"
  | "FIRE"
  | "ICE"
  | "ELECTRIC";

export interface RankingSpecialTitle {
  name: string;
  iconEmoji: string | null;
  color: string;
  glowColor: string;
  animationType: RankingTitleAnimation;
  rarity: "SPECIAL" | "RARE" | "EPIC" | "LEGENDARY";
}

export interface RankingEntry {
  rank: number;
  userId: string;
  username: string | null;
  name: string | null;
  image: string | null;
  level: number;
  title: string;
  totalXp: number;
  globalStreak: number;
  isCurrentUser: boolean;
  /** Título especial global ativo (cosmético no ranking). null se não tem. */
  specialTitle?: RankingSpecialTitle | null;
}

export interface RankingData {
  tab: "global" | "friends";
  rankings: RankingEntry[];
  totalUsers?: number;
  currentUser: RankingEntry;
  currentUserInList: boolean;
}

// ==================== LOJA DE QUARTOS ====================

export type RoomRarity = "common" | "rare" | "epic" | "legendary" | "exclusive";

export interface RoomTemplate {
  id: string;
  name: string;
  description: string | null;
  rarity: RoomRarity;
  priceCoins: number;
  previewUrl: string;
  thumbnailUrl: string | null;
  available: boolean;
  featured: boolean;
  sortOrder: number;
}

export interface RoomTemplateWithOwnership extends RoomTemplate {
  owned: boolean;
  isActive: boolean;
}

export interface UserRoomData {
  templateId: string;
  templateName: string;
  previewUrl: string;
  thumbnailUrl: string | null;
  rarity: RoomRarity;
}

// ==================== PERSONAGENS ====================

export interface CharacterTemplate {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  rarity: RoomRarity;
  priceCoins: number;
  requiredLevel: number;
  previewUrl: string;
  thumbnailUrl: string | null;
  isStarter: boolean;
  starterGender: string | null;
  available: boolean;
  featured: boolean;
  sortOrder: number;
}

export interface CharacterWithOwnership extends CharacterTemplate {
  owned: boolean;
  isActive: boolean;
}

export interface RoomCharacterRenderStatus {
  status: "pending" | "rendering" | "completed" | "failed" | null;
  outputUrl: string | null;
}
