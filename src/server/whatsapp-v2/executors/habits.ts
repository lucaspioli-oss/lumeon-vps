/**
 * Executores de hábitos e dia: manage_habit (create/complete/uncomplete/edit/
 * delete) e manage_day (checkin/checkout/undo). Espelha o legado, resolvendo a
 * referência por ID (memória/snapshot) antes do fuzzy por nome.
 */

import { calculateLevel } from "@/lib/levels";
import { logAudit } from "@/lib/audit";
import type { BotContext, Executor, ExecResult, RecentEntity } from "../types";
import { prisma, REWARDS, awardXp, xpSuffix, asStr, isYmd, entity, dryId, findBestMatch } from "./shared";

async function reverseXp(userId: string, xp: number, coins: number, detail: string, dryRun: boolean): Promise<void> {
  if (dryRun || xp <= 0) return;
  const stats = await prisma.userStats.findUnique({ where: { userId } });
  if (!stats) return;
  const newXp = Math.max(0, stats.totalXp - xp);
  const { level, title } = calculateLevel(newXp);
  await prisma.userStats.update({ where: { userId }, data: { totalXp: newXp, totalCoins: Math.max(0, stats.totalCoins - coins), level, title } });
  logAudit({ userId, action: "xp_lose", amount: -xp, field: "totalXp", before: stats.totalXp, after: newXp, source: "whatsapp-v2", detail }).catch(() => {});
}

const GENERIC_MED = /^(rem[eé]dio|remedios|rem[eé]dios|medicina|medicamentos?|medicacao|medicação|comprimido|vitamina)$/i;

/** Resolve um hábito a partir dos args + memória. */
async function resolveHabit(ctx: BotContext, habitName: string | undefined) {
  const habits = await prisma.habit.findMany({ where: { userId: ctx.userId }, select: { id: true, name: true, icon: true, category: true, dailyFrequency: true } });
  if (!habitName) {
    // tenta memória (último hábito tocado)
    const recent = [...ctx.recentActions].reverse().find((e) => e.kind === "habit" || e.kind === "habit_completion");
    if (recent) { const h = habits.find((x) => x.id === recent.id); if (h) return { habit: h, habits }; }
    return { habit: null, habits };
  }
  const m = findBestMatch(habits.map((h) => ({ id: h.id, name: h.name })), habitName);
  return { habit: m ? habits.find((h) => h.id === m.id) ?? null : null, habits };
}

async function ensureCheckin(userId: string, today: string, dryRun: boolean): Promise<boolean> {
  const day = await prisma.day.findFirst({ where: { userId, date: today, status: "active" } });
  if (day) return false;
  if (!dryRun) {
    const existing = await prisma.day.findFirst({ where: { userId, date: today } });
    if (existing) await prisma.day.update({ where: { id: existing.id }, data: { checkInAt: new Date(), status: "active" } });
    else await prisma.day.create({ data: { userId, date: today, checkInAt: new Date(), status: "active" } });
  }
  return true;
}

export const manage_habit: Executor = async (args, ctx, { dryRun }): Promise<ExecResult> => {
  const op = asStr(args.op);
  const date = isYmd(args.date) ? (args.date as string) : ctx.today;
  const isToday = date === ctx.today;

  // ── CREATE ─────────────────────────────────────────────
  if (op === "create") {
    const name = (asStr(args.name) || asStr(args.habitName) || "").trim();
    if (!name) return { reply: "Qual hábito você quer criar?", mutated: false };
    const existing = await prisma.habit.findMany({ where: { userId: ctx.userId }, select: { id: true, name: true, icon: true } });
    const dup = findBestMatch(existing.map((h) => ({ id: h.id, name: h.name })), name);
    if (dup) {
      const h = existing.find((x) => x.id === dup.id)!;
      return { reply: `Você já tem o hábito "${h.icon} ${h.name}". Quer criar outro igual? Responda *sim, cria igual*.`, mutated: false, awaitingConfirmation: true };
    }
    const category = asStr(args.category) || "general";
    const icon = asStr(args.icon) || (category === "medicine" ? "💊" : "🎯");
    let habitId = dryId("habit");
    if (!dryRun) {
      const last = await prisma.habit.findFirst({ where: { userId: ctx.userId }, orderBy: { position: "desc" }, select: { position: true } });
      const created = await prisma.habit.create({
        data: {
          name, icon, category,
          monthlyGoal: Number(args.monthlyGoal) || 30,
          dailyFrequency: Number(args.dailyFrequency) || 1,
          time: asStr(args.time) || (category === "medicine" ? "08:00" : null),
          position: (last?.position ?? -1) + 1, userId: ctx.userId,
        }, select: { id: true },
      });
      habitId = created.id;
    }
    return { reply: `Hábito "${name}" ${icon} criado! 🎯`, mutated: !dryRun, entities: [entity("habit", habitId, name, "created", ctx.today, { category })] };
  }

  const habitName = asStr(args.habitName) || asStr(args.name);

  // ── COMPLETE ─────────────────────────────────────────────
  if (op === "complete") {
    const { habit, habits } = await resolveHabit(ctx, habitName);
    if (!habit) {
      // fallback remédios genéricos
      if (habitName && GENERIC_MED.test(habitName)) {
        const meds = habits.filter((h) => h.category === "medicine");
        if (meds.length) {
          const marked: string[] = [];
          let totXp = 0, totCoins = 0;
          for (const med of meds) {
            const ex = await prisma.completion.findFirst({ where: { habitId: med.id, date, userId: ctx.userId } });
            const freq = med.dailyFrequency ?? 1;
            if (ex && ex.count >= freq) continue;
            if (!dryRun) { if (ex) await prisma.completion.update({ where: { id: ex.id }, data: { count: { increment: 1 } } }); else await prisma.completion.create({ data: { habitId: med.id, date, count: 1, userId: ctx.userId } }); }
            const r = await awardXp(ctx.userId, { baseXp: REWARDS.HABIT_COMPLETE.xp, baseCoins: REWARDS.HABIT_COMPLETE.coins, detail: `Remédio: ${med.name}`, useMultiplier: true, dryRun });
            marked.push(med.name); totXp += r.xp; totCoins += r.coins;
          }
          if (!marked.length) return { reply: "Todos os remédios já estavam marcados hoje! ✅", mutated: false };
          return { reply: `Remédios marcados: ${marked.join(", ")} 💊✅${xpSuffix(totXp, totCoins)}`, mutated: !dryRun, entities: meds.map((m) => entity("habit_completion", m.id, m.name, "completed", ctx.today, { date })) };
        }
      }
      const avail = habits.map((h) => h.name).join(", ");
      return { reply: `Não encontrei um hábito chamado "${habitName}". Seus hábitos: ${avail || "nenhum"}`, mutated: false };
    }
    const freq = habit.dailyFrequency ?? 1;
    let autoCheckin = false;
    if (habit.category !== "medicine" && isToday) autoCheckin = await ensureCheckin(ctx.userId, ctx.today, dryRun);
    const existing = await prisma.completion.findFirst({ where: { habitId: habit.id, date, userId: ctx.userId } });
    if (existing && existing.count >= freq) return { reply: `O hábito "${habit.name}" já está completo${isToday ? " hoje" : ` (${date})`}! ✅`, mutated: false };
    if (!dryRun) { if (existing) await prisma.completion.update({ where: { id: existing.id }, data: { count: { increment: 1 } } }); else await prisma.completion.create({ data: { habitId: habit.id, date, count: 1, userId: ctx.userId } }); }
    const { xp, coins } = await awardXp(ctx.userId, { baseXp: REWARDS.HABIT_COMPLETE.xp, baseCoins: REWARDS.HABIT_COMPLETE.coins, detail: `Hábito: ${habit.name}`, useMultiplier: true, dryRun });
    const count = (existing?.count ?? 0) + 1;
    const prefix = autoCheckin ? "Check-in automático! ☀️\n" : "";
    const suffix = isToday ? "" : ` (${date})`;
    const reply = count >= freq ? `${prefix}Hábito "${habit.name}" completo${suffix}! ✅${xpSuffix(xp, coins)}` : `${prefix}Hábito "${habit.name}": ${count}/${freq}${suffix} ✅${xpSuffix(xp, 0)}`;
    return { reply, mutated: !dryRun, entities: [entity("habit_completion", habit.id, habit.name, "completed", ctx.today, { date, xp, coins })] };
  }

  // ── UNCOMPLETE ─────────────────────────────────────────────
  if (op === "uncomplete") {
    const { habit } = await resolveHabit(ctx, habitName);
    if (!habit) return { reply: `Não encontrei um hábito chamado "${habitName}".`, mutated: false };
    const comp = await prisma.completion.findFirst({ where: { habitId: habit.id, date, userId: ctx.userId } });
    if (!comp) return { reply: `O hábito "${habit.name}" não está marcado${isToday ? " hoje" : ` (${date})`}.`, mutated: false };
    if (!dryRun) {
      if ((habit.dailyFrequency ?? 1) > 1 && comp.count > 1) await prisma.completion.update({ where: { id: comp.id }, data: { count: { decrement: 1 } } });
      else await prisma.completion.delete({ where: { id: comp.id } });
    }
    await reverseXp(ctx.userId, REWARDS.HABIT_COMPLETE.xp, REWARDS.HABIT_COMPLETE.coins, `Undo hábito: ${habit.name}`, dryRun);
    return { reply: `Hábito "${habit.name}" desmarcado${isToday ? "" : ` (${date})`}! ↩️`, mutated: !dryRun, entities: [entity("habit_completion", habit.id, habit.name, "uncompleted", ctx.today, { date })] };
  }

  // ── EDIT ─────────────────────────────────────────────
  if (op === "edit") {
    const { habit } = await resolveHabit(ctx, habitName);
    if (!habit) return { reply: `Não encontrei um hábito chamado "${habitName}".`, mutated: false };
    const data: Record<string, unknown> = {};
    if (asStr(args.name)) data.name = asStr(args.name);
    if (asStr(args.icon)) data.icon = asStr(args.icon);
    if (args.dailyFrequency) data.dailyFrequency = Number(args.dailyFrequency);
    if (args.monthlyGoal) data.monthlyGoal = Number(args.monthlyGoal);
    if (args.time !== undefined && args.time !== null) data.time = asStr(args.time);
    if (asStr(args.category)) data.category = asStr(args.category);
    if (!Object.keys(data).length) return { reply: `Pra editar "${habit.name}", me diz o que mudar.`, mutated: false };
    if (!dryRun) await prisma.habit.update({ where: { id: habit.id }, data });
    return { reply: `Hábito "${habit.name}" atualizado! ✏️`, mutated: !dryRun, entities: [entity("habit", habit.id, (data.name as string) || habit.name, "updated", ctx.today)] };
  }

  // ── DELETE ─────────────────────────────────────────────
  if (op === "delete") {
    const { habit } = await resolveHabit(ctx, habitName);
    if (!habit) return { reply: `Não encontrei um hábito chamado "${habitName}".`, mutated: false };
    if (!dryRun) await prisma.habit.delete({ where: { id: habit.id } });
    return { reply: `Hábito "${habit.name}" excluído! 🗑️`, mutated: !dryRun, entities: [entity("habit", habit.id, habit.name, "deleted", ctx.today)] };
  }

  return { reply: "Não entendi o que fazer com o hábito.", mutated: false };
};

export const manage_day: Executor = async (args, ctx, { dryRun }): Promise<ExecResult> => {
  const op = asStr(args.op);

  if (op === "checkin") {
    const active = await prisma.day.findFirst({ where: { userId: ctx.userId, status: "active" } });
    if (active && active.date === ctx.today) return { reply: "Você já fez check-in hoje! ☀️", mutated: false };
    await ensureCheckin(ctx.userId, ctx.today, dryRun);
    return { reply: "Check-in feito! Bom dia e bora produzir! ☀️✅", mutated: !dryRun, entities: [entity("day", dryId("day"), ctx.today, "created", ctx.today)] };
  }

  if (op === "checkout") {
    const active = await prisma.day.findFirst({ where: { userId: ctx.userId, status: "active" } });
    if (!active) return { reply: "Você não tem um dia ativo. Faça check-in primeiro! ⚠️", mutated: false };
    const [habits, comps, stats] = await Promise.all([
      prisma.habit.findMany({ where: { userId: ctx.userId } }),
      prisma.completion.findMany({ where: { userId: ctx.userId, date: active.date } }),
      prisma.userStats.findFirst({ where: { userId: ctx.userId } }),
    ]);
    const done = habits.filter((h) => (comps.find((c) => c.habitId === h.id)?.count ?? 0) >= (h.dailyFrequency ?? 1)).length;
    const all = habits.length > 0 && done === habits.length;
    if (!dryRun) await prisma.day.update({ where: { id: active.id }, data: { checkOutAt: new Date(), status: "completed" } });
    let bonus = "";
    if (all && stats) { const r = await awardXp(ctx.userId, { baseXp: REWARDS.ALL_HABITS_BONUS.xp, baseCoins: REWARDS.ALL_HABITS_BONUS.coins, detail: "Checkout: todos hábitos", useMultiplier: true, dryRun }); bonus = `\n🎉 Todos os hábitos completos!${xpSuffix(r.xp, r.coins)}`; }
    return { reply: `Check-out feito! 🌙\n📊 Hábitos: ${done}/${habits.length}${bonus}`, mutated: !dryRun, entities: [entity("day", active.id, ctx.today, "updated", ctx.today)] };
  }

  if (op === "undo_checkin") {
    const active = await prisma.day.findFirst({ where: { userId: ctx.userId, status: "active", date: ctx.today } });
    if (!active) return { reply: "Não há check-in de hoje pra desfazer.", mutated: false };
    if (!dryRun) await prisma.day.update({ where: { id: active.id }, data: { status: "pending", checkInAt: null } });
    return { reply: "Check-in desfeito. ↩️", mutated: !dryRun };
  }

  if (op === "undo_checkout") {
    const day = await prisma.day.findFirst({ where: { userId: ctx.userId, status: "completed", date: ctx.today } });
    if (!day) return { reply: "Não há check-out de hoje pra desfazer.", mutated: false };
    if (!dryRun) await prisma.day.update({ where: { id: day.id }, data: { status: "active", checkOutAt: null } });
    return { reply: "Check-out desfeito, dia reativado. ↩️", mutated: !dryRun };
  }

  return { reply: "Não entendi a ação do dia.", mutated: false };
};
