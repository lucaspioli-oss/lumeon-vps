import { prisma } from "@/lib/db";
import { BADGES, BADGE_MAP } from "@/lib/constants";
import { logAudit } from "@/lib/audit";
import type { BadgeCriteriaType, BadgeDefinition, NewBadgeUnlock } from "@/types";

/**
 * i18n helper para nomes/descrições de badges.
 *
 * Os textos PT em `@/lib/constants` (BADGES) permanecem como fallback canônico.
 * As traduções vivem no namespace next-intl "gamification" sob a chave
 * `badges.<id>.name` / `badges.<id>.description` (messages/{pt-BR,en,es}/gamification.json).
 *
 * `t` é o tradutor do namespace "gamification" (de useTranslations/getTranslations).
 * Se uma chave não existir, caímos no texto PT do badge — nenhum id/criteria é tocado.
 */
type GamificationTranslator = ((key: string) => string) & {
  has?: (key: string) => boolean;
};

export function getBadgeName(
  badgeId: string,
  t: GamificationTranslator,
  fallback?: string
): string {
  const fb = fallback ?? BADGE_MAP.get(badgeId)?.name ?? badgeId;
  const key = `badges.${badgeId}.name`;
  try {
    if (typeof t.has === "function" && !t.has(key)) return fb;
    const translated = t(key);
    return translated && translated !== key ? translated : fb;
  } catch {
    return fb;
  }
}

export function getBadgeDescription(
  badgeId: string,
  t: GamificationTranslator,
  fallback?: string
): string {
  const fb = fallback ?? BADGE_MAP.get(badgeId)?.description ?? "";
  const key = `badges.${badgeId}.description`;
  try {
    if (typeof t.has === "function" && !t.has(key)) return fb;
    const translated = t(key);
    return translated && translated !== key ? translated : fb;
  } catch {
    return fb;
  }
}

// Mapeia trigger -> criteriaTypes relevantes para evitar checar todos os 51 badges
const TRIGGER_CRITERIA_MAP: Record<string, BadgeCriteriaType[]> = {
  checkin:            ["first_checkin", "streak_days", "early_checkin_streak", "vampiro"],
  checkout:           ["streak_days", "perfect_day", "perfect_streak", "late_checkout_streak", "xp_total", "level_reached", "vampiro"],
  habit:              ["first_habit", "perfect_day", "perfect_streak", "streak_days", "habit_count", "medicine_streak", "habit_goal_half", "xp_total", "level_reached"],
  task:               ["first_task", "tasks_in_day", "xp_total", "level_reached"],
  meal:               ["first_meal", "meal_photo", "meal_barcode", "meal_all_days", "xp_total", "level_reached"],
  water:              ["water_goal_once", "water_goal_days", "xp_total", "level_reached"],
  finance:            ["transaction_count", "xp_total"],
  pluggy:             ["pluggy_connected"],
  finance_analysis:   ["finance_analysis"],
  reminder:           ["reminders_resolved", "xp_total", "level_reached"],
  pomodoro:           ["first_pomodoro", "pomodoro_count"],
  work_timer:         ["work_hours_total", "work_hours_day"],
  shield:             ["shield_used"],
  voice:              ["voice_used"],
  google_calendar:    ["google_calendar"],
  profile:            ["profile_complete"],
  meal_plan:          ["meal_plan_generated"],
  page_visit:         ["all_pages", "night_usage"],
  friendship:         ["friend_count"],
  settings_update:    ["vampiro"],
  training:           ["first_workout", "first_template", "training_week_count", "training_streak_weeks", "workout_total_count", "pr_count", "xp_total", "level_reached"],
  cardio:             ["first_cardio", "cardio_distance", "cardio_streak_weeks", "cardio_total_km"],
  strava:             ["strava_connected"],
  territory:          ["first_hex_capture", "hex_owned_count", "hex_stolen_count", "hex_recaptured", "hex_area_domination"],
  estudos:            ["first_study_session", "study_session_count", "topic_mastered_count", "review_done_count", "xp_total", "level_reached"],
};

// Criteria que precisam de userStats — pré-buscamos uma vez para economizar queries
const STATS_CRITERIA = new Set(["streak_days", "xp_total", "level_reached", "perfect_day", "perfect_streak"]);

export async function checkBadges(
  userId: string,
  trigger: string,
  context?: Record<string, unknown>
): Promise<NewBadgeUnlock[]> {
  try {
    const criteriaToCheck = TRIGGER_CRITERIA_MAP[trigger];
    if (!criteriaToCheck || criteriaToCheck.length === 0) return [];

    // 1. Buscar badges já desbloqueados
    const unlockedBadges = await prisma.userBadge.findMany({
      where: { userId },
      select: { badgeId: true },
    });
    const unlockedSet = new Set(unlockedBadges.map(b => b.badgeId));

    // 2. Filtrar candidatos (matching criteria + não desbloqueados)
    const candidates = BADGES.filter(
      b => criteriaToCheck.includes(b.criteriaType) && !unlockedSet.has(b.id)
    );
    if (candidates.length === 0) return [];

    // 3. Pré-buscar userStats uma vez se algum candidato precisar
    const needsStats = candidates.some(b => STATS_CRITERIA.has(b.criteriaType));
    const sharedStats = needsStats
      ? await prisma.userStats.findUnique({ where: { userId } })
      : null;
    const enrichedContext = { ...context, _sharedStats: sharedStats };

    // 4. Avaliar todos os candidatos em paralelo
    const results = await Promise.all(
      candidates.map(badge => evaluateBadge(badge, userId, enrichedContext))
    );
    const newUnlocks: NewBadgeUnlock[] = candidates
      .filter((_, i) => results[i])
      .map(badge => ({ badge, unlockedAt: new Date() }));

    // 5. Persistir desbloqueios (individual para saber quais são realmente novos)
    if (newUnlocks.length > 0) {
      const { createNotification } = await import("@/lib/in-app-notifications");
      const confirmedUnlocks: NewBadgeUnlock[] = [];

      for (const unlock of newUnlocks) {
        try {
          await prisma.userBadge.create({
            data: { badgeId: unlock.badge.id, userId },
          });
          confirmedUnlocks.push(unlock);

          logAudit({ userId, action: "badge_unlock", source: "badge", detail: `${unlock.badge.icon} ${unlock.badge.name} (${unlock.badge.rarity})` }).catch(() => {});

          createNotification({
            userId,
            type: "badge_unlocked",
            title: "🏆 Nova conquista!",
            body: `Você desbloqueou a conquista ${unlock.badge.icon} ${unlock.badge.name}! — ${unlock.badge.description}`,
            actionUrl: null,
            metadata: {
              badgeId: unlock.badge.id,
              badgeName: unlock.badge.name,
              badgeIcon: unlock.badge.icon,
              badgeRarity: unlock.badge.rarity,
              badgeDescription: unlock.badge.description,
              badgeCategory: unlock.badge.category,
            },
          }).catch(() => {});
        } catch {
          // Badge já desbloqueado (unique constraint) — pular notificação
        }
      }

      return confirmedUnlocks;
    }

    return newUnlocks;
  } catch (error) {
    console.error("[Badge Engine] Error:", error);
    return [];
  }
}

async function evaluateBadge(
  badge: BadgeDefinition,
  userId: string,
  context?: Record<string, unknown>
): Promise<boolean> {
  try {
    switch (badge.criteriaType) {
      // === PRIMEIROS PASSOS ===
      case "first_checkin": {
        const count = await prisma.day.count({
          where: { userId, status: { in: ["active", "completed"] } },
        });
        return count >= 1;
      }
      case "first_habit": {
        const count = await prisma.completion.count({ where: { userId } });
        return count >= 1;
      }
      case "first_task": {
        const count = await prisma.task.count({ where: { userId, completed: true } });
        return count >= 1;
      }
      case "first_meal": {
        const count = await prisma.meal.count({ where: { userId } });
        return count >= 1;
      }
      case "first_pomodoro": {
        const state = await prisma.pomodoroState.findUnique({ where: { userId } });
        return (state?.completedToday ?? 0) >= 1;
      }
      case "profile_complete": {
        const user = await prisma.user.findUnique({
          where: { id: userId },
          select: { image: true, name: true },
        });
        return !!(user?.image && user?.name && user.name.trim().length > 0);
      }

      // === STREAKS ===
      case "streak_days": {
        // Usa userStats pré-buscado se disponível
        const stats = (context?._sharedStats as { globalStreak?: number } | null) ??
          await prisma.userStats.findUnique({ where: { userId } });
        return (stats?.globalStreak ?? 0) >= (badge.criteriaValue ?? 0);
      }
      case "shield_used": {
        return context?.shieldJustBought === true;
      }

      // === XP & NIVEIS ===
      case "xp_total": {
        const stats = (context?._sharedStats as { totalXp?: number } | null) ??
          await prisma.userStats.findUnique({ where: { userId } });
        return (stats?.totalXp ?? 0) >= (badge.criteriaValue ?? 0);
      }
      case "level_reached": {
        const stats = (context?._sharedStats as { level?: number } | null) ??
          await prisma.userStats.findUnique({ where: { userId } });
        return (stats?.level ?? 1) >= (badge.criteriaValue ?? 0);
      }

      // === HABITOS ===
      case "perfect_day": {
        const stats = (context?._sharedStats as { perfectStreak?: number } | null) ??
          await prisma.userStats.findUnique({ where: { userId } });
        return (stats?.perfectStreak ?? 0) >= 1 || context?.allCompleted === true;
      }
      case "perfect_streak": {
        const stats = (context?._sharedStats as { perfectStreak?: number } | null) ??
          await prisma.userStats.findUnique({ where: { userId } });
        return (stats?.perfectStreak ?? 0) >= (badge.criteriaValue ?? 0);
      }
      case "habit_count": {
        const count = await prisma.habit.count({ where: { userId } });
        return count >= (badge.criteriaValue ?? 0);
      }
      case "medicine_streak": {
        // Busca todos os hábitos de remédio do usuário
        const medicineHabits = await prisma.habit.findMany({
          where: { userId, category: "medicine" },
          select: { id: true },
        });
        if (medicineHabits.length === 0) return false;

        const days = badge.criteriaValue ?? 30;
        const today = new Date();
        const startDate = new Date(today);
        startDate.setDate(startDate.getDate() - (days - 1));
        const startStr = startDate.toISOString().split("T")[0];
        const todayStr = today.toISOString().split("T")[0];
        const habitIds = medicineHabits.map(h => h.id);

        // Uma única query em vez de days × habits queries sequenciais
        const completions = await prisma.completion.findMany({
          where: {
            userId,
            habitId: { in: habitIds },
            date: { gte: startStr, lte: todayStr },
            count: { gte: 1 },
          },
          select: { habitId: true, date: true },
        });

        const completionSet = new Set(completions.map(c => `${c.habitId}|${c.date}`));

        for (let d = 0; d < days; d++) {
          const date = new Date(today);
          date.setDate(date.getDate() - d);
          const dateStr = date.toISOString().split("T")[0];
          for (const habit of medicineHabits) {
            if (!completionSet.has(`${habit.id}|${dateStr}`)) return false;
          }
        }
        return true;
      }
      case "early_checkin_streak": {
        const days = badge.criteriaValue ?? 7;
        const recentDays = await prisma.day.findMany({
          where: { userId, checkInAt: { not: null } },
          orderBy: { date: "desc" },
          take: days,
          select: { checkInAt: true },
        });
        if (recentDays.length < days) return false;
        return recentDays.every(d => d.checkInAt!.getHours() < 7);
      }
      case "late_checkout_streak": {
        const days = badge.criteriaValue ?? 7;
        const recentDays = await prisma.day.findMany({
          where: { userId, checkOutAt: { not: null } },
          orderBy: { date: "desc" },
          take: days,
          select: { checkOutAt: true },
        });
        if (recentDays.length < days) return false;
        return recentDays.every(d => d.checkOutAt!.getHours() >= 23);
      }
      case "habit_goal_half": {
        // Checa se algum hábito atingiu 50% da meta mensal no mês corrente
        const now = new Date();
        const year = now.getFullYear();
        const month = String(now.getMonth() + 1).padStart(2, "0");
        const monthPrefix = `${year}-${month}`;

        const habits = await prisma.habit.findMany({
          where: { userId },
          select: { id: true, monthlyGoal: true },
        });
        if (habits.length === 0) return false;

        // Uma query agrupada em vez de N queries individuais
        const completionGroups = await prisma.completion.groupBy({
          by: ["habitId"],
          where: {
            userId,
            habitId: { in: habits.map(h => h.id) },
            date: { startsWith: monthPrefix },
            count: { gte: 1 },
          },
          _count: { habitId: true },
        });

        const countByHabit = new Map(completionGroups.map(g => [g.habitId, g._count.habitId]));
        return habits.some(h => (countByHabit.get(h.id) ?? 0) >= Math.ceil(h.monthlyGoal / 2));
      }

      // === FINANCAS ===
      case "transaction_count": {
        const count = await prisma.transaction.count({ where: { userId } });
        return count >= (badge.criteriaValue ?? 0);
      }
      case "pluggy_connected": {
        const count = await prisma.pluggyItem.count({
          where: { userId, status: "CONNECTED" },
        });
        return count >= 1;
      }
      case "finance_analysis": {
        const analysis = await prisma.aiFinancialAnalysis.findFirst({
          where: { userId },
        });
        return !!analysis;
      }
      case "positive_month": {
        const now = new Date();
        const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        const year = lastMonth.getFullYear();
        const month = String(lastMonth.getMonth() + 1).padStart(2, "0");
        const monthPrefix = `${year}-${month}`;

        const transactions = await prisma.transaction.findMany({
          where: { userId, date: { startsWith: monthPrefix } },
          select: { type: true, amount: true },
        });
        if (transactions.length === 0) return false;

        const income = transactions.filter(t => t.type === "income").reduce((s, t) => s + t.amount, 0);
        const expense = transactions.filter(t => t.type === "expense").reduce((s, t) => s + t.amount, 0);
        return income > expense;
      }
      case "positive_months_streak": {
        const months = badge.criteriaValue ?? 3;
        const now = new Date();
        for (let m = 1; m <= months; m++) {
          const target = new Date(now.getFullYear(), now.getMonth() - m, 1);
          const year = target.getFullYear();
          const month = String(target.getMonth() + 1).padStart(2, "0");
          const monthPrefix = `${year}-${month}`;

          const transactions = await prisma.transaction.findMany({
            where: { userId, date: { startsWith: monthPrefix } },
            select: { type: true, amount: true },
          });
          if (transactions.length === 0) return false;

          const income = transactions.filter(t => t.type === "income").reduce((s, t) => s + t.amount, 0);
          const expense = transactions.filter(t => t.type === "expense").reduce((s, t) => s + t.amount, 0);
          if (income <= expense) return false;
        }
        return true;
      }
      case "reminders_resolved": {
        const count = await prisma.reminder.count({
          where: { userId, resolved: true },
        });
        return count >= (badge.criteriaValue ?? 0);
      }

      // === ALIMENTACAO & AGUA ===
      case "water_goal_once": {
        const count = await prisma.waterIntake.count({
          where: { userId, goalReached: true },
        });
        return count >= 1;
      }
      case "water_goal_days": {
        const count = await prisma.waterIntake.count({
          where: { userId, goalReached: true },
        });
        return count >= (badge.criteriaValue ?? 0);
      }
      case "meal_photo": {
        const count = await prisma.meal.count({
          where: { userId, estimateSource: "photo" },
        });
        return count >= 1;
      }
      case "meal_barcode": {
        const count = await prisma.meal.count({
          where: { userId, estimateSource: { in: ["barcode", "label_photo"] } },
        });
        return count >= 1;
      }
      case "meal_all_days": {
        // Checa se registrou ao menos 3 refeições por dia nos últimos N dias
        const days = badge.criteriaValue ?? 7;
        const now = new Date();
        const startDate = new Date(now);
        startDate.setDate(startDate.getDate() - (days - 1));
        const startStr = startDate.toISOString().split("T")[0];
        const todayStr = now.toISOString().split("T")[0];

        // Uma única query em vez de N queries por dia
        const meals = await prisma.meal.findMany({
          where: { userId, date: { gte: startStr, lte: todayStr } },
          select: { date: true },
        });

        const mealsByDate = new Map<string, number>();
        for (const meal of meals) {
          mealsByDate.set(meal.date, (mealsByDate.get(meal.date) ?? 0) + 1);
        }

        for (let d = 0; d < days; d++) {
          const date = new Date(now);
          date.setDate(date.getDate() - d);
          const dateStr = date.toISOString().split("T")[0];
          if ((mealsByDate.get(dateStr) ?? 0) < 3) return false;
        }
        return true;
      }
      case "meal_plan_generated": {
        const plan = await prisma.mealPlan.findFirst({ where: { userId } });
        return !!plan;
      }

      // === PRODUTIVIDADE ===
      case "pomodoro_count": {
        const state = await prisma.pomodoroState.findUnique({ where: { userId } });
        return (state?.completedToday ?? 0) >= (badge.criteriaValue ?? 0);
      }
      case "work_hours_total": {
        const result = await prisma.workSession.aggregate({
          where: { userId },
          _sum: { workSeconds: true },
        });
        const totalHours = (result._sum.workSeconds ?? 0) / 3600;
        return totalHours >= (badge.criteriaValue ?? 0);
      }
      case "work_hours_day": {
        const today = new Date().toISOString().split("T")[0];
        const result = await prisma.workSession.aggregate({
          where: { userId, date: today },
          _sum: { workSeconds: true },
        });
        const hours = (result._sum.workSeconds ?? 0) / 3600;
        return hours >= (badge.criteriaValue ?? 0);
      }
      case "tasks_in_day": {
        const date = (context?.date as string) || new Date().toISOString().split("T")[0];
        const count = await prisma.task.count({
          where: { userId, date, completed: true },
        });
        return count >= (badge.criteriaValue ?? 0);
      }

      // === ESPECIAIS ===
      case "voice_used": {
        return context?.voiceJustUsed === true;
      }
      case "google_calendar": {
        const integration = await prisma.googleCalendarIntegration.findFirst({
          where: { userId },
        });
        return !!integration;
      }
      case "all_pages": {
        return context?.allPagesVisited === true;
      }
      case "night_usage": {
        const hour = new Date().getHours();
        return hour >= 2 && hour < 5;
      }
      case "vampiro": {
        const vampiroSettings = await prisma.settings.findUnique({
          where: { userId },
          select: { nightRoutine: true },
        });
        return vampiroSettings?.nightRoutine === true;
      }

      case "friend_count": {
        const friendCount = await prisma.friendship.count({
          where: {
            status: "accepted",
            OR: [{ requesterId: userId }, { addresseeId: userId }],
          },
        });
        return friendCount >= (badge.criteriaValue ?? 1);
      }

      // === TREINO ===
      case "first_workout": {
        const workoutCount = await prisma.workoutSession.count({
          where: { userId, status: "completed" },
        });
        return workoutCount >= 1;
      }
      case "first_template": {
        const templateCount = await prisma.workoutTemplate.count({
          where: { userId, isActive: true },
        });
        return templateCount >= 1;
      }
      case "training_week_count": {
        const now = new Date();
        const dayOfWeek = now.getDay();
        const mondayOffset = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
        const monday = new Date(now);
        monday.setDate(now.getDate() + mondayOffset);
        monday.setHours(0, 0, 0, 0);
        const sundayEnd = new Date(monday);
        sundayEnd.setDate(monday.getDate() + 7);
        const weekSessions = await prisma.workoutSession.count({
          where: {
            userId,
            status: "completed",
            date: { gte: monday.toISOString().split("T")[0], lt: sundayEnd.toISOString().split("T")[0] },
          },
        });
        return weekSessions >= (badge.criteriaValue ?? 3);
      }
      case "training_streak_weeks": {
        const weeks = badge.criteriaValue ?? 4;
        const now = new Date();

        // Calcula os limites de cada semana necessária
        const weekBounds: Array<{ start: string; end: string }> = [];
        for (let w = 0; w < weeks; w++) {
          const weekStart = new Date(now);
          const dow = weekStart.getDay();
          const mOffset = dow === 0 ? -6 : 1 - dow;
          weekStart.setDate(weekStart.getDate() + mOffset - (w * 7));
          weekStart.setHours(0, 0, 0, 0);
          const weekEnd = new Date(weekStart);
          weekEnd.setDate(weekStart.getDate() + 7);
          weekBounds.push({
            start: weekStart.toISOString().split("T")[0],
            end: weekEnd.toISOString().split("T")[0],
          });
        }

        // Uma única query para todas as semanas
        const sessions = await prisma.workoutSession.findMany({
          where: {
            userId,
            status: "completed",
            date: {
              gte: weekBounds[weekBounds.length - 1].start,
              lt: weekBounds[0].end,
            },
          },
          select: { date: true },
        });

        for (const { start, end } of weekBounds) {
          const weekCount = sessions.filter(s => s.date >= start && s.date < end).length;
          if (weekCount < 3) return false;
        }
        return true;
      }
      case "workout_total_count": {
        const totalWorkouts = await prisma.workoutSession.count({
          where: { userId, status: "completed" },
        });
        return totalWorkouts >= (badge.criteriaValue ?? 100);
      }
      case "pr_count": {
        const prLogs = await prisma.auditLog.count({
          where: { userId, action: "xp_earn", source: "training", detail: { contains: "PR" } },
        });
        return prLogs >= (badge.criteriaValue ?? 10);
      }

      // === CARDIO ===
      case "first_cardio": {
        const cardioCount = await prisma.cardioSession.count({
          where: { userId, status: "completed" },
        });
        return cardioCount >= 1;
      }
      case "cardio_distance": {
        const bestDistance = await prisma.cardioSession.findFirst({
          where: { userId, status: "completed", distanceMeters: { gte: badge.criteriaValue ?? 0 } },
          select: { id: true },
        });
        return !!bestDistance;
      }
      case "strava_connected": {
        // Vale qualquer dispositivo conectado (Strava, Whoop, Polar). O critério
        // nasceu no Strava, mas a integração nativa dele foi retirada — manter só
        // o Strava aqui deixaria a badge impossível de conquistar.
        const [stravaIntegration, wearableIntegration] = await Promise.all([
          prisma.stravaIntegration.findFirst({ where: { userId } }),
          prisma.wearableIntegration.findFirst({ where: { userId, status: "active" } }),
        ]);
        return !!stravaIntegration || !!wearableIntegration;
      }
      case "cardio_streak_weeks": {
        const weeksNeeded = badge.criteriaValue ?? 4;
        const now = new Date();

        // Calcula os limites de cada semana necessária
        const weekBounds: Array<{ start: string; end: string }> = [];
        for (let w = 0; w < weeksNeeded; w++) {
          const weekStart = new Date(now);
          const dow = weekStart.getDay();
          const mOff = dow === 0 ? -6 : 1 - dow;
          weekStart.setDate(weekStart.getDate() + mOff - (w * 7));
          weekStart.setHours(0, 0, 0, 0);
          const weekEnd = new Date(weekStart);
          weekEnd.setDate(weekStart.getDate() + 7);
          weekBounds.push({
            start: weekStart.toISOString().split("T")[0],
            end: weekEnd.toISOString().split("T")[0],
          });
        }

        // Uma única query para todas as semanas
        const sessions = await prisma.cardioSession.findMany({
          where: {
            userId,
            status: "completed",
            date: {
              gte: weekBounds[weekBounds.length - 1].start,
              lt: weekBounds[0].end,
            },
          },
          select: { date: true },
        });

        for (const { start, end } of weekBounds) {
          const weekCount = sessions.filter(s => s.date >= start && s.date < end).length;
          if (weekCount < 2) return false;
        }
        return true;
      }
      case "cardio_total_km": {
        const distResult = await prisma.cardioSession.aggregate({
          where: { userId, status: "completed" },
          _sum: { distanceMeters: true },
        });
        const totalKm = (distResult._sum.distanceMeters ?? 0) / 1000;
        return totalKm >= (badge.criteriaValue ?? 0);
      }

      // === TERRITORY ===
      case "first_hex_capture": {
        const hexCount = await prisma.hexTerritory.count({
          where: { ownerId: userId },
        });
        return hexCount >= 1;
      }
      case "hex_owned_count": {
        const ownedHexes = await prisma.hexTerritory.count({
          where: { ownerId: userId },
        });
        return ownedHexes >= (badge.criteriaValue ?? 0);
      }
      case "hex_stolen_count": {
        const stolenCount = await prisma.auditLog.count({
          where: { userId, action: "hex_steal", source: "territory" },
        });
        return stolenCount >= (badge.criteriaValue ?? 0);
      }
      case "hex_recaptured": {
        const recapturedCount = await prisma.auditLog.count({
          where: { userId, action: "hex_recapture", source: "territory" },
        });
        return recapturedCount >= (badge.criteriaValue ?? 0);
      }
      case "hex_area_domination": {
        return context?.areaDominated === true;
      }

      case "first_study_session": {
        const count = await prisma.studySession.count({ where: { userId } });
        return count >= 1;
      }
      case "study_session_count": {
        const count = await prisma.studySession.count({ where: { userId } });
        return count >= (badge.criteriaValue ?? 0);
      }
      case "topic_mastered_count": {
        const count = await prisma.studyTopic.count({
          where: { status: "mastered", subject: { plan: { userId } } },
        });
        return count >= (badge.criteriaValue ?? 0);
      }
      case "review_done_count": {
        const count = await prisma.studyReview.count({ where: { userId, status: "done" } });
        return count >= (badge.criteriaValue ?? 0);
      }

      default:
        return false;
    }
  } catch (error) {
    console.error(`[Badge Engine] Error evaluating ${badge.id}:`, error);
    return false;
  }
}
