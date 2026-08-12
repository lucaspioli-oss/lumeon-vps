import { prisma } from "@/lib/db";
import {
  sendTextMessage,
  getWarmupAgeHours,
  isProactiveOutboundAllowed,
} from "@/lib/whatsapp";
import { isServiceBroadcastRunning } from "@/lib/wa-service-broadcast";
import { sendUserChannels } from "@/lib/user-channels";
import { cleanupOldMessages } from "@/lib/lu-history";
import { AsyncMutex } from "@/lib/rate-limiter";
import { incrementCounter } from "@/lib/metrics";
import { getActiveDate } from "@/lib/server-date";
import { expandEventsInRange } from "@/lib/events";
import { getAuthedClient } from "@/lib/google-calendar";
import { google } from "googleapis";
import type { CalendarEvent } from "@/types";

// Mutexes to prevent overlapping cron executions
const scheduleMutex = new AsyncMutex();
const processMutex = new AsyncMutex();

// ─── Tipos ──────────────────────────────────────────────

type NotifCategory =
  | "check_in_reminder"
  | "check_out_reminder"
  | "habit_reminder"
  | "reminder_due"
  | "daily_summary"
  | "event_reminder"
  | "medicine_reminder"
  | "medicine_followup"
  | "habit_incomplete"
  | "agenda_morning";

const CATEGORY_SETTING_MAP: Record<NotifCategory, string> = {
  check_in_reminder: "notifCheckIn",
  check_out_reminder: "notifCheckOut",
  habit_reminder: "notifHabitReminder",
  reminder_due: "notifReminderDue",
  daily_summary: "notifDailySummary",
  event_reminder: "notifEventReminder",
  medicine_reminder: "notifMedicineReminder",
  medicine_followup: "notifMedicineFollowup",
  habit_incomplete: "notifHabitIncomplete",
  agenda_morning: "notifAgendaMorning",
};

const CATEGORY_ACTION_URL: Record<NotifCategory, string> = {
  check_in_reminder: "/dash",
  check_out_reminder: "/dash",
  habit_reminder: "/dash",
  reminder_due: "/dash",
  daily_summary: "/dash",
  event_reminder: "/agenda",
  medicine_reminder: "/dash",
  medicine_followup: "/dash",
  habit_incomplete: "/dash",
  agenda_morning: "/agenda",
};

// ─── Helpers ────────────────────────────────────────────

function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function yesterdayStr(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function daysAgoStr(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function nowMinutes(): number {
  // Retorna minutos em BRT (UTC-3)
  const d = new Date();
  const utcH = d.getUTCHours();
  const utcM = d.getUTCMinutes();
  const brtMins = (utcH * 60 + utcM) - 180; // UTC - 3h
  return brtMins < 0 ? brtMins + 1440 : brtMins;
}

function parseTime(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}

// Cria Date pra hoje no horário BRT (UTC-3) — converte minutos BRT pra UTC
function scheduleBRT(mins: number): Date {
  const d = new Date();
  const brtHour = Math.floor(mins / 60);
  const brtMin = mins % 60;
  // BRT = UTC-3, então UTC = BRT + 3
  d.setUTCHours(brtHour + 3, brtMin, 0, 0);
  return d;
}

export function isInQuietHours(
  quietStart: string | null,
  quietEnd: string | null
): boolean {
  if (!quietStart || !quietEnd) return false;
  const now = nowMinutes();
  const start = parseTime(quietStart);
  const end = parseTime(quietEnd);
  if (start <= end) return now >= start && now < end;
  return now >= start || now < end; // overnight (ex: 22:00 - 07:00)
}

function dedupeKey(
  userId: string,
  category: string,
  qualifier?: string
): string {
  return `${userId}:${category}:${todayStr()}:${qualifier || "default"}`;
}

// ─── Scheduling ─────────────────────────────────────────

export async function scheduleNotificationsForAllUsers() {
  // Prevent overlapping runs — skip if previous run is still going
  return scheduleMutex.runExclusive(() => _scheduleNotificationsForAllUsers());
}

async function _scheduleNotificationsForAllUsers() {
  const today = todayStr();
  const users = await prisma.settings.findMany({
    where: {
      notifPausedReason: null, // skip users with paused notifications
      user: { planStatus: { in: ["active", "trialing"] } },
      // Push e WhatsApp são canais independentes: elegível quem tem WhatsApp
      // verificado (com opt-in) OU um DeviceToken registrado (push). O processor
      // resolve o canal por usuário no momento do envio (sendUserChannels).
      OR: [
        { whatsappOptIn: true, whatsappVerified: true },
        { pushEnabled: true, user: { deviceTokens: { some: {} } } },
      ],
    },
    include: { user: true },
  });

  // Batch: pre-fetch all habits for all users in a single query
  const userIds = users.map((u) => u.userId);
  const [allHabits, allReminders, allEventsRaw, allStats] = await Promise.all([
    prisma.habit.findMany({
      where: { userId: { in: userIds }, time: { not: null } },
    }),
    prisma.reminder.findMany({
      where: { userId: { in: userIds }, resolved: false, deletedAt: null, dueDate: today },
    }),
    // Fetch today's events + any recurring events that may fall on today
    prisma.event.findMany({
      where: {
        userId: { in: userIds },
        OR: [
          { startDate: today },
          { recurrence: { not: null } },
        ],
      },
    }),
    prisma.userStats.findMany({
      where: { userId: { in: userIds } },
      select: { userId: true, globalStreak: true },
    }),
  ]);
  // Expand recurring events to get concrete occurrences for today
  const allEvents = expandEventsInRange(allEventsRaw as CalendarEvent[], today, today);

  // Fetch Google Calendar events for users with integration
  try {
    const gcalIntegrations = await prisma.googleCalendarIntegration.findMany({
      where: { userId: { in: userIds } },
      select: { userId: true },
    });
    const gcalUserIds = gcalIntegrations.map((g) => g.userId);
    if (gcalUserIds.length > 0) {
      const timeMin = new Date(today + "T00:00:00").toISOString();
      const timeMax = new Date(today + "T23:59:59").toISOString();
      const gcalResults = await Promise.allSettled(
        gcalUserIds.map(async (uid) => {
          const client = await getAuthedClient(uid);
          if (!client) return [];
          const calendar = google.calendar({ version: "v3", auth: client.oauth2Client });
          const response = await calendar.events.list({
            calendarId: client.calendarId,
            timeMin,
            timeMax,
            singleEvents: true,
            orderBy: "startTime",
            maxResults: 50,
          });
          return (response.data.items || [])
            .filter((e) => e.start && e.summary && e.start.dateTime) // skip all-day events
            .map((e) => {
              const startObj = new Date(e.start!.dateTime!);
              return {
                id: `gcal_${e.id}`,
                title: e.summary!,
                description: e.description || null,
                startDate: today,
                startTime: startObj.toTimeString().slice(0, 5),
                endDate: today,
                endTime: e.end?.dateTime ? new Date(e.end.dateTime).toTimeString().slice(0, 5) : startObj.toTimeString().slice(0, 5),
                color: "#4285F4",
                category: "google" as const,
                recurrence: null,
                recurrenceEnd: null,
                weekdays: null,
                exceptions: null,
                userId: uid,
                allDay: false,
              };
            });
        })
      );
      // Collect local googleEventIds to deduplicate
      const localGoogleIds = new Set(
        allEventsRaw
          .map((e) => (e as Record<string, unknown>).googleEventId as string | null)
          .filter(Boolean)
      );
      for (const result of gcalResults) {
        if (result.status !== "fulfilled") continue;
        for (const gEvent of result.value) {
          const rawGoogleId = gEvent.id.replace("gcal_", "");
          if (localGoogleIds.has(rawGoogleId)) continue; // already exists locally
          allEvents.push({
            ...gEvent,
            isRecurring: false,
            originalEventId: gEvent.id,
            occurrenceDate: today,
          } as unknown as (typeof allEvents)[number]);
        }
      }
    }
  } catch (err) {
    console.error("[notif] Google Calendar fetch error (non-blocking):", err);
  }

  // Index by userId for O(1) lookup
  const habitsByUser = new Map<string, typeof allHabits>();
  for (const h of allHabits) {
    const arr = habitsByUser.get(h.userId) || [];
    arr.push(h);
    habitsByUser.set(h.userId, arr);
  }
  const remindersByUser = new Map<string, typeof allReminders>();
  for (const r of allReminders) {
    const arr = remindersByUser.get(r.userId) || [];
    arr.push(r);
    remindersByUser.set(r.userId, arr);
  }
  const eventsByUser = new Map<string, typeof allEvents>();
  for (const e of allEvents) {
    const uid = (e as unknown as { userId: string }).userId;
    const arr = eventsByUser.get(uid) || [];
    arr.push(e);
    eventsByUser.set(uid, arr);
  }
  const statsByUser = new Map(allStats.map((s) => [s.userId, s]));

  // Collect all upserts and batch them
  const upserts: { userId: string; category: string; qualifier: string; scheduledFor: Date; payload?: Record<string, unknown> }[] = [];

  for (const settings of users) {
    const userId = settings.userId;
    const isCategoryEnabled = (cat: NotifCategory) =>
      (settings as Record<string, unknown>)[CATEGORY_SETTING_MAP[cat]] !== false;

    // 1. Check-in reminder: 30min após horário configurado
    if (isCategoryEnabled("check_in_reminder")) {
      const checkInMinutes = parseTime(settings.checkInTime) + 30;
      const scheduledFor = scheduleBRT(checkInMinutes);
      if (scheduledFor > new Date()) {
        upserts.push({ userId, category: "check_in_reminder", qualifier: "", scheduledFor });
      }
    }

    // 2. Check-out reminder: 15min após horário configurado
    if (isCategoryEnabled("check_out_reminder")) {
      const checkOutMinutes = parseTime(settings.checkOutTime) + 15;
      const scheduledFor = scheduleBRT(checkOutMinutes);
      if (scheduledFor > new Date()) {
        upserts.push({ userId, category: "check_out_reminder", qualifier: "", scheduledFor });
      }
    }

    // Weekday do momento (1=Seg..7=Dom, compatível com ISO)
    const todayWeekday = new Date().getDay() || 7; // JS: 0=Dom → 7

    // 3. Habit reminders: no horário de cada hábito (exclui remédios)
    const userHabits = habitsByUser.get(userId) || [];
    if (isCategoryEnabled("habit_reminder")) {
      const habits = userHabits.filter((h) => h.category !== "medicine");
      for (const habit of habits) {
        if (!habit.time) continue;
        if (habit.weekdays) {
          try {
            const days: number[] = JSON.parse(habit.weekdays);
            if (!days.includes(todayWeekday)) continue;
          } catch {}
        }
        const mins = parseTime(habit.time);
        const scheduledFor = scheduleBRT(mins);
        if (scheduledFor > new Date()) {
          upserts.push({ userId, category: "habit_reminder", qualifier: habit.id, scheduledFor });
        }
      }
    }

    // 3b. Medicine reminders: no horário de cada remédio
    if (isCategoryEnabled("medicine_reminder")) {
      const medicines = userHabits.filter((h) => h.category === "medicine");
      for (const med of medicines) {
        if (!med.time) continue;
        if (med.weekdays) {
          try {
            const days: number[] = JSON.parse(med.weekdays);
            if (!days.includes(todayWeekday)) continue;
          } catch {}
        }
        const mins = parseTime(med.time);
        const scheduledFor = scheduleBRT(mins);
        if (scheduledFor > new Date()) {
          upserts.push({ userId, category: "medicine_reminder", qualifier: med.id, scheduledFor });
        }

        // 3c. Medicine follow-ups: configurável por sub-setting (30, 60, 90min)
        if (isCategoryEnabled("medicine_followup")) {
          const followupOffsets: number[] = [];
          if ((settings as Record<string, unknown>).notifMedicineFollowup30 !== false) followupOffsets.push(30);
          if ((settings as Record<string, unknown>).notifMedicineFollowup60 === true) followupOffsets.push(60);
          if ((settings as Record<string, unknown>).notifMedicineFollowup90 === true) followupOffsets.push(90);
          for (const offset of followupOffsets) {
            const followupMins = mins + offset;
            const followupFor = scheduleBRT(followupMins);
            if (followupFor > new Date()) {
              upserts.push({ userId, category: "medicine_followup", qualifier: `${med.id}:${offset}`, scheduledFor: followupFor });
            }
          }
        }
      }
    }

    // 4. Reminder due: 09:00 do dia do vencimento (using pre-fetched data)
    if (isCategoryEnabled("reminder_due")) {
      const userReminders = remindersByUser.get(userId) || [];
      for (const reminder of userReminders) {
        const scheduledFor = scheduleBRT(9 * 60); // 09:00 BRT
        if (scheduledFor > new Date()) {
          upserts.push({ userId, category: "reminder_due", qualifier: reminder.id, scheduledFor });
        }
      }
    }

    // 5. Daily summary: checkOutTime + 30min (personalizado por usuário)
    if (isCategoryEnabled("daily_summary")) {
      const summaryMins = parseTime(settings.checkOutTime) + 30;
      let scheduledFor: Date;
      if (summaryMins >= 24 * 60) {
        scheduledFor = scheduleBRT(summaryMins - 24 * 60);
        scheduledFor.setDate(scheduledFor.getDate() + 1);
      } else {
        scheduledFor = scheduleBRT(summaryMins);
      }
      if (scheduledFor > new Date()) {
        upserts.push({ userId, category: "daily_summary", qualifier: "", scheduledFor });
      }
    }

    // 7. Event reminders: configurável por sub-setting (30min, 1h, 2h)
    if (isCategoryEnabled("event_reminder")) {
      const userEvents = eventsByUser.get(userId) || [];
      const enabledOffsets: number[] = [];
      if ((settings as Record<string, unknown>).notifEventReminder30 !== false) enabledOffsets.push(30);
      if ((settings as Record<string, unknown>).notifEventReminder60 === true) enabledOffsets.push(60);
      if ((settings as Record<string, unknown>).notifEventReminder120 === true) enabledOffsets.push(120);
      for (const event of userEvents) {
        const eventMinutes = parseTime(event.startTime);
        for (const offset of enabledOffsets) {
          const reminderMins = eventMinutes - offset;
          if (reminderMins < 0) continue;
          const scheduledFor = scheduleBRT(reminderMins);
          if (scheduledFor > new Date()) {
            const isGcal = event.id.startsWith("gcal_");
            upserts.push({
              userId,
              category: "event_reminder",
              qualifier: `${event.id}:${offset}`,
              scheduledFor,
              ...(isGcal && { payload: { title: event.title, startTime: event.startTime, description: event.description || null } }),
            });
          }
        }
      }
    }

    // 8. Habit incomplete: 19:00 — só agenda se usuário tem streak ativo
    if (isCategoryEnabled("habit_incomplete")) {
      const userStats = statsByUser.get(userId);
      if (userStats && userStats.globalStreak > 0) {
        const scheduledFor = scheduleBRT(19 * 60); // 19:00 BRT
        if (scheduledFor > new Date()) {
          upserts.push({ userId, category: "habit_incomplete", qualifier: "", scheduledFor });
        }
      }
    }

    // 9. Agenda morning: 08:00 — briefing do dia
    if (isCategoryEnabled("agenda_morning")) {
      const scheduledFor = scheduleBRT(8 * 60); // 08:00 BRT
      if (scheduledFor > new Date()) {
        upserts.push({ userId, category: "agenda_morning", qualifier: "", scheduledFor });
      }
    }
  }

  // Batch all upserts in parallel chunks of 50 (avoids sequential await per upsert)
  const BATCH_SIZE = 50;
  for (let i = 0; i < upserts.length; i += BATCH_SIZE) {
    const batch = upserts.slice(i, i + BATCH_SIZE);
    await Promise.all(
      batch.map((u) => upsertSchedule(u.userId, u.category, u.qualifier || null, u.scheduledFor, u.payload))
    );
  }

  console.log(`[notif] Scheduled ${upserts.length} notifications for ${users.length} users`);

  // Proactive capacity alert: warn admin if pool is near limit
  try {
    const { getPoolCapacity } = await import("@/lib/whatsapp-pool");
    const capacity = getPoolCapacity();
    if (capacity.totalDaily > 0) {
      const usedPercent = Math.round(((capacity.totalDaily - capacity.remainingToday) / capacity.totalDaily) * 100);
      if (usedPercent > 80) {
        const { sendAdminAlert } = await import("@/lib/alerts");
        sendAdminAlert(
          "pool_capacity_warning",
          "warning",
          `Pool WhatsApp em ${usedPercent}% da capacidade diária (${capacity.remainingToday} msgs restantes). ${capacity.activeNumbers} número(s) ativo(s). Considere adicionar mais números em /admin/system.`
        ).catch(() => {});
      }
    } else {
      // Sem pool ativo — alerta considera só usuários de WhatsApp (push não usa
      // o pool), já que `users` agora inclui usuários só-push.
      const whatsappUsers = users.filter(
        (u) => u.whatsappOptIn && u.whatsappVerified
      ).length;
      if (whatsappUsers > 40) {
        const { sendAdminAlert } = await import("@/lib/alerts");
        sendAdminAlert(
          "pool_not_configured",
          "info",
          `Você tem ${whatsappUsers} usuários com WhatsApp ativo mas nenhum número no pool. Todas as notificações passam pelo número principal. Configure o pool em /admin/system para escalar.`
        ).catch(() => {});
      }
    }
  } catch {}
}

async function upsertSchedule(
  userId: string,
  category: string,
  qualifier: string | null,
  scheduledFor: Date,
  payload?: Record<string, unknown>
) {
  try {
    await prisma.notificationSchedule.upsert({
      where: {
        userId_category_qualifier_scheduledFor: {
          userId,
          category,
          qualifier: qualifier || "",
          scheduledFor,
        },
      },
      create: {
        userId,
        category,
        qualifier: qualifier || "",
        scheduledFor,
        ...(payload && { payload: payload as Record<string, string | null> }),
      },
      update: {},
    });
  } catch {
    // Ignore duplicate
  }
}

// ─── Processing ─────────────────────────────────────────

export async function processScheduledNotifications() {
  // Prevent overlapping runs
  return processMutex.runExclusive(() => _processScheduledNotifications());
}

// Warm-up do dia 1: categorias de ROTINA de baixo valor que mais formam rajada
// nos horários fixos (agenda das 8h, ponto de trabalho). Durante as primeiras
// WARMUP_QUIET_HOURS de um número recém-reconectado elas NÃO saem pelo WhatsApp
// — o push continua normal (quem tem push recebe igual); só o usuário só-WhatsApp
// pula essas rotinas hoje. Ajuste a lista livremente.
const WARMUP_QUIET_HOURS = 24;
const WARMUP_SUPPRESSED_CATEGORIES = new Set([
  "agenda_morning",
  "check_in_reminder",
  "check_out_reminder",
]);

async function _processScheduledNotifications() {
  // Push continua funcionando mesmo se WhatsApp estiver down. sendUserChannels
  // resolve o canal por usuário (prefer-push). Quando WA está fora, forçamos
  // push-only via flag — economiza o try/catch do leg WhatsApp.
  let whatsappAvailable = true;
  try {
    const { getConnectionState } = await import("@/lib/whatsapp");
    whatsappAvailable = getConnectionState() === "open";
  } catch {
    whatsappAvailable = false;
  }

  // Política anti-ban (whatsapp.ts): no modo replies-only o WhatsApp não é canal
  // de lembrete. Isso é diferente de "WhatsApp caiu" — ver o uso logo abaixo.
  const proactiveBlockedByPolicy = !isProactiveOutboundAllowed();
  if (proactiveBlockedByPolicy) whatsappAvailable = false;

  const now = new Date();

  // Guard de validade: agendamento atrasado demais é EXPIRADO sem enviar.
  // Um lembrete de hábito/remédio com >2h de atraso perdeu o propósito — e,
  // pior, se o WhatsApp ficar dias fora, o backlog adiado viraria uma rajada
  // de milhares de mensagens velhas na reconexão (causa do ban de jul/2026).
  const staleCutoff = new Date(now.getTime() - 2 * 60 * 60 * 1000);
  const expired = await prisma.notificationSchedule.updateMany({
    where: { processed: false, scheduledFor: { lt: staleCutoff } },
    data: { processed: true },
  });
  if (expired.count > 0) {
    console.log(`[notif] Expired ${expired.count} stale schedule(s) (>2h de atraso, não enviados)`);
  }

  const schedules = await prisma.notificationSchedule.findMany({
    where: {
      processed: false,
      scheduledFor: { lte: now },
    },
    take: 100, // Increased from 50 to handle more users
    orderBy: { scheduledFor: "asc" },
  });

  if (schedules.length === 0) return;

  // Pre-fetch settings for all users in this batch (eliminates N+1)
  const userIds = [...new Set(schedules.map((s) => s.userId))];
  const allSettings = await prisma.settings.findMany({
    where: { userId: { in: userIds } },
    include: { user: { select: { planStatus: true } } },
  });
  const settingsMap = new Map(allSettings.map((s) => [s.userId, s]));

  // Pre-fetch device tokens (groupBy evita N+1). Usado pra descartar users
  // sem nenhum canal disponível antes de pagar o custo do helper.
  const deviceCounts = await prisma.deviceToken.groupBy({
    by: ["userId"],
    where: { userId: { in: userIds } },
    _count: { token: true },
  });
  const hasDeviceMap = new Map(
    deviceCounts.map((d) => [d.userId, d._count.token > 0]),
  );

  // WhatsApp fica RETIDO quando está offline OU quando o broadcast do aviso de
  // serviço está em curso — nesse segundo caso, o aviso PRECISA ser a 1ª msg que
  // cada usuário recebe, então nenhum lembrete pode sair pelo WhatsApp antes.
  const broadcastActive = isServiceBroadcastRunning();
  const whatsappHeld = !whatsappAvailable || broadcastActive;

  // Adiar só faz sentido para indisponibilidade TRANSITÓRIA (sessão caiu,
  // broadcast em curso): o agendamento volta a ser elegível quando passar.
  // Bloqueio por política é permanente — adiar aqui só criaria um backlog que
  // recicla a cada ciclo até morrer no guard de 2h. Então consumimos e seguimos:
  // quem tem push recebe push, quem só teria WhatsApp perde aquele lembrete.
  const shouldDeferWhatsAppOnly = whatsappHeld && !proactiveBlockedByPolicy;

  // Com o WhatsApp retido, ADIAMOS (não consumimos) os agendamentos cujo único
  // canal possível seria o WhatsApp — eles continuam com processed=false e voltam
  // a ser elegíveis quando a sessão reconectar / o broadcast terminar. Evita
  // perder lembretes de usuários só-WhatsApp. Quem tem push é entregue agora
  // (forçado push-only abaixo); quem não tem canal nenhum cai no `continue` do
  // loop e é consumido (pra não reciclar pra sempre).
  const toProcess = !shouldDeferWhatsAppOnly
    ? schedules
    : schedules.filter((s) => {
        const settings = settingsMap.get(s.userId);
        const hasDevice = hasDeviceMap.get(s.userId) === true;
        const pushEnabled = !settings || settings.pushEnabled !== false;
        const canPush = hasDevice && pushEnabled;
        const whatsappReady =
          !!settings?.whatsappOptIn &&
          !!settings?.whatsappVerified &&
          !!settings?.whatsappPhone;
        return canPush || !whatsappReady;
      });

  if (toProcess.length === 0) return;

  // Janela de warm-up: nas primeiras horas de um número recém-reconectado, as
  // categorias de rotina são silenciadas SÓ no WhatsApp (push segue normal).
  const warmupAge = getWarmupAgeHours();
  const inWarmupQuiet = warmupAge !== null && warmupAge < WARMUP_QUIET_HOURS;

  // Batch claim: marca como processados só os agendamentos que vamos tratar agora.
  const ids = toProcess.map((s) => s.id);
  await prisma.notificationSchedule.updateMany({
    where: { id: { in: ids }, processed: false },
    data: { processed: true },
  });

  // Pre-fetch dedup keys
  const dedupeKeys = toProcess.map((s) =>
    dedupeKey(s.userId, s.category, s.qualifier || undefined)
  );
  const existingLogs = await prisma.notificationLog.findMany({
    where: { dedupeKey: { in: dedupeKeys } },
    select: { dedupeKey: true },
  });
  const existingDedupeSet = new Set(existingLogs.map((l) => l.dedupeKey));

  // Process each notification (sequential to respect WhatsApp rate limits)
  let sentCount = 0;
  let actualFailures = 0;
  for (const schedule of toProcess) {
    try {
      const settings = settingsMap.get(schedule.userId);
      const hasDevice = hasDeviceMap.get(schedule.userId) === true;
      const pushEnabled = !settings || settings.pushEnabled !== false;
      const whatsappReady =
        !!settings?.whatsappOptIn &&
        !!settings?.whatsappVerified &&
        !!settings?.whatsappPhone;

      // Skip apenas se NENHUM canal está disponível.
      const canPush = hasDevice && pushEnabled;
      const canWhatsApp = whatsappReady && whatsappAvailable;
      if (!canPush && !canWhatsApp) continue;

      // WhatsApp suprimido para este envio quando: (a) broadcast do aviso em
      // curso (aviso tem que vir primeiro), ou (b) warm-up dia 1 e categoria de
      // rotina de baixo valor (mata a rajada dos horários fixos). Push segue
      // normal; usuário só-WhatsApp que sobrou aqui não tem canal → é consumido.
      const warmupSuppressWa =
        inWarmupQuiet && WARMUP_SUPPRESSED_CATEGORIES.has(schedule.category);
      const suppressWa = broadcastActive || warmupSuppressWa;
      if (suppressWa && !canPush) continue;

      // Não enviar para usuários sem plano ativo
      const userPlan = (settings as any)?.user?.planStatus;
      if (userPlan && userPlan !== "active" && userPlan !== "trialing") {
        continue;
      }

      // Check quiet hours (aplicado a ambos canais — regra do usuário)
      if (settings && isInQuietHours(settings.notifQuietStart, settings.notifQuietEnd)) {
        continue;
      }

      // Check category still enabled
      const settingKey = CATEGORY_SETTING_MAP[schedule.category as NotifCategory];
      if (settingKey && settings && (settings as Record<string, unknown>)[settingKey] === false) {
        continue;
      }

      // Check dedup
      const key = dedupeKey(schedule.userId, schedule.category, schedule.qualifier || undefined);
      if (existingDedupeSet.has(key)) continue;

      // Build message
      const message = await buildMessage(schedule);
      if (!message) continue;

      // Send via canal unificado. Se WA está down, força push-only pra evitar
      // o overhead do leg WhatsApp (que vai falhar de qualquer jeito).
      let waMessageId: string | undefined;
      let status = "sent";
      let errorMessage: string | undefined;

      try {
        const result = await sendUserChannels({
          userId: schedule.userId,
          title: message.title,
          body: message.body,
          data: {
            actionUrl: CATEGORY_ACTION_URL[schedule.category as NotifCategory] ?? "/dash",
            category: schedule.category,
          },
          mode: whatsappAvailable && !suppressWa ? "prefer-push" : "push-only",
        });
        waMessageId = result.whatsappMessageId;
        if (result.pushSent || result.whatsappSent) {
          sentCount++;
          incrementCounter("notifications_sent_total");
        } else {
          status = "failed";
          errorMessage = result.skipReason ?? "no_channel_delivered";
          actualFailures++;
          incrementCounter("notifications_failed_total");
        }
      } catch (err: unknown) {
        status = "failed";
        errorMessage = err instanceof Error ? err.message : String(err);
        actualFailures++;
        incrementCounter("notifications_failed_total");
        console.error(`[notif] Failed to send ${schedule.category} to ${schedule.userId}:`, errorMessage);
      }

      // Log
      await prisma.notificationLog.create({
        data: {
          userId: schedule.userId,
          category: schedule.category,
          title: message.title,
          body: message.body,
          dedupeKey: key,
          waMessageId,
          status,
          errorMessage,
          sentAt: status === "sent" ? new Date() : undefined,
        },
      });

      // Mark as known for dedup within this batch
      existingDedupeSet.add(key);
    } catch (err) {
      console.error(`[notif] Error processing schedule ${schedule.id}:`, err);
    }
  }

  if (sentCount > 0) {
    console.log(`[notif] Sent ${sentCount}/${toProcess.length} notifications`);
  }

  // Alert admin if high failure rate (only real send errors, not intentional skips)
  if (actualFailures > 3) {
    try {
      const { sendAdminAlert } = await import("@/lib/alerts");
      sendAdminAlert(
        "notification_failures",
        "warning",
        `Alta taxa de falha nas notificações: ${actualFailures} erros reais de envio (de ${toProcess.length} agendamentos processados).`
      ).catch(() => {});
    } catch {}
  }
}

// ─── Message Variation Helper ───────────────────────────

/**
 * Picks a variant deterministically based on userId + day of year.
 * Same user always gets the same variant on the same day,
 * but rotates daily and differs across users — avoids spam patterns.
 */
function pick(userId: string, variants: string[]): string {
  const dayOfYear = Math.floor(Date.now() / (24 * 60 * 60 * 1000));
  let hash = 0;
  const key = userId + String(dayOfYear);
  for (let i = 0; i < key.length; i++) {
    hash = ((hash << 5) - hash) + key.charCodeAt(i);
    hash |= 0;
  }
  return variants[Math.abs(hash) % variants.length];
}

// ─── Message Builders ───────────────────────────────────

async function buildMessage(
  schedule: { userId: string; category: string; qualifier: string | null; payload?: unknown }
): Promise<{ title: string; body: string } | null> {
  // Dia do calendário (meia-noite) — para check-in, agenda, streak
  const calendarToday = todayStr();
  // Dia ativo do usuário — respeita check-out tardio (ex: 2h da manhã)
  // Para hábitos, remédios, completions: usar este
  const today = await getActiveDate(schedule.userId);

  switch (schedule.category) {
    case "check_in_reminder": {
      const day = await prisma.day.findFirst({
        where: { userId: schedule.userId, date: calendarToday, status: "active" },
      });
      if (day) return null; // Já fez check-in
      const user = await prisma.user.findUnique({ where: { id: schedule.userId } });
      const name = user?.name?.split(" ")[0] || "Ei";
      const body = pick(schedule.userId, [
        `${name}, bora começar o dia! Seu check-in no Lumeon tá te esperando 🚀`,
        `Ei ${name}, o dia já começou — mas o Lumeon ainda não sabe disso 😄 Faz o check-in!`,
        `${name}! ☀️ Hoje tem tudo pra ser um ótimo dia. Só falta o check-in.`,
        `Dia novo, metas novas. Faz o check-in no Lumeon e vai em frente, ${name} 💪`,
        `Ainda não fez check-in? ${name}, o dia tá esperando por você no Lumeon!`,
        `🎯 ${name}, seu painel tá pronto. Só falta você aparecer — faz o check-in!`,
        `Oi ${name}, lembrete rápido: check-in no Lumeon antes de mergulhar no dia!`,
        `Uma coisa só: check-in. Depois o Lumeon cuida do resto pra você, ${name} 😉`,
        `${name}, cada dia que você faz check-in é um dia que conta. Bora? ✅`,
        `☀️ Bom dia, ${name}! O check-in de hoje ainda não foi feito. 2 segundos e tá pronto!`,
        `${name}, sem check-in o dia não começa oficialmente no Lumeon 😅 Vai lá!`,
        `Tudo começa com um passo, ${name}. O de hoje é o check-in 👟`,
        `${name}, o Lumeon tá de olho em você — falta só o check-in de hoje! 👀`,
        `Olá ${name}! Chega de procrastinar — faz o check-in e manda ver no dia 🔥`,
        `${name}, check-in feito = dia no trilho. Ainda dá tempo! ⏰`,
        `Ei ${name}! Que tal começar o dia do jeito certo? Check-in no Lumeon te espera 🌟`,
        `${name}, a versão mais focada de você começa com o check-in. Vai lá! 💡`,
        `Hora de ativar o modo produtivo, ${name}! Check-in no Lumeon primeiro 🎮`,
        `${name}, seu futuro eu vai agradecer pelo check-in de hoje. Confia! 🙌`,
        `Dia de hoje, metas de hoje. Check-in, ${name}? 📋`,
      ]);
      return { title: "Lembrete de Check-in", body };
    }

    case "check_out_reminder": {
      const day = await prisma.day.findFirst({
        where: { userId: schedule.userId, date: today, status: "active" },
      });
      if (!day) return null; // Não fez check-in ou já fez check-out
      const user = await prisma.user.findUnique({ where: { id: schedule.userId } });
      const name = user?.name?.split(" ")[0] || "Ei";
      const body = pick(schedule.userId, [
        `${name}, não esqueça do check-out! Encerra o dia e garante seu progresso 🌙`,
        `Dia quase acabando, ${name}! Faz o check-out no Lumeon e fecha com chave de ouro 🔑`,
        `${name}, o check-out de hoje ainda não foi feito. Só um minutinho! ✅`,
        `Hora de encerrar, ${name}! Faz o check-out e vê como foi seu dia no Lumeon 📊`,
        `${name}, check-out = progresso registrado. Não deixa o dia escapar sem ele! 💾`,
        `🌙 ${name}, o dia foi longo — mas falta só o check-out pra fechar tudo certinho!`,
        `Ei ${name}! Antes de descansar, check-out no Lumeon. Rapidinho! 🛋️`,
        `${name}, registrar o fim do dia é tão importante quanto o começo. Check-out! 🎯`,
        `Faltou pouco, ${name}! Check-out agora e seu dia fica salvo no Lumeon 🏆`,
        `${name}, a streak não para, mas o dia sim — faz o check-out! 🔥`,
        `Fechando o dia, ${name}? O Lumeon precisa do seu check-out pra contabilizar tudo 📝`,
        `${name}, últimos instantes do dia! Check-out antes de desligar o modo turbo 🚀`,
        `Boa noite, ${name}! Um check-out rápido e o dia fica registrado pra sempre 🌟`,
        `${name}, não deixa o dia ir embora sem o check-out. 30 segundos e tá feito! ⏱️`,
        `Ei ${name}, hora de encerrar o expediente no Lumeon! Check-out 🖥️`,
        `${name}, cada check-out é uma vitória registrada. Vai lá! 🥇`,
        `O dia foi seu, ${name}. Agora é só confirmar com o check-out no Lumeon 💪`,
        `${name}, check-out feito = streak protegida. Não arrisca! 🛡️`,
        `Finalizando mais um dia, ${name}! Check-out no Lumeon pra fechar o ciclo 🔄`,
        `${name}, um dia bem encerrado começa com check-out. Vai lá antes de dormir! 😴`,
      ]);
      return { title: "Lembrete de Check-out", body };
    }

    case "habit_reminder": {
      if (!schedule.qualifier) return null;
      const habit = await prisma.habit.findUnique({ where: { id: schedule.qualifier } });
      if (!habit) return null;
      const completion = await prisma.completion.findFirst({
        where: { habitId: habit.id, date: today, userId: schedule.userId },
      });
      if (completion && (completion.count ?? 1) >= (habit.dailyFrequency ?? 1)) return null;
      const icon = habit.icon || "🎯";
      const hname = habit.name;
      const htime = habit.time ? ` (${habit.time})` : "";
      const body = pick(schedule.userId, [
        `${icon} Hora do hábito: *${hname}*${htime}. Não deixa pra depois!`,
        `${icon} *${hname}* tá na fila hoje${htime}. Bora fazer acontecer! 💪`,
        `Ei! Tá na hora de *${hname}* ${icon}${htime}. Você consegue!`,
        `${icon} Lembrete: *${hname}* ainda não foi marcado hoje${htime} 🎯`,
        `Já fez *${hname}* hoje? ${icon} Ainda dá tempo${htime}!`,
        `${icon} *${hname}*${htime} — esse hábito não vai fazer sozinho 😄`,
        `Foco! *${hname}* ${icon} tá esperando por você${htime} ⏰`,
        `${icon} Seu hábito *${hname}* pede passagem${htime}. Vai lá! 🚀`,
        `Hora certa pra *${hname}* ${icon}${htime}. Não perde o timing!`,
        `${icon} Checklist do dia: *${hname}*${htime}. Faltou esse aqui ainda ✅`,
        `*${hname}* ${icon} — cada vez que você faz, fica mais fácil${htime} 🔁`,
        `${icon} Bora manter a sequência! *${hname}*${htime} te espera 🔥`,
        `Notificação de hábito: *${hname}* ${icon}${htime}. Você tem isso! 💡`,
        `${icon} Um hábito por vez. Agora é *${hname}*${htime} 📌`,
        `*${hname}* ${icon} ainda pendente hoje${htime}. Rapidinho! ⚡`,
        `${icon} Lembra que você mesmo configurou *${hname}*${htime}? Era pra agora! 😉`,
        `Versão melhorada de você: faz *${hname}* ${icon}${htime} agora 🌟`,
        `${icon} *${hname}*${htime} — pequenos hábitos, grandes resultados 🏆`,
        `Que tal riscar *${hname}* ${icon} da lista hoje${htime}? Vai! ✨`,
        `${icon} Alerta de hábito: *${hname}*${htime}. Não deixa pra amanhã!`,
      ]);
      return { title: "Lembrete de Hábito", body };
    }

    case "reminder_due": {
      if (!schedule.qualifier) return null;
      const reminder = await prisma.reminder.findUnique({ where: { id: schedule.qualifier } });
      if (!reminder || reminder.resolved) return null;
      const rname = reminder.title;
      const rval = reminder.amount ? ` (R$${reminder.amount.toFixed(2)})` : "";
      const body = pick(schedule.userId, [
        `⚠️ *${rname}* vence hoje!${rval} Não deixa pra última hora.`,
        `📅 Lembrete de hoje: *${rname}*${rval}. Cuida disso antes que passe!`,
        `Hoje é o dia de resolver *${rname}*${rval} ⏰`,
        `🔔 *${rname}* vence hoje${rval}. Está na sua lista!`,
        `Atenção: *${rname}*${rval} — vence hoje. Não esquece! ⚠️`,
        `📌 *${rname}*${rval} — prazo hoje. Vai lá resolver!`,
        `Ei! *${rname}* vence hoje${rval}. Já tratou disso? 👀`,
        `⏳ Prazo de hoje: *${rname}*${rval}. Ainda dá tempo!`,
        `🗓️ Vence hoje: *${rname}*${rval}. Coloca na frente da fila!`,
        `*${rname}*${rval} tá vencendo hoje. Não deixa escapar! 🚨`,
        `Lembrete importante: *${rname}*${rval} — hoje é o dia ✅`,
        `📋 Na sua agenda de hoje: resolver *${rname}*${rval}`,
        `🔴 *${rname}*${rval} — prazo final hoje!`,
        `Cuidado com o prazo! *${rname}*${rval} vence hoje 🗒️`,
        `*${rname}*${rval} — deixar pra amanhã não dá mais, vence hoje! ⚡`,
        `📣 Hoje é o último dia pra *${rname}*${rval}`,
        `Lembrou? *${rname}*${rval} vence hoje. Trata logo! 💼`,
        `🚩 Prazo hoje: *${rname}*${rval}. Prioridade máxima!`,
        `Antes que o dia acabe: *${rname}*${rval} vence hoje 🌙`,
        `*${rname}*${rval} — vence hoje. Respira e resolve! 💪`,
      ]);
      return { title: "Lembrete Vence Hoje", body };
    }

    case "daily_summary": {
      // O resumo é enviado no horário de checkout. Buscar o dia mais recente
      // (ativo ou último completo) para pegar as stats certas.
      const lastDay = await prisma.day.findFirst({
        where: { userId: schedule.userId, status: { in: ["active", "completed"] } },
        orderBy: { date: "desc" },
        select: { date: true },
      });
      const summaryDate = lastDay?.date ?? today;
      const yesterday = yesterdayStr();
      const user = await prisma.user.findUnique({ where: { id: schedule.userId } });
      const name = user?.name?.split(" ")[0] || "Ei";

      const [habits, completions, yesterdayCompletions, tasks, stats, last7Days] = await Promise.all([
        prisma.habit.findMany({ where: { userId: schedule.userId } }),
        prisma.completion.findMany({ where: { userId: schedule.userId, date: summaryDate } }),
        prisma.completion.findMany({ where: { userId: schedule.userId, date: yesterday } }),
        prisma.task.findMany({ where: { userId: schedule.userId, date: summaryDate } }),
        prisma.userStats.findFirst({ where: { userId: schedule.userId } }),
        prisma.completion.findMany({
          where: {
            userId: schedule.userId,
            date: { in: Array.from({ length: 7 }, (_, i) => daysAgoStr(i)) },
          },
        }),
      ]);

      const habitsCompleted = habits.filter((h) => {
        const c = completions.find((comp) => comp.habitId === h.id);
        return (c?.count ?? 0) >= (h.dailyFrequency ?? 1);
      }).length;
      const todayRate = habits.length > 0 ? Math.round((habitsCompleted / habits.length) * 100) : 0;
      const yesterdayCompleted = habits.filter((h) => {
        const c = yesterdayCompletions.find((comp) => comp.habitId === h.id);
        return (c?.count ?? 0) >= (h.dailyFrequency ?? 1);
      }).length;
      const yesterdayRate = habits.length > 0 ? Math.round((yesterdayCompleted / habits.length) * 100) : 0;
      const tasksCompleted = tasks.filter((t) => t.completed).length;

      const lines: string[] = [`*${name}, seu resumo do dia:*`, ""];

      // Progresso
      lines.push(`📊 Hábitos: *${habitsCompleted}/${habits.length}* (${todayRate}%)`);
      if (tasks.length > 0) {
        lines.push(`📋 Tarefas: *${tasksCompleted}/${tasks.length}*`);
      }

      // Comparação com ontem
      lines.push("");
      if (todayRate > yesterdayRate) {
        lines.push(`📈 *Melhor que ontem!* (${yesterdayRate}% → ${todayRate}%)`);
      } else if (todayRate < yesterdayRate) {
        lines.push(`📉 Ontem foi ${yesterdayRate}%, hoje ${todayRate}%. Amanhã você recupera!`);
      } else if (todayRate === 100) {
        lines.push(`🔥 *Perfeito de novo!* Mantendo 100% dois dias seguidos!`);
      } else {
        lines.push(`➡️ Mesmo ritmo de ontem (${todayRate}%).`);
      }

      // Streak
      if (stats?.globalStreak && stats.globalStreak > 1) {
        lines.push("");
        lines.push(`🔥 Streak: *${stats.globalStreak} dias*`);
        if (stats.globalStreak >= stats.bestStreak && stats.globalStreak > 3) {
          lines.push(`🏆 *Recorde pessoal!*`);
        }
      }

      // Insights de padrão (7 dias)
      if (habits.length > 1) {
        const habitConsistency = habits.map((h) => {
          const completedDays = Array.from({ length: 7 }, (_, i) => daysAgoStr(i)).filter((date) => {
            const c = last7Days.find((comp) => comp.habitId === h.id && comp.date === date);
            return (c?.count ?? 0) >= (h.dailyFrequency ?? 1);
          }).length;
          return { name: h.name, icon: h.icon, days: completedDays };
        });
        const sorted = [...habitConsistency].sort((a, b) => b.days - a.days);
        const best = sorted[0];
        const worst = sorted[sorted.length - 1];
        if (best && best.days >= 5) {
          lines.push("");
          lines.push(`⭐ Mais consistente: ${best.icon} *${best.name}* (${best.days}/7 dias)`);
        }
        if (worst && worst.days <= 2) {
          lines.push(`💡 Precisa de atenção: ${worst.icon} *${worst.name}* (${worst.days}/7 dias)`);
        }
      }

      // Celebração
      if (todayRate === 100 && habits.length > 0) {
        lines.push("");
        lines.push("✨ *Dia perfeito!* Parabéns!");
      }

      return {
        title: "Resumo do Dia",
        body: lines.join("\n"),
      };
    }

    case "event_reminder": {
      if (!schedule.qualifier) return null;
      const [eventId, offsetStr] = schedule.qualifier.split(":");
      const offset = parseInt(offsetStr) || 30;
      const timeLabel = offset >= 60 ? `${offset / 60}h` : `${offset}min`;
      let etitle: string;
      let etime: string;
      let edesc: string;
      if (eventId.startsWith("gcal_") && schedule.payload) {
        // Google Calendar event — data stored in payload
        const p = schedule.payload as { title: string; startTime: string; description?: string | null };
        etitle = p.title;
        etime = p.startTime;
        edesc = p.description ? ` — ${p.description}` : "";
      } else {
        const event = await prisma.event.findUnique({ where: { id: eventId } });
        if (!event) return null;
        etitle = event.title;
        etime = event.startTime;
        edesc = event.description ? ` — ${event.description}` : "";
      }
      const ebody = pick(schedule.userId, [
        `📅 *${etitle}* começa em ${timeLabel} (às ${etime})${edesc}`,
        `⏰ Lembrete: *${etitle}* em ${timeLabel}! (${etime})${edesc}`,
        `🗓️ Daqui a ${timeLabel}: *${etitle}* (${etime})${edesc}`,
        `Ei! *${etitle}* começa às ${etime} — faltam ${timeLabel}${edesc}`,
        `📣 *${etitle}* em ${timeLabel}. Prepara-se! (${etime})${edesc}`,
        `🔔 Alerta de evento: *${etitle}* em ${timeLabel} (${etime})${edesc}`,
        `Em ${timeLabel} você tem *${etitle}* (${etime})${edesc}. Não esquece!`,
        `⏳ Contagem regressiva: *${etitle}* em ${timeLabel} (${etime})${edesc}`,
        `🎯 *${etitle}* às ${etime} — ${timeLabel} pra começar${edesc}`,
        `Atenção! *${etitle}* começa em ${timeLabel}. (${etime})${edesc}`,
        `📍 Evento próximo: *${etitle}* em ${timeLabel} (${etime})${edesc}`,
        `Prepara! *${etitle}* começa às ${etime} — você tem ${timeLabel}${edesc}`,
        `🚀 *${etitle}* em ${timeLabel}. Hora de se preparar! (${etime})${edesc}`,
        `🗒️ Na sua agenda agora: *${etitle}* em ${timeLabel} (${etime})${edesc}`,
        `Faltam ${timeLabel} pra *${etitle}* (${etime})${edesc}`,
        `📌 *${etitle}* — daqui a ${timeLabel} começa! (${etime})${edesc}`,
        `⚡ *${etitle}* em ${timeLabel}. Tá pronto? (${etime})${edesc}`,
        `Lembra do *${etitle}*? Começa em ${timeLabel} (${etime})${edesc}`,
        `🌟 *${etitle}* quase chegando — em ${timeLabel} (${etime})${edesc}`,
        `Tick-tock! *${etitle}* em ${timeLabel} (${etime})${edesc}`,
      ]);
      return { title: "Evento em Breve", body: ebody };
    }

    case "medicine_reminder": {
      if (!schedule.qualifier) return null;
      const med = await prisma.habit.findUnique({ where: { id: schedule.qualifier } });
      if (!med) return null;
      const completion = await prisma.completion.findFirst({
        where: { habitId: med.id, date: today, userId: schedule.userId },
      });
      if (completion && (completion.count ?? 1) >= (med.dailyFrequency ?? 1)) return null;
      const doseInfo = med.dailyFrequency > 1
        ? ` (dose ${(completion?.count ?? 0) + 1}/${med.dailyFrequency})`
        : "";
      const mname = med.name;
      const mtime = med.time ? ` — ${med.time}` : "";
      const mbody = pick(schedule.userId, [
        `💊 Hora do remédio: *${mname}*${doseInfo}${mtime}. Não esqueça!`,
        `💊 *${mname}*${doseInfo}${mtime} — tome agora enquanto lembra!`,
        `Lembrete de remédio 💊 *${mname}*${doseInfo}${mtime}`,
        `💊 Atenção: *${mname}*${doseInfo} pendente${mtime}. Tome agora!`,
        `Ei! Está na hora do *${mname}* 💊${doseInfo}${mtime}`,
        `💊 *${mname}*${doseInfo} — não pule esse remédio${mtime}!`,
        `Remédio no horário: *${mname}* 💊${doseInfo}${mtime}`,
        `💊 *${mname}*${doseInfo}${mtime}. Sua saúde agradece!`,
        `Tá na hora! *${mname}* 💊${doseInfo}${mtime}`,
        `💊 Alerta de medicamento: *${mname}*${doseInfo}${mtime}`,
        `*${mname}*${doseInfo}${mtime} — remédio na hora certa 💊`,
        `💊 Não esquece: *${mname}*${doseInfo}${mtime}. Consistência é tudo!`,
        `Hora do *${mname}* 💊${doseInfo}${mtime}. Já tomou?`,
        `💊 *${mname}*${doseInfo}${mtime} — lembrete de saúde!`,
        `*${mname}* 💊${doseInfo}${mtime}. Toma antes de esquecer!`,
        `💊 Cuide de você: *${mname}*${doseInfo}${mtime}`,
        `Remédio em dia, saúde em dia! *${mname}* 💊${doseInfo}${mtime}`,
        `💊 *${mname}*${doseInfo}${mtime} está esperando por você`,
        `Agenda de saúde: *${mname}* 💊${doseInfo}${mtime}`,
        `💊 *${mname}*${doseInfo}${mtime}. Tome agora, faz parte da rotina!`,
      ]);
      return { title: "Lembrete de Remédio", body: mbody };
    }

    case "habit_incomplete": {
      const [stats, day] = await Promise.all([
        prisma.userStats.findFirst({ where: { userId: schedule.userId } }),
        prisma.day.findFirst({ where: { userId: schedule.userId, date: calendarToday, status: "active" } }),
      ]);
      // Só envia se streak em risco (não fez check-in hoje e tem streak ativo)
      const streakAtRisk = !day && stats && stats.globalStreak > 0;
      if (!streakAtRisk) return null;
      const user = await prisma.user.findUnique({ where: { id: schedule.userId } });
      const name = user?.name?.split(" ")[0] || "Ei";
      const streakDays = stats!.globalStreak;
      const ibody = pick(schedule.userId, [
        `🔥 ${name}, sua sequência de *${streakDays} dias* está em risco! Faz check-in antes de meia-noite.`,
        `⚠️ ${name}! ${streakDays} dias de streak podem acabar hoje. Check-in antes de meia-noite!`,
        `🔥 Ei ${name}, não deixa a sequência de *${streakDays} dias* morrer! Check-in agora.`,
        `${name}, ${streakDays} dias de consistência em jogo! 🔥 Faz o check-in antes de meia-noite.`,
        `⚡ ${name}! Sua streak de *${streakDays} dias* precisa de você. Check-in antes de meia-noite!`,
        `🔥 ${name}, salva a streak! *${streakDays} dias* construídos com esforço — check-in agora.`,
        `Perigo de streak! 🚨 ${name}, *${streakDays} dias* em risco. Meia-noite é o limite!`,
        `${name}, você chegou até *${streakDays} dias* 🔥 Não para agora! Check-in urgente.`,
        `⏰ ${name}, última chamada! Streak de *${streakDays} dias* — check-in antes de meia-noite.`,
        `🔥 ${name}, *${streakDays} dias* de sequência não podem acabar assim. Check-in já!`,
        `${name}! Não deixa o esforço de *${streakDays} dias* ir por água abaixo 🌊 Check-in!`,
        `🔥 A chama de *${streakDays} dias* tá quase apagando, ${name}! Check-in agora.`,
        `${name}, streak de *${streakDays} dias* em perigo ⚠️ Um check-in resolve isso!`,
        `🏆 *${streakDays} dias* é muita coisa, ${name}. Protege com check-in antes de meia-noite!`,
        `🔥 Ei ${name}! *${streakDays} dias* de comprometimento merecem ser protegidos. Check-in!`,
        `${name}, o relógio não para 🕰️ Streak de *${streakDays} dias* — check-in antes de meia-noite.`,
        `⚠️ Modo urgente ativado! ${name}, *${streakDays} dias* de streak em risco. Check-in!`,
        `🔥 ${name}, *${streakDays} dias* olhando pra você. Faz o check-in e não decepciona!`,
        `${name}, cada dia conta 📅 Não deixa essa streak de *${streakDays} dias* acabar hoje!`,
        `🔥 ${name}! Streak de *${streakDays} dias* quase em risco. Check-in antes de meia-noite. Vai!`,
      ]);
      return { title: "Streak em Risco 🔥", body: ibody };
    }

    case "agenda_morning": {
      const [eventsRaw, tasks, habits, completions, reminders] = await Promise.all([
        prisma.event.findMany({
          where: {
            userId: schedule.userId,
            OR: [
              { startDate: calendarToday },
              { recurrence: { not: null } },
            ],
          },
        }),
        prisma.task.findMany({ where: { userId: schedule.userId, date: calendarToday } }),
        prisma.habit.findMany({ where: { userId: schedule.userId } }),
        prisma.completion.findMany({ where: { userId: schedule.userId, date: calendarToday } }),
        prisma.reminder.findMany({ where: { userId: schedule.userId, resolved: false, deletedAt: null, dueDate: calendarToday } }),
      ]);
      // Expand recurring events to get all occurrences for today
      const events = expandEventsInRange(eventsRaw as CalendarEvent[], calendarToday, calendarToday);
      const habitsPending = habits.filter((h) => {
        const c = completions.find((comp) => comp.habitId === h.id);
        return (c?.count ?? 0) < (h.dailyFrequency ?? 1);
      }).length;
      const lines: string[] = ["*Bom dia! Sua agenda no Lumeon:*"];
      if (events.length > 0) {
        lines.push("");
        lines.push(`📅 *${events.length} evento${events.length > 1 ? "s" : ""}:*`);
        events
          .sort((a, b) => a.startTime.localeCompare(b.startTime))
          .slice(0, 5)
          .forEach((e) => lines.push(`  ${e.startTime} — ${e.title}`));
      }
      if (tasks.length > 0) {
        const pending = tasks.filter((t) => !t.completed).length;
        lines.push("");
        lines.push(`📋 *${tasks.length} tarefa${tasks.length > 1 ? "s" : ""}* (${pending} pendente${pending !== 1 ? "s" : ""})`);
      }
      if (habits.length > 0) {
        lines.push("");
        lines.push(`🎯 *${habitsPending} hábito${habitsPending !== 1 ? "s" : ""}* para fazer hoje`);
      }
      if (reminders.length > 0) {
        lines.push("");
        lines.push(`⚠️ *${reminders.length} lembrete${reminders.length > 1 ? "s" : ""}* vence${reminders.length > 1 ? "m" : ""} hoje`);
        reminders.slice(0, 3).forEach((r) => lines.push(`  ${r.title}${r.amount ? ` (R$${r.amount.toFixed(2)})` : ""}`));
      }
      if (events.length === 0 && tasks.length === 0 && habits.length === 0 && reminders.length === 0) {
        return null; // Nada agendado
      }
      lines.push("");
      const closings = [
        "Bora fazer acontecer! 💪",
        "Você tem tudo pra arrasar hoje! 🚀",
        "Hoje é mais um dia de evolução! 🌟",
        "Foco e consistência — esse é o caminho! 🎯",
        "Vai com tudo, o dia tá esperando! ⚡",
        "Um passo de cada vez. Vai lá! 👟",
        "Você consegue, bora! 💡",
        "Dia produtivo vem aí! 🏆",
        "Tá tudo mapeado. Agora é só executar! ✅",
        "Aproveita bem o dia! 🌤️",
      ];
      lines.push(pick(schedule.userId, closings));
      return {
        title: "Agenda do Dia",
        body: lines.join("\n"),
      };
    }

    case "medicine_followup": {
      if (!schedule.qualifier) return null;
      const [medId, offsetStr] = schedule.qualifier.split(":");
      const offset = parseInt(offsetStr) || 30;
      const med = await prisma.habit.findUnique({ where: { id: medId } });
      if (!med) return null;
      const completion = await prisma.completion.findFirst({
        where: { habitId: med.id, date: today, userId: schedule.userId },
      });
      if (completion && (completion.count ?? 1) >= (med.dailyFrequency ?? 1)) return null;
      const user = await prisma.user.findUnique({ where: { id: schedule.userId } });
      const name = user?.name?.split(" ")[0] || "Ei";
      const mname = med.name;

      let fbody: string;
      if (offset <= 30) {
        fbody = pick(schedule.userId, [
          `${name}, já faz 30min e você ainda não marcou *${mname}* como tomado. Já tomou? 💊`,
          `💊 ${name}, *${mname}* ainda pendente após 30min. Tomou e esqueceu de marcar?`,
          `Ei ${name}! Faz 30min do horário de *${mname}* 💊 Tudo certo?`,
          `${name}, lembrete de 30min: *${mname}* ainda não foi registrado 💊 Já tomou?`,
          `💊 30 minutinhos se passaram, ${name}. *${mname}* ainda aparece como pendente.`,
          `${name}, tá tudo bem? *${mname}* 💊 sem registro depois de 30min.`,
          `Só pra confirmar, ${name}: *${mname}* já foi tomado? 💊 Marca no Lumeon!`,
          `💊 ${name}, *${mname}* pendente há 30min. Se tomou, só marca — se não, tome agora!`,
          `${name}, *${mname}* 💊 ainda aguarda confirmação (30min). Tomou? Marca lá!`,
          `💊 Follow-up 30min: *${mname}* ainda não registrado, ${name}. Tomou e esqueceu?`,
          `Passou 30min, ${name}! *${mname}* 💊 ainda não foi marcado. Já tomou?`,
          `${name}, o Lumeon ainda não sabe que você tomou *${mname}* 💊 Conta pra ele!`,
          `💊 *${mname}* ainda aparece como pendente (30min), ${name}. Tomou? Marca lá!`,
          `${name}, *${mname}* 💊 aguarda você. Tomou e esqueceu de marcar, né? 😄`,
          `💊 ${name}, não pula *${mname}*! Se já tomou há 30min, registra. Se não, tome agora!`,
          `${name}, saúde em dia! *${mname}* 💊 pendente há 30min. Já cuidou disso?`,
          `💊 Oi ${name}! *${mname}* ainda sem registro. Faz 30min — tomou?`,
          `${name}, lembretinho: *${mname}* 💊 +30min e sem confirmação. Marca lá!`,
          `💊 ${name}, *${mname}* continua na lista (30min). Tomou? Dá um toque no app!`,
          `Lembrete de 30min: *${mname}* 💊 pendente, ${name}. Já tomou?`,
        ]);
      } else if (offset <= 60) {
        fbody = pick(schedule.userId, [
          `${name}, já faz 1 hora e *${mname}* continua sem registro. Tomou? 💊`,
          `💊 ${name}, 1 hora depois e *${mname}* ainda pendente. Não pula esse remédio!`,
          `Ei ${name}! Já passou 1 hora do horário de *${mname}* 💊 Já tomou?`,
          `${name}, 1 hora de follow-up: *${mname}* 💊 ainda não foi marcado. Tudo ok?`,
          `💊 Uma hora se passou, ${name}. *${mname}* ainda aparece como pendente.`,
          `${name}, *${mname}* 💊 sem confirmação há 1 hora. Tomou e esqueceu de registrar?`,
          `💊 ${name}, já são 60min desde o horário de *${mname}*. Tomou?`,
          `Atenção ${name}: *${mname}* 💊 pendente há 1 hora. Toma agora se ainda não tomou!`,
          `${name}, *${mname}* 💊 esperando confirmação há 1 hora. Marca lá no app!`,
          `💊 1 hora depois: *${mname}* ainda na lista, ${name}. Ja resolveu?`,
          `${name}, saúde não espera! *${mname}* 💊 pendente há 1h. Cuida disso!`,
          `💊 ${name}, *${mname}* completou 1 hora sem registro. Tomou? Registra!`,
          `Faz 1 hora, ${name}! *${mname}* 💊 ainda sem marcação. Vai lá!`,
          `💊 Follow-up de 1h: *${mname}* aguarda você, ${name}. Já tomou?`,
          `${name}, 60 minutinhos depois e *${mname}* 💊 ainda pendente. Tudo bem?`,
          `💊 ${name}, *${mname}* está na lista há 1 hora. Tomou e esqueceu de marcar?`,
          `Oi ${name}! 1h do horário de *${mname}* 💊 Já cuidou disso?`,
          `${name}, *${mname}* 💊 +1h sem confirmação. Marca no Lumeon!`,
          `💊 ${name}, 1 hora se foi e *${mname}* ainda pendente. Registra ou tome agora!`,
          `Lembrete de 1h: *${mname}* 💊 ainda sem registro, ${name}. Já resolveu?`,
        ]);
      } else {
        fbody = pick(schedule.userId, [
          `${name}, última chamada! Já faz 1h30 e *${mname}* ainda não foi marcado 💊⚠️`,
          `💊⚠️ ${name}, 1h30 depois e *${mname}* continua pendente. Tome agora se ainda não tomou!`,
          `${name}! Faz 1h30 do horário de *${mname}* 💊 Não deixa mais pra depois!`,
          `⚠️ ${name}, *${mname}* 💊 pendente há 1h30. Última chance antes que o dia passe!`,
          `💊 ${name}, 90 minutos e *${mname}* ainda sem registro. Resolveu isso?`,
          `${name}, *${mname}* 💊 aguarda há 1h30. Se ainda não tomou, tome agora!`,
          `⚠️ Última chamada, ${name}! *${mname}* 💊 já completou 1h30 sem confirmação.`,
          `💊 ${name}, 1h30 se passou. *${mname}* ainda na lista — tomou ou não?`,
          `${name}, *${mname}* 💊 pendente há 1h30. Não pula esse remédio!`,
          `💊⚠️ ${name}, alerta final: *${mname}* sem registro por 1h30. Toma agora!`,
          `Ei ${name}, faz 1h30! *${mname}* 💊 ainda esperando. Não vai esquecer, né?`,
          `💊 ${name}, *${mname}* completa 1h30 sem marcação. Última chamada!`,
          `⚠️ ${name}, 90min e *${mname}* 💊 ainda pendente. Cuide da sua saúde!`,
          `${name}, ${name}! 1h30 de *${mname}* 💊 sem registro. Vai lá agora!`,
          `💊 Final de linha, ${name}. *${mname}* sem confirmação por 1h30. Tomou?`,
          `⚠️ ${name}, *${mname}* 💊 está pendente há mais de 1 hora e meia. Resolve!`,
          `💊 ${name}, última chamada mesmo: *${mname}* 1h30 sem registro. Hoje ainda dá!`,
          `${name}, não ignora! *${mname}* 💊 pendente há 90min ⚠️`,
          `💊⚠️ 1h30 depois, ${name}. *${mname}* ainda na lista. Toma agora se não tomou!`,
          `Alerta máximo, ${name}: *${mname}* 💊 pendente por 1h30. Cuida disso! ⚠️`,
        ]);
      }
      return { title: "Remédio Pendente 💊", body: fbody };
    }

    default:
      return null;
  }
}

// ─── Cleanup ────────────────────────────────────────────

export async function cleanupOldData() {
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const ninetyDaysAgo = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);

  await prisma.notificationSchedule.deleteMany({
    where: { processed: true, createdAt: { lt: sevenDaysAgo } },
  });

  await prisma.notificationLog.deleteMany({
    where: { createdAt: { lt: ninetyDaysAgo } },
  });

  // Cleanup old Lu conversation history
  await cleanupOldMessages();
}

// ─── Inactivity pause ──────────────────────────────────

const INACTIVITY_DAYS = 7;

export async function pauseInactiveUsers() {
  try {
    const cutoff = new Date(Date.now() - INACTIVITY_DAYS * 24 * 60 * 60 * 1000);

    // Inactivos pagando que ainda não foram pausados. Removido o filtro de
    // WhatsApp do WHERE porque agora notificamos via push também — sendUserChannels
    // decide canal por user (e silencia se nenhum canal estiver disponível).
    const inactiveSettings = await prisma.settings.findMany({
      where: {
        notifPausedReason: null,
        user: {
          planStatus: { in: ["active", "trialing"] },
          lastSeenAt: { lt: cutoff },
        },
      },
      select: {
        userId: true,
        whatsappPhone: true,
        user: { select: { name: true, email: true, lastSeenAt: true } },
      },
    });

    if (inactiveSettings.length === 0) return;

    console.log(`[inactivity] Found ${inactiveSettings.length} inactive users to pause`);

    for (const s of inactiveSettings) {
      try {
        // Pause notifications
        await prisma.settings.update({
          where: { userId: s.userId },
          data: { notifPausedReason: "inactivity" },
        });

        // Aviso final de pausa — push se tem app, WhatsApp se não.
        const firstName = s.user.name?.split(" ")[0] || "Oi";
        const msg = `${firstName}, percebi que você não apareceu no Lumeon nos últimos dias. Pausei suas notificações pra não ficar te incomodando. 😊\n\nQuando quiser voltar, é só abrir o app que reativo tudo pra você! Seus dados e progresso estão salvos. 💜\n\nhttps://lumeonapp.com/dash`;

        await sendUserChannels({
          userId: s.userId,
          title: "Notificações pausadas",
          body: msg,
          data: { actionUrl: "/dash", category: "inactivity_pause" },
          mode: "prefer-push",
        });

        console.log(`[inactivity] Paused ${s.user.name} (${s.user.email}) — last seen ${s.user.lastSeenAt?.toISOString().slice(0, 10)}`);
      } catch (err) {
        console.error(`[inactivity] Error pausing ${s.user.email}:`, err);
      }
    }
  } catch (err) {
    console.error("[inactivity] Fatal error:", err);
  }
}
