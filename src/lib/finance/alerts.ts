import { prisma } from "@/lib/db";
import { listBudgetsWithProgress, ensureBudgetAlert } from "@/lib/finance/budgets";
import { getServerDate } from "@/lib/server-date";
import { sendUserChannels } from "@/lib/user-channels";
import { isInQuietHours } from "@/lib/notification-engine";
import { AsyncMutex } from "@/lib/rate-limiter";

// Mutex global por user — previne execuções concorrentes (cron + manual + boot)
// que poderiam duplicar alertas em createIfFresh (find+create não atômico).
const userAlertMutexes = new Map<string, AsyncMutex>();
function mutexFor(userId: string): AsyncMutex {
  let m = userAlertMutexes.get(userId);
  if (!m) {
    m = new AsyncMutex();
    userAlertMutexes.set(userId, m);
  }
  return m;
}

// Mutex global da agregação multi-user — evita 2 ciclos sobrepostos.
const allUsersMutex = new AsyncMutex();

const fmtBRL = (v: number) =>
  new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: 2,
  }).format(v);

interface CreatedAlert {
  type: string;
  severity: "info" | "warning" | "critical";
  title: string;
  message: string;
  metadata?: Record<string, unknown>;
}

/**
 * Cria um FinancialAlert apenas se não houver alerta NÃO-acked do mesmo tipo
 * com mesmo metadata.budgetId (ou metadata.id) nas últimas 24h. Anti-spam.
 */
async function createIfFresh(
  userId: string,
  alert: CreatedAlert,
): Promise<string | null> {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const dedupeId =
    (alert.metadata?.budgetId as string | undefined) ||
    (alert.metadata?.id as string | undefined) ||
    null;

  const existing = await prisma.financialAlert.findFirst({
    where: {
      userId,
      type: alert.type,
      createdAt: { gte: since },
      acknowledged: false,
      ...(dedupeId
        ? {
            OR: [
              { metadata: { path: ["budgetId"], equals: dedupeId } },
              { metadata: { path: ["id"], equals: dedupeId } },
            ],
          }
        : {}),
    },
    select: { id: true },
  });
  if (existing) return null;

  const created = await prisma.financialAlert.create({
    data: {
      userId,
      type: alert.type,
      severity: alert.severity,
      title: alert.title,
      message: alert.message,
      metadata: (alert.metadata as object) ?? undefined,
    },
    select: { id: true },
  });
  return created.id;
}

/**
 * Avalia orçamentos do mês e cria alertas em 80% e 100%.
 * Garante uma única instância por (budget, threshold, mês) via BudgetAlert.
 */
export async function evaluateBudgetAlerts(userId: string): Promise<number> {
  const monthYear = getServerDate().substring(0, 7);
  const budgets = await listBudgetsWithProgress(userId, monthYear);
  let created = 0;

  for (const b of budgets) {
    const label = b.name || b.category?.name || "Orçamento total";

    if (b.percentage >= 100 && (b as { notify100?: boolean }).notify100 !== false) {
      const alertRow = await ensureBudgetAlert(b.id, 100, monthYear, "in_app");
      if (alertRow) {
        const id = await createIfFresh(userId, {
          type: "budget_overrun",
          severity: "critical",
          title: `Orçamento estourado: ${label}`,
          message: `Você gastou ${fmtBRL(b.spent)} de ${fmtBRL(b.amount)} (${Math.round(b.percentage)}%) em ${label} este mês.`,
          metadata: { budgetId: b.id, threshold: 100, monthYear, spent: b.spent, amount: b.amount },
        });
        if (id) created++;
      }
    } else if (b.percentage >= 80 && (b as { notify80?: boolean }).notify80 !== false) {
      const alertRow = await ensureBudgetAlert(b.id, 80, monthYear, "in_app");
      if (alertRow) {
        const id = await createIfFresh(userId, {
          type: "budget_overrun",
          severity: "warning",
          title: `Orçamento próximo do limite: ${label}`,
          message: `Você já gastou ${Math.round(b.percentage)}% (${fmtBRL(b.spent)}) do orçamento de ${label}. Restam ${fmtBRL(b.remaining)}.`,
          metadata: { budgetId: b.id, threshold: 80, monthYear, spent: b.spent, amount: b.amount },
        });
        if (id) created++;
      }
    }
  }

  return created;
}

/**
 * Detecta gasto incomum: categoria do mês corrente > 2σ acima da média
 * dos 3 meses anteriores, com cooldown de 7 dias por categoria.
 */
export async function evaluateUnusualSpend(userId: string): Promise<number> {
  const today = getServerDate();
  const [y, m] = today.substring(0, 7).split("-").map(Number);
  const monthStart = `${y}-${String(m).padStart(2, "0")}-01`;
  const lastDay = new Date(y, m, 0).getDate();
  const monthEnd = `${y}-${String(m).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;

  // Baseline: 3 meses anteriores ao corrente.
  // Ex: corrente=2026-01 → baseline 2025-10..2025-12.
  // Date(y, m-1, 1) é o 1º dia do mês anterior; new Date(y, m-1, 0) é o último dia.
  const baselineStartDate = new Date(y, m - 4, 1);
  const baselineEndDate = new Date(y, m - 1, 0); // último dia do mês anterior
  const baselineStart = `${baselineStartDate.getFullYear()}-${String(baselineStartDate.getMonth() + 1).padStart(2, "0")}-01`;
  const baselineEnd = `${baselineEndDate.getFullYear()}-${String(baselineEndDate.getMonth() + 1).padStart(2, "0")}-${String(baselineEndDate.getDate()).padStart(2, "0")}`;

  // Agregação por categoria — atual e baseline
  const [currentCats, baselineCats] = await Promise.all([
    prisma.transaction.groupBy({
      by: ["categoryId"],
      where: {
        userId,
        type: "expense",
        date: { gte: monthStart, lte: monthEnd },
        NOT: { sourceRef: "balance-adjustment" },
      },
      _sum: { amount: true },
    }),
    prisma.transaction.groupBy({
      by: ["categoryId"],
      where: {
        userId,
        type: "expense",
        date: { gte: baselineStart, lte: baselineEnd },
        NOT: { sourceRef: "balance-adjustment" },
      },
      _sum: { amount: true },
    }),
  ]);

  // Mapeia baseline médio mensal e variação rough (3 meses → /3)
  const baselineMap = new Map<string, number>();
  for (const row of baselineCats) {
    baselineMap.set(row.categoryId, (row._sum.amount ?? 0) / 3);
  }

  let created = 0;
  for (const row of currentCats) {
    const current = row._sum.amount ?? 0;
    const baseline = baselineMap.get(row.categoryId) ?? 0;
    if (baseline < 50) continue; // ignora categorias com histórico irrelevante
    if (current < baseline * 1.8) continue; // só alerta com 80%+ de aumento

    const cat = await prisma.category.findUnique({
      where: { id: row.categoryId },
      select: { name: true, emoji: true },
    });
    if (!cat) continue;

    const id = await createIfFresh(userId, {
      type: "unusual_spend",
      severity: "warning",
      title: `Gasto incomum em ${cat.name}`,
      message: `Você gastou ${fmtBRL(current)} em ${cat.emoji} ${cat.name} este mês — ${Math.round((current / baseline) * 100 - 100)}% acima da média dos últimos 3 meses (${fmtBRL(baseline)}).`,
      metadata: { id: row.categoryId, current, baseline, categoryName: cat.name },
    });
    if (id) created++;
  }

  return created;
}

/**
 * Despacha alertas críticos/warning recém-criados via push (preferido) e
 * WhatsApp (fallback). Respeita pausa de notificação, quiet hours, settings
 * de cada tipo e rate limit (max 3/dia). sendUserChannels decide canal.
 */
async function dispatchPendingWhatsAppAlerts(userId: string): Promise<void> {
  const settings = await prisma.settings.findUnique({
    where: { userId },
    select: {
      notifPausedReason: true,
      notifBudgetAlert: true,
      notifUnusualSpend: true,
      notifQuietStart: true,
      notifQuietEnd: true,
    },
  });
  if (!settings) return;
  if (settings.notifPausedReason) return;
  // Respeita janela de silêncio (quiet hours) do usuário — alertas críticos
  // ficam pendentes e voltam a ser despachados quando o usuário sair do quiet.
  if (isInQuietHours(settings.notifQuietStart, settings.notifQuietEnd)) return;

  const since = new Date(Date.now() - 25 * 60 * 60 * 1000);
  // Pega alertas das últimas 25h ainda não enviados (metadata.whatsappSent != true)
  const candidates = await prisma.financialAlert.findMany({
    where: {
      userId,
      createdAt: { gte: since },
      acknowledged: false,
      severity: { in: ["warning", "critical"] },
    },
    orderBy: { createdAt: "desc" },
    take: 5,
  });

  // Rate limit: máximo 3 mensagens financeiras/dia
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const sentToday = await prisma.notificationLog.count({
    where: {
      userId,
      category: "finance_alert",
      sentAt: { gte: todayStart },
    },
  });
  if (sentToday >= 3) return;

  for (const alert of candidates) {
    // Filtro por tipo e setting
    if (alert.type === "budget_overrun" && !settings.notifBudgetAlert) continue;
    if (alert.type === "unusual_spend" && !settings.notifUnusualSpend) continue;

    // Idempotência via metadata. `notificationSent` é o novo flag canal-agnóstico;
    // `whatsappSent` legado fica como fallback pra alertas criados antes da migração.
    const meta = (alert.metadata ?? {}) as Record<string, unknown>;
    if (meta.notificationSent === true || meta.whatsappSent === true) continue;

    const dedupeKey = `${userId}:finance_alert:${alert.id}`;
    const exists = await prisma.notificationLog.findUnique({
      where: { dedupeKey },
      select: { id: true },
    });
    if (exists) continue;

    const log = await prisma.notificationLog.create({
      data: {
        userId,
        category: "finance_alert",
        title: alert.title,
        body: alert.message,
        dedupeKey,
        status: "pending",
      },
    });

    try {
      const emoji =
        alert.severity === "critical"
          ? "🔴"
          : alert.severity === "warning"
          ? "🟡"
          : "🔵";
      // Push: body curto. WhatsApp: body formatado com emoji + footer (cabe texto longo).
      const whatsappBody = `${emoji} *${alert.title}*\n\n${alert.message}\n\n_Você pode silenciar esses avisos em Configurações → Notificações._`;
      const dispatch = await sendUserChannels({
        userId,
        title: alert.title,
        body: alert.message,
        whatsappBody,
        data: { actionUrl: "/finance", category: "finance_alert", alertId: alert.id },
        mode: "prefer-push",
      });

      const delivered = dispatch.pushSent || dispatch.whatsappSent;
      if (delivered) {
        await prisma.notificationLog.update({
          where: { id: log.id },
          data: { status: "sent", sentAt: new Date() },
        });
        await prisma.financialAlert.update({
          where: { id: alert.id },
          data: {
            metadata: {
              ...meta,
              notificationSent: true,
              notificationSentAt: new Date().toISOString(),
              pushSent: dispatch.pushSent,
              whatsappSent: dispatch.whatsappSent,
            },
          },
        });
      } else {
        await prisma.notificationLog.update({
          where: { id: log.id },
          data: {
            status: "failed",
            errorMessage: dispatch.skipReason ?? "no_channel_delivered",
          },
        });
      }
    } catch (err) {
      await prisma.notificationLog
        .update({
          where: { id: log.id },
          data: {
            status: "failed",
            errorMessage:
              err instanceof Error ? err.message.slice(0, 500) : "unknown",
          },
        })
        .catch(() => {});
    }
  }
}

/**
 * Avalia todos os tipos de alerta para um usuário.
 * Retorna contagem de alertas novos criados.
 */
export async function evaluateAlertsForUser(userId: string): Promise<number> {
  // Serializa por user — sem isso, duas execuções concorrentes (cron + boot)
  // podiam criar alertas duplicados em createIfFresh. runExclusive retorna null
  // quando já há execução em curso para o mesmo user → tratamos como 0.
  const result = await mutexFor(userId).runExclusive(async () => {
    let total = 0;
    try {
      total += await evaluateBudgetAlerts(userId);
    } catch (err) {
      console.error("[evaluateBudgetAlerts]", userId, err);
    }
    try {
      total += await evaluateUnusualSpend(userId);
    } catch (err) {
      console.error("[evaluateUnusualSpend]", userId, err);
    }
    if (total > 0) {
      try {
        await dispatchPendingWhatsAppAlerts(userId);
      } catch (err) {
        console.error("[dispatchPendingWhatsAppAlerts]", userId, err);
      }
    }
    return total;
  });
  return result ?? 0;
}

/**
 * Roda avaliação para todos os usuários ativos (com transactions recentes).
 * Protegido por mutex global — execuções sobrepostas viram no-op.
 */
export async function evaluateAlertsForAllUsers(): Promise<{
  users: number;
  alerts: number;
}> {
  const result = await allUsersMutex.runExclusive(() => _evaluateAlertsForAllUsers());
  // Mutex já em uso → ciclo concorrente, devolvemos contagem zero (no-op).
  return result ?? { users: 0, alerts: 0 };
}

async function _evaluateAlertsForAllUsers(): Promise<{
  users: number;
  alerts: number;
}> {
  const since = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000); // 60 dias
  const activeUsers = await prisma.user.findMany({
    where: {
      transactions: { some: { createdAt: { gte: since } } },
    },
    select: { id: true },
    take: 1000,
  });

  let alerts = 0;
  for (const u of activeUsers) {
    alerts += await evaluateAlertsForUser(u.id);
  }
  return { users: activeUsers.length, alerts };
}
