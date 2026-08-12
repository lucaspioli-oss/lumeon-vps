import { prisma } from "@/lib/db";
import { getServerDate, getServerYesterday } from "@/lib/server-date";
import { generateRecurringTasks } from "@/lib/recurring-tasks";

/**
 * Contagem do badge do ícone do app (o círculo vermelho do springboard iOS).
 *
 * O app Flutter escreve esse número via MethodChannel sempre que o payload do
 * dashboard muda. O servidor precisa chegar EXATAMENTE no mesmo resultado, senão
 * o círculo pisca quando o usuário abre o app. A regra canônica vive em
 * `app_badge_count.dart` no app — mudança de regra é sempre nas DUAS pontas no
 * mesmo ciclo de release, nunca de um lado só.
 *
 * Regra vigente (12 ago 2026, "chamados não atendidos" — substituiu o modo dot 0/1):
 *   +1 por item do dia COM horário já vencido e ainda pendente (hábito agendado no
 *      weekday com `time` ≤ agora e completions < dailyFrequency; tarefa do dia com
 *      `time` ≤ agora e `completed = false`);
 *   +1 se já passou das 14h e o usuário não deu sinal de vida no dia (nenhuma
 *      Completion e nenhuma tarefa do dia concluída);
 *   item SEM horário nunca conta; a contagem reinicia a cada dia lógico.
 */

/**
 * Resolve o dia LÓGICO do usuário para fins de badge, sem efeito colateral.
 *
 * NÃO usar `getActiveDate()` aqui. Aquela função devolve a date do Day `active`
 * mais recente sem checar se ele está velho, e o reset de Day abandonado só roda
 * quando o usuário abre `/api/dashboard`. Resultado: quem parou de usar o app fica
 * com um Day `active` pendurado indefinidamente (havia 60 desses no banco em
 * 2026-08-10, o mais antigo de 30/06) — justamente o público que este badge quer
 * alcançar. Usar `getActiveDate` acenderia o badge com as pendências de um dia de
 * junho, para sempre.
 *
 * Esta função replica a decisão de `dashboard/route.ts:59-92` em modo somente
 * leitura: o Day ativo de ontem só vale enquanto a janela de check-out que cruza
 * a meia-noite ainda está aberta. Fora disso, o dia lógico é a data de calendário.
 */
export async function resolveBadgeDate(userId: string): Promise<string> {
  const today = getServerDate();

  const activeDay = await prisma.day.findFirst({
    where: { userId, status: "active" },
    orderBy: { date: "desc" },
    select: { date: true },
  });

  if (!activeDay || activeDay.date >= today) return today;
  if (activeDay.date !== getServerYesterday()) return today; // Day abandonado

  const settings = await prisma.settings.findUnique({
    where: { userId },
    select: { checkOutTime: true },
  });
  const [coHour, coMinute] = (settings?.checkOutTime ?? "22:00").split(":").map(Number);

  // Só check-out configurado entre 00:00 e 05:59 estende o dia de ontem pela
  // madrugada — mesma heurística do dashboard.
  if (!(coHour < 6)) return today;

  const now = new Date();
  const stillInsideWindow =
    now.getHours() < coHour || (now.getHours() === coHour && now.getMinutes() < coMinute);

  return stillInsideWindow ? activeDay.date : today;
}

/**
 * Quantos "chamados não atendidos" o usuário tem no dia lógico dele.
 *
 * Um chamado é um compromisso COM horário que já passou sem resposta — o número
 * exato importa (3 chamados cobram mais que 1). Item sem horário não vira chamado:
 * ele não "vence", então não pode estar atrasado. O 14h é o chamado do próprio dia:
 * se metade do dia se foi sem NENHUM sinal de vida (nenhuma Completion, nenhuma
 * tarefa do dia concluída), o dia em si está sem resposta.
 *
 * Horários são comparados no relógio do servidor (TZ do sistema =
 * America/Sao_Paulo, a mesma referência de `getServerDate`).
 */
export async function computeUserBadge(userId: string): Promise<number> {
  const date = await resolveBadgeDate(userId);

  // As instâncias de tarefa recorrente do dia só são materializadas quando o
  // usuário abre o dashboard ou lista as tarefas. Sem esta chamada, quem não abriu
  // o app hoje contaria 0 tarefas e o badge não acenderia — o oposto do objetivo.
  // `generateRecurringTasks` é idempotente (checa instância existente por data).
  await generateRecurringTasks(userId, date).catch(() => {});

  // `new Date("2026-08-08")` é parseado como meia-noite UTC, que em BRT (-03) cai
  // às 21h do dia ANTERIOR — `getDay()` devolveria o weekday errado e o badge
  // acenderia no dia errado. Ancorar ao meio-dia local resolve; é a mesma âncora
  // usada em `recurring-tasks.ts:25`.
  const isoWeekday = new Date(`${date}T12:00:00`).getDay() || 7; // JS 0=Dom → ISO 7

  const now = new Date();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  // Na janela de check-out que cruza a meia-noite, o dia lógico ainda é ontem e o
  // relógio já virou: comparar "14:00" com 00:30 diria "ainda não venceu" — o
  // oposto do fato. Ali, TODO horário do dia lógico já ficou para trás.
  const inExtendedWindow = date < getServerDate();

  const overdue = (time: string | null): boolean => {
    if (!time) return false; // item sem horário NUNCA conta
    const match = /^(\d{1,2}):(\d{2})/.exec(time);
    if (!match) return false; // horário ilegível = trata como sem horário
    if (inExtendedWindow) return true;
    return Number(match[1]) * 60 + Number(match[2]) <= nowMinutes;
  };

  const [habits, completions, tasks] = await Promise.all([
    prisma.habit.findMany({
      where: { userId },
      select: { id: true, weekdays: true, dailyFrequency: true, time: true },
    }),
    // Todas as completions do dia, não só as dos hábitos com horário: a mesma
    // lista responde "sinal de vida" (existe QUALQUER completion hoje?).
    prisma.completion.findMany({
      where: { userId, date },
      select: { habitId: true, count: true },
    }),
    prisma.task.findMany({
      where: {
        userId,
        date,
        // Sem este NOT, os templates de tarefa recorrente entram na conta e o badge
        // acende num dia em que o usuário não tem nada de fato. Mesmo filtro de
        // `dashboard/route.ts:155`.
        NOT: { recurrence: { not: null }, parentTaskId: null },
      },
      select: { time: true, completed: true },
    }),
  ]);

  const scheduled = habits.filter((h) => {
    if (!h.weekdays) return true; // sem restrição = todo dia
    try {
      return (JSON.parse(h.weekdays) as number[]).includes(isoWeekday);
    } catch {
      return true; // weekdays corrompido = todo dia (mesma tolerância do notification-engine)
    }
  });

  const doneByHabit = new Map(completions.map((c) => [c.habitId, c.count ?? 1]));

  const habitsOverdue = scheduled.filter(
    (h) => overdue(h.time) && (doneByHabit.get(h.id) ?? 0) < (h.dailyFrequency ?? 1),
  ).length;

  const tasksOverdue = tasks.filter((t) => !t.completed && overdue(t.time)).length;

  let badge = habitsOverdue + tasksOverdue;

  // Chamado das 14h. Na janela estendida nunca dispara (o relógio ali marca
  // 00h-05h). Uma Completion com count 0 (toggle ligado e desligado) ainda é
  // sinal de vida: a linha só existe se o usuário mexeu no app hoje.
  const gaveSignOfLife = completions.length > 0 || tasks.some((t) => t.completed);
  if (now.getHours() >= 14 && !gaveSignOfLife) badge += 1;

  return badge;
}
