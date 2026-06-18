/**
 * Executores de agenda: manage_event e manage_reminder.
 * Observação: a sincronização com Google Calendar do legado é deixada de fora
 * do executor v2 (integração lateral) — pode ser plugada depois sem afetar a
 * classificação. Em dry-run nada é gravado nem sincronizado.
 */

import type { Executor } from "../types";
import { prisma, REWARDS, awardXp, xpSuffix, asStr, isYmd, toNum, entity, dryId, findBestMatch } from "./shared";

function addOneHour(hhmm: string): string {
  const [h, m] = hhmm.split(":").map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return hhmm;
  return `${String((h + 1) % 24).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export const manage_event: Executor = async (args, ctx, { dryRun }) => {
  const op = asStr(args.op);

  if (op === "create") {
    const title = asStr(args.title) || asStr(args.eventTitle);
    const startDate = isYmd(args.startDate) ? (args.startDate as string) : undefined;
    const missing: string[] = [];
    if (!title) missing.push("o nome do evento");
    if (!startDate) missing.push("a data");
    if (missing.length) return { reply: `Para criar o evento, preciso de ${missing.join(" e ")}.`, mutated: false };
    const startTime = asStr(args.startTime);
    const isAllDay = args.allDay === true || !startTime;
    const st = isAllDay ? "00:00" : (startTime as string);
    const et = isAllDay ? "23:59" : (asStr(args.endTime) || addOneHour(st));
    const recurrence = asStr(args.recurrence) || null;
    const weekdays = recurrence === "weekly" ? asStr(args.weekdays) || null : null;
    let id = dryId("event");
    if (!dryRun) {
      const created = await prisma.event.create({
        data: {
          title: title!, description: null, startDate: startDate!, startTime: st, endDate: startDate!, endTime: et,
          allDay: isAllDay, color: "#8B5CF6", category: (asStr(args.category) as string) || "pessoal", recurrence, weekdays, userId: ctx.userId,
        }, select: { id: true },
      });
      id = created.id;
    }
    const recLabel = recurrence === "weekly" ? " (semanal)" : recurrence === "daily" ? " (diário)" : recurrence === "monthly" ? " (mensal)" : recurrence === "biweekly" ? " (quinzenal)" : "";
    const reply = isAllDay
      ? `Evento "${title}" criado${recLabel} (dia inteiro)! 📅 ${startDate}`
      : `Evento "${title}" criado${recLabel}! 📅 ${startDate} ${st}-${et}`;
    return { reply, mutated: !dryRun, entities: [entity("event", id, title!, "created", ctx.today, { startDate })] };
  }

  const eventTitle = asStr(args.eventTitle) || asStr(args.title);
  const events = await prisma.event.findMany({ where: { userId: ctx.userId }, select: { id: true, title: true, startDate: true } });
  const m = eventTitle ? findBestMatch(events.map((e) => ({ id: e.id, name: e.title })), eventTitle) : null;
  const ev = m ? events.find((e) => e.id === m.id) : null;

  if (op === "delete") {
    if (!ev) return { reply: `Não encontrei o evento "${eventTitle}".`, mutated: false };
    if (!dryRun) await prisma.event.delete({ where: { id: ev.id } });
    return { reply: `Evento "${ev.title}" excluído! 🗑️`, mutated: !dryRun, entities: [entity("event", ev.id, ev.title, "deleted", ctx.today)] };
  }

  if (op === "edit") {
    if (!ev) return { reply: `Não encontrei o evento "${eventTitle}".`, mutated: false };
    const data: Record<string, unknown> = {};
    if (asStr(args.title) && asStr(args.title) !== eventTitle) data.title = asStr(args.title);
    if (isYmd(args.startDate)) { data.startDate = args.startDate; data.endDate = args.startDate; }
    if (asStr(args.startTime)) { data.startTime = asStr(args.startTime); data.allDay = false; data.endTime = asStr(args.endTime) || addOneHour(asStr(args.startTime)!); }
    if (asStr(args.recurrence)) data.recurrence = asStr(args.recurrence);
    if (!Object.keys(data).length) return { reply: `O que você quer mudar no evento "${ev.title}"?`, mutated: false };
    if (!dryRun) await prisma.event.update({ where: { id: ev.id }, data });
    return { reply: `Evento "${ev.title}" atualizado! ✏️`, mutated: !dryRun, entities: [entity("event", ev.id, (data.title as string) || ev.title, "updated", ctx.today)] };
  }

  return { reply: "Não entendi a ação do evento.", mutated: false };
};

export const manage_reminder: Executor = async (args, ctx, { dryRun }) => {
  const op = asStr(args.op);

  if (op === "create") {
    const title = asStr(args.title) || asStr(args.reminderTitle);
    if (!title) return { reply: "Qual lembrete você quer criar?", mutated: false };
    let id = dryId("reminder");
    if (!dryRun) {
      const created = await prisma.reminder.create({
        data: { title, note: asStr(args.note) || null, amount: toNum(args.amount), dueDate: isYmd(args.dueDate) ? (args.dueDate as string) : null, userId: ctx.userId, resolved: false },
        select: { id: true },
      });
      id = created.id;
    }
    const due = isYmd(args.dueDate) ? ` (vence ${args.dueDate})` : "";
    return { reply: `Lembrete "${title}" criado! 🔔${due}`, mutated: !dryRun, entities: [entity("reminder", id, title, "created", ctx.today, { dueDate: args.dueDate ?? null })] };
  }

  const reminderTitle = asStr(args.reminderTitle) || asStr(args.title);
  const reminders = await prisma.reminder.findMany({ where: { userId: ctx.userId, resolved: false, deletedAt: null }, select: { id: true, title: true } });
  const m = reminderTitle ? findBestMatch(reminders.map((r) => ({ id: r.id, name: r.title })), reminderTitle) : null;
  const rem = m ? reminders.find((r) => r.id === m.id) : null;

  if (op === "resolve") {
    if (!rem) return { reply: `Não encontrei o lembrete "${reminderTitle}".`, mutated: false };
    if (!dryRun) await prisma.reminder.update({ where: { id: rem.id }, data: { resolved: true, resolvedAt: new Date() } });
    const r = await awardXp(ctx.userId, { baseXp: REWARDS.REMINDER_RESOLVE.xp, baseCoins: REWARDS.REMINDER_RESOLVE.coins, detail: `Lembrete: ${rem.title}`, dryRun });
    return { reply: `Lembrete "${rem.title}" resolvido! ✅${xpSuffix(r.xp, r.coins)}`, mutated: !dryRun, entities: [entity("reminder", rem.id, rem.title, "updated", ctx.today)] };
  }

  if (op === "edit") {
    if (!rem) return { reply: `Não encontrei o lembrete "${reminderTitle}".`, mutated: false };
    const data: Record<string, unknown> = {};
    if (asStr(args.title) && asStr(args.title) !== reminderTitle) data.title = asStr(args.title);
    if (asStr(args.note)) data.note = asStr(args.note);
    if (toNum(args.amount) !== null) data.amount = toNum(args.amount);
    if (isYmd(args.dueDate)) data.dueDate = args.dueDate;
    if (!Object.keys(data).length) return { reply: `O que você quer mudar no lembrete "${rem.title}"?`, mutated: false };
    if (!dryRun) await prisma.reminder.update({ where: { id: rem.id }, data });
    return { reply: `Lembrete "${rem.title}" atualizado! ✏️`, mutated: !dryRun, entities: [entity("reminder", rem.id, (data.title as string) || rem.title, "updated", ctx.today)] };
  }

  if (op === "delete") {
    if (!rem) return { reply: `Não encontrei o lembrete "${reminderTitle}".`, mutated: false };
    if (!dryRun) await prisma.reminder.update({ where: { id: rem.id }, data: { deletedAt: new Date() } });
    return { reply: `Lembrete "${rem.title}" excluído! 🗑️`, mutated: !dryRun, entities: [entity("reminder", rem.id, rem.title, "deleted", ctx.today)] };
  }

  return { reply: "Não entendi a ação do lembrete.", mutated: false };
};
