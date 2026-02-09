export interface Habit {
  id: string;
  name: string;
  icon: string;
  monthlyGoal: number;
  dailyFrequency: number;
  category: string; // "general" | "medicine"
  time?: string | null;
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
  type: "success" | "error" | "info" | "levelup";
  xp?: number;
  coins?: number;
  level?: number;
  title?: string;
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

// ==================== MÓDULO LEMBRETES ====================

export interface Reminder {
  id: string;
  title: string;
  note?: string | null;
  amount?: number | null;
  resolved: boolean;
  resolvedAt?: Date | null;
  deletedAt?: Date | null;
  createdAt: Date;
}
