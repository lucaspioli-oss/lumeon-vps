export interface Habit {
  id: string;
  name: string;
  icon: string;
  monthlyGoal: number;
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
}

export interface HabitWithProgress extends Habit {
  completedThisMonth: number;
  streak: number;
  completedToday: boolean;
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
  balance: number;
  todayExpense: number;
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
