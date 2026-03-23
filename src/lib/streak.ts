import { format } from "date-fns";

interface CompletionLike {
  habitId: string;
  date: string;
  count: number;
  createdAt?: Date | string;
}

interface HabitLike {
  id: string;
  dailyFrequency: number;
}

export interface StreakResult {
  activeStreak: number;
  perfectStreak: number;
  bestStreak: number;
  shieldsUsed: number;
  newShieldedDates: string[];
}

/**
 * Calcula streaks baseado em completions reais (não depende de checkout).
 *
 * - activeStreak: dias consecutivos com pelo menos 1 hábito totalmente concluído
 * - perfectStreak: dias consecutivos com TODOS os hábitos totalmente concluídos
 * - bestStreak: maior activeStreak de todos os tempos
 * - Suporte a streak shields (escudos) para cobrir gaps
 */
export function calculateStreaks(
  allCompletions: CompletionLike[],
  habits: HabitLike[],
  today: string,
  existingShieldedDates: string[],
  availableShields: number,
  currentBestStreak: number,
): StreakResult {
  if (habits.length === 0) {
    return {
      activeStreak: 0,
      perfectStreak: 0,
      bestStreak: currentBestStreak,
      shieldsUsed: 0,
      newShieldedDates: existingShieldedDates,
    };
  }

  // Filter out retroactive completions — only count if created on the same calendar day (Brazil time)
  // This prevents users from gaming the streak by marking past dates
  const validCompletions = allCompletions.filter(c => {
    if (!c.createdAt) return true; // Legacy data without createdAt — allow
    const createdAtBrazil = new Date(new Date(c.createdAt).toLocaleString("en-US", { timeZone: "America/Sao_Paulo" }));
    const createdDate = format(createdAtBrazil, "yyyy-MM-dd");
    return createdDate === c.date;
  });

  // Agrupar completions por data
  const byDate = new Map<string, CompletionLike[]>();
  for (const c of validCompletions) {
    const existing = byDate.get(c.date) || [];
    existing.push(c);
    byDate.set(c.date, existing);
  }

  // Calcular quais datas são "ativas" (>= 1 hábito fully done)
  // e quais são "perfeitas" (TODOS os hábitos fully done)
  const activeDatesSet = new Set<string>();
  const perfectDatesSet = new Set<string>();

  for (const [date, completions] of byDate) {
    let fullyDoneCount = 0;

    for (const habit of habits) {
      const completion = completions.find(c => c.habitId === habit.id);
      if (completion && (completion.count ?? 1) >= (habit.dailyFrequency ?? 1)) {
        fullyDoneCount++;
      }
    }

    if (fullyDoneCount >= 1) {
      activeDatesSet.add(date);
    }
    if (fullyDoneCount === habits.length) {
      perfectDatesSet.add(date);
    }
  }

  // Calcular active streak (com suporte a shields)
  const shieldedSet = new Set(existingShieldedDates);
  let shieldsRemaining = availableShields;
  let shieldsUsed = 0;
  const newShieldedDates = [...existingShieldedDates];

  const activeStreak = countStreakWithShields(
    activeDatesSet,
    today,
    shieldedSet,
    shieldsRemaining,
    (date) => {
      // Callback quando um escudo é consumido
      shieldsUsed++;
      shieldsRemaining--;
      newShieldedDates.push(date);
      shieldedSet.add(date);
    },
  );

  // Calcular perfect streak (sem shields — é aspiracional)
  const perfectStreak = countStreak(perfectDatesSet, today);

  // Best streak = máximo entre atual e histórico
  const bestStreak = Math.max(currentBestStreak, activeStreak);

  return {
    activeStreak,
    perfectStreak,
    bestStreak,
    shieldsUsed,
    newShieldedDates,
  };
}

/**
 * Conta streak simples (sem shields): dias consecutivos para trás a partir de hoje/ontem.
 */
function countStreak(datesSet: Set<string>, today: string): number {
  let streak = 0;
  let current = new Date(today + "T12:00:00");

  // Se hoje não está no set, tentar ontem
  if (!datesSet.has(today)) {
    current.setDate(current.getDate() - 1);
    const yesterday = format(current, "yyyy-MM-dd");
    if (!datesSet.has(yesterday)) {
      return 0;
    }
  }

  // Contar para trás
  while (true) {
    const dateStr = format(current, "yyyy-MM-dd");
    if (datesSet.has(dateStr)) {
      streak++;
      current.setDate(current.getDate() - 1);
    } else {
      break;
    }
  }

  return streak;
}

/**
 * Conta streak com suporte a shields: em gaps RECENTES, consome escudos se disponíveis.
 *
 * Regras:
 * - Shields só cobrem gaps dos últimos MAX_SHIELD_DAYS dias (a partir de hoje)
 * - Gaps históricos além desse limite simplesmente encerram o streak
 * - Múltiplos dias consecutivos perdidos podem cada um consumir um shield
 * - Shields já usados (em shieldedSet) continuam contando para o streak sem custo
 */
const MAX_SHIELD_DAYS = 3; // só protege gaps dentro de 3 dias a partir de hoje

function countStreakWithShields(
  activeDatesSet: Set<string>,
  today: string,
  shieldedSet: Set<string>,
  availableShields: number,
  onShieldConsumed: (date: string) => void,
): number {
  let streak = 0;
  let shields = availableShields;
  let current = new Date(today + "T12:00:00");
  const todayMs = new Date(today + "T12:00:00").getTime();

  const daysDiffFromToday = (dateStr: string) =>
    Math.round((todayMs - new Date(dateStr + "T12:00:00").getTime()) / 86400000);

  // Se hoje não está ativo nem protegido, tentar ontem
  const todayStr = format(current, "yyyy-MM-dd");
  if (!activeDatesSet.has(todayStr) && !shieldedSet.has(todayStr)) {
    current.setDate(current.getDate() - 1);
    const yesterday = format(current, "yyyy-MM-dd");
    if (!activeDatesSet.has(yesterday) && !shieldedSet.has(yesterday)) {
      // Ontem também vazio — usar escudo para ontem (sempre recente: 1 dia atrás)
      if (shields > 0) {
        onShieldConsumed(yesterday);
        shields--;
      } else {
        return 0;
      }
    }
  }

  // Contar para trás — shields só podem cobrir gaps recentes (≤ MAX_SHIELD_DAYS)
  while (true) {
    const dateStr = format(current, "yyyy-MM-dd");

    if (activeDatesSet.has(dateStr) || shieldedSet.has(dateStr)) {
      streak++;
      current.setDate(current.getDate() - 1);
    } else if (shields > 0 && daysDiffFromToday(dateStr) <= MAX_SHIELD_DAYS) {
      // Gap recente — consumir escudo
      onShieldConsumed(dateStr);
      shields--;
      streak++;
      current.setDate(current.getDate() - 1);
    } else {
      break;
    }
  }

  return streak;
}
