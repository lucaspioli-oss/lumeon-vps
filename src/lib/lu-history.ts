import { prisma } from "@/lib/db";

const MAX_HISTORY_DAYS = 30;
const MAX_MESSAGES_PER_USER = 500;

export type LuChannel = "voice" | "whatsapp" | "messages";

export async function saveMessages(params: {
  userId: string;
  channel: LuChannel;
  userMessage: string;
  assistantMessage: string;
  actions?: Record<string, unknown>[] | null;
}): Promise<void> {
  const { userId, channel, userMessage, assistantMessage, actions } = params;

  await prisma.luMessage.createMany({
    data: [
      { userId, role: "user", channel, content: userMessage },
      {
        userId,
        role: "assistant",
        channel,
        content: assistantMessage,
        actions: actions && actions.length > 0 ? (actions as unknown as import("@prisma/client").Prisma.InputJsonValue) : undefined,
      },
    ],
  });
}

export async function getRecentHistory(
  userId: string,
  maxMessages: number = 40,
  channel?: LuChannel,
): Promise<{ role: "user" | "assistant"; content: string }[]> {
  // O canal `messages` (Hub de Mensagens do app) é uma conversa ISOLADA — não herda
  // histórico de voz/WhatsApp. Quando `channel` é passado, filtra por ele; quando
  // ausente (voz/WhatsApp legados), mantém o comportamento atual (todos os canais).
  const messages = await prisma.luMessage.findMany({
    where: channel ? { userId, channel } : { userId },
    orderBy: { createdAt: "desc" },
    take: maxMessages,
    select: { role: true, content: true, actions: true, createdAt: true },
  });

  // Reverse to chronological order
  messages.reverse();

  // Enrich assistant messages with action context
  const enriched = messages.map((msg) => {
    let content = msg.content;
    if (msg.role === "assistant" && msg.actions && Array.isArray(msg.actions)) {
      const actions = msg.actions as Record<string, unknown>[];
      const summary = actions
        .filter((a) => a.type !== "chat" && a.type !== "unknown")
        .map((a) => formatActionSummary(a))
        .filter(Boolean);
      if (summary.length > 0) {
        content += `\n[Ações executadas: ${summary.join("; ")}]`;
      }
    }
    return { role: msg.role, content };
  });

  // Budget: keep last N messages that fit in ~6000 chars
  const MAX_CHARS = 6000;
  let totalChars = 0;
  const result: { role: "user" | "assistant"; content: string }[] = [];

  for (let i = enriched.length - 1; i >= 0; i--) {
    const msg = enriched[i];
    if (totalChars + msg.content.length > MAX_CHARS && result.length > 0) break;
    totalChars += msg.content.length;
    result.unshift({
      role: msg.role as "user" | "assistant",
      content: msg.content,
    });
  }

  return result;
}

/**
 * Apaga TODO o histórico server-side de um canal para um usuário. Usado pela flag
 * `reset:true` do Hub de Mensagens ("nova conversa") — limpa antes de processar o
 * novo turno. Escopo SEMPRE por canal: nunca afeta voz/WhatsApp.
 */
export async function clearChannelHistory(userId: string, channel: LuChannel): Promise<{ deleted: number }> {
  const { count } = await prisma.luMessage.deleteMany({ where: { userId, channel } });
  return { deleted: count };
}

/**
 * Conta mensagens do usuário (role=user) em um canal desde `since`. Backing durável
 * do teto diário do chat — sobrevive ao blue/green (ao contrário do rate-limiter
 * in-memory). Considera apenas as mensagens do usuário (1 por turno).
 */
export async function countUserMessagesSince(
  userId: string,
  channel: LuChannel,
  since: Date,
): Promise<number> {
  return prisma.luMessage.count({
    where: { userId, channel, role: "user", createdAt: { gte: since } },
  });
}

function formatActionSummary(action: Record<string, unknown>): string {
  switch (action.type) {
    case "reminder":
      return `criou lembrete "${action.title}"${action.dueDate ? ` para ${action.dueDate}` : ""}${action.amount ? ` R$${action.amount}` : ""}`;
    case "task":
      return `criou tarefa "${action.title}"${action.date ? ` para ${action.date}` : ""}`;
    case "event":
      return `criou evento "${action.title}"${action.startDate ? ` em ${action.startDate}` : ""}${action.startTime ? ` às ${action.startTime}` : ""}${action.recurrence === "weekly" ? " (semanal)" : action.recurrence === "daily" ? " (diário)" : action.recurrence === "monthly" ? " (mensal)" : ""}`;
    case "habit":
      return `criou hábito "${action.name}"`;
    case "toggle_habit":
      return `marcou hábito "${action.habitName}"${action.date ? ` para ${action.date}` : " (hoje)"}`;
    case "complete_task":
      return `completou tarefa "${action.taskTitle}"`;
    case "expense":
      return `registrou despesa R$${action.amount}${action.note ? ` (${action.note})` : ""}`;
    case "income":
      return `registrou receita R$${action.amount}${action.note ? ` (${action.note})` : ""}`;
    case "water":
      return `registrou ${action.milliliters}ml de água`;
    case "meal":
      return `registrou refeição ${action.mealType}`;
    case "check_in":
      return "fez check-in";
    case "check_out":
      return "fez check-out";
    case "edit_reminder":
      return `editou lembrete "${action.reminderTitle}"`;
    case "delete_reminder":
      return `excluiu lembrete "${action.reminderTitle}"`;
    case "resolve_reminder":
      return `resolveu lembrete "${action.reminderTitle}"`;
    case "edit_task":
      return `editou tarefa "${action.taskTitle}"`;
    case "delete_task":
      return `excluiu tarefa "${action.taskTitle}"`;
    case "undo_task":
      return `desmarcou tarefa "${action.taskTitle}"`;
    case "edit_event":
      return `editou evento "${action.eventTitle}"`;
    case "delete_event":
      return `excluiu evento "${action.eventTitle}"`;
    case "edit_habit":
      return `editou hábito "${action.habitName}"`;
    case "delete_habit":
      return `excluiu hábito "${action.habitName}"`;
    case "undo_habit":
      return `desmarcou hábito "${action.habitName}"${action.date ? ` de ${action.date}` : " (hoje)"}`;
    case "delete_transaction":
      return `excluiu transação${action.transactionNote ? ` "${action.transactionNote}"` : ""}`;
    case "edit_transaction":
      return `editou transação${action.transactionNote ? ` "${action.transactionNote}"` : ""}`;
    case "delete_meal":
      return `excluiu refeição ${action.mealType}`;
    case "undo_water":
      return `removeu ${action.milliliters}ml de água`;
    case "undo_checkin":
      return "desfez check-in";
    case "undo_checkout":
      return "desfez check-out";
    case "select_character":
      return `trocou personagem para "${action.characterName}"`;
    case "select_room":
      return `trocou quarto para "${action.roomName}"`;
    case "navigate":
      return `navegou para ${action.page}`;
    default:
      return "";
  }
}

export async function cleanupOldMessages(): Promise<{ deleted: number }> {
  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - MAX_HISTORY_DAYS);

  const { count: deletedByAge } = await prisma.luMessage.deleteMany({
    where: { createdAt: { lt: cutoffDate } },
  });

  // Safety net: enforce per-user cap
  const usersOverLimit = await prisma.$queryRaw<{ userId: string; cnt: number }[]>`
    SELECT "userId", COUNT(*)::int as cnt
    FROM "LuMessage"
    GROUP BY "userId"
    HAVING COUNT(*) > ${MAX_MESSAGES_PER_USER}
  `;

  let deletedByCap = 0;
  for (const { userId, cnt } of usersOverLimit) {
    const excess = cnt - MAX_MESSAGES_PER_USER;
    const oldest = await prisma.luMessage.findMany({
      where: { userId },
      orderBy: { createdAt: "asc" },
      take: excess,
      select: { id: true },
    });
    if (oldest.length > 0) {
      const { count } = await prisma.luMessage.deleteMany({
        where: { id: { in: oldest.map((m) => m.id) } },
      });
      deletedByCap += count;
    }
  }

  const total = deletedByAge + deletedByCap;
  if (total > 0) {
    console.log(`[lu-history] Cleanup: ${deletedByAge} by age, ${deletedByCap} by cap`);
  }
  return { deleted: total };
}

export async function getUserHistoricalData(
  userId: string,
  dateStr: string,
): Promise<string> {
  const [completions, habits, meals, tasks, waterIntake, events] = await Promise.all([
    prisma.completion.findMany({
      where: { userId, date: dateStr },
      select: { habitId: true, count: true },
    }),
    prisma.habit.findMany({
      where: { userId },
      select: { id: true, name: true, icon: true, dailyFrequency: true },
    }),
    prisma.meal.findMany({
      where: { userId, date: dateStr },
      select: { type: true, quality: true, note: true, caloriesKcal: true },
    }),
    prisma.task.findMany({
      where: { userId, date: dateStr },
      select: { title: true, completed: true, priority: true },
    }),
    prisma.waterIntake.findUnique({
      where: { userId_date: { userId, date: dateStr } },
    }),
    prisma.event.findMany({
      where: { userId, startDate: dateStr },
      select: { title: true, startTime: true, endTime: true },
      take: 10,
    }),
  ]);

  const habitsProgress = habits.map((h) => {
    const comp = completions.find((c) => c.habitId === h.id);
    const done = comp?.count ?? 0;
    const total = h.dailyFrequency;
    const status = done >= total
      ? "✅ completo"
      : done === 0
        ? "⬜ pendente"
        : `${done} de ${total} feito`;
    return `   ${h.icon} ${h.name}: ${status}`;
  });
  const habitsCompleted = habits.filter((h) => {
    const comp = completions.find((c) => c.habitId === h.id);
    return (comp?.count ?? 0) >= h.dailyFrequency;
  }).length;

  const mealLabels: Record<string, string> = { breakfast: "café", lunch: "almoço", dinner: "jantar", snack: "lanche" };
  const mealLines = meals.length > 0
    ? meals.map((m) => `   ${mealLabels[m.type] || m.type}: ${m.quality}${m.caloriesKcal ? ` (~${m.caloriesKcal} kcal)` : ""}${m.note ? ` - ${m.note}` : ""}`)
    : ["   Nenhuma refeição registrada"];

  const tasksDone = tasks.filter((t) => t.completed).length;
  const taskLines = tasks.length > 0
    ? tasks.map((t) => `   ${t.completed ? "✅" : "⬜"} ${t.title} (${t.priority})`)
    : ["   Nenhuma tarefa"];

  const waterMl = waterIntake?.milliliters ?? 0;

  const eventLines = events.length > 0
    ? events.map((e) => `   ${e.title} (${e.startTime}-${e.endTime})`)
    : ["   Nenhum evento"];

  return [
    `📅 DIA ${dateStr}:`,
    `🎯 Hábitos: ${habitsCompleted}/${habits.length}`,
    ...habitsProgress,
    `✅ Tarefas: ${tasksDone}/${tasks.length}`,
    ...taskLines,
    `🍽️ Refeições:`,
    ...mealLines,
    `💧 Água: ${waterMl}ml`,
    `📆 Eventos:`,
    ...eventLines,
  ].join("\n");
}
