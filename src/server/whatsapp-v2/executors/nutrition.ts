/**
 * Executores de nutrição: log_meal, manage_meal, log_water.
 * Espelha execMeal/execEditMeal/execDeleteMeal/execWater do legado, com uma
 * melhoria: reestima macros sempre que há descrição (respeitando valores
 * explícitos do usuário), para nunca PERDER a info nutricional (bug do whey).
 */

import { estimateFromText } from "@/server/meals/estimateFromText";
import { WATER_GOAL_ML } from "@/lib/constants";
import type { Executor, ExecResult } from "../types";
import { mealTypeLabel } from "../labels";
import { prisma, REWARDS, awardXp, xpSuffix, toNum, asStr, isYmd, entity, dryId, findBestMatch } from "./shared";

const MEAL_CAP = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function intOrNull(v: unknown): number | null {
  const n = toNum(v);
  return n !== null && n > 0 ? Math.round(n) : null;
}
function floatOrNull(v: unknown): number | null {
  const n = toNum(v);
  return n !== null && n > 0 ? Math.round(n * 10) / 10 : null;
}

export const log_meal: Executor = async (args, ctx, { dryRun }) => {
  const date = isYmd(args.date) ? (args.date as string) : ctx.today;
  const mealType = (asStr(args.mealType) as string) || "snack";
  const description = asStr(args.description) || "";
  let quality = (asStr(args.quality) as string) || "ok";

  // Macros explícitos do usuário (autoritativos).
  let caloriesKcal = intOrNull(args.caloriesKcal);
  let proteinG = floatOrNull(args.proteinG);
  let carbsG = floatOrNull(args.carbsG);
  let fatG = floatOrNull(args.fatG);
  let items: Array<{ name: string; portion: string | null; caloriesKcal: number | null; proteinG: number | null; carbsG: number | null; fatG: number | null }> = [];
  // "text" é o vocabulário que app e web entendem ("photo" | "text" | "barcode"
  // | "manual" | "meal_plan" | "label"). Um valor fora dessa lista quebra a
  // desserialização no cliente e derruba a aba de refeições inteira.
  let estimateSource: string | null = caloriesKcal !== null ? "text" : null;

  // Reestima sempre que há descrição com substância — preenchendo o que falta,
  // sem sobrescrever os valores que o usuário deu explicitamente.
  if (description.length > 3) {
    try {
      const { result } = await estimateFromText(description);
      if (caloriesKcal === null && result.totals.caloriesKcal > 0) caloriesKcal = result.totals.caloriesKcal;
      if (proteinG === null && result.totals.macros.proteinG > 0) proteinG = result.totals.macros.proteinG;
      if (carbsG === null && result.totals.macros.carbsG > 0) carbsG = result.totals.macros.carbsG;
      if (fatG === null && result.totals.macros.fatG > 0) fatG = result.totals.macros.fatG;
      if (result.items.length > 0) {
        items = result.items.map((it) => ({
          name: it.name,
          portion: it.estimatedPortion || null,
          caloriesKcal: intOrNull(it.caloriesKcal),
          proteinG: floatOrNull(it.macros?.proteinG),
          carbsG: floatOrNull(it.macros?.carbsG),
          fatG: floatOrNull(it.macros?.fatG),
        }));
      }
      if (!args.quality) quality = result.suggestedQuality;
      estimateSource = "text";
    } catch (err) {
      console.error("[wa-v2] estimateFromText falhou, mantendo macros do classificador:", err instanceof Error ? err.message : err);
    }
  }

  let mealId = dryId(mealType);
  if (!dryRun) {
    try {
      const created = await prisma.meal.create({
        data: {
          date, type: mealType, quality, note: description || null, userId: ctx.userId,
          caloriesKcal, proteinG, carbsG, fatG, estimateSource,
          items: items.length ? { create: items } : undefined,
        },
        select: { id: true },
      });
      mealId = created.id;
    } catch (err: unknown) {
      if (err && typeof err === "object" && "code" in err && (err as { code: string }).code === "P2002") {
        const label = mealTypeLabel(ctx.lang, mealType);
        return { reply: `Você já registrou ${label} hoje! ⚠️\nPara mudar, diga "edita meu ${label}".`, mutated: false };
      }
      throw err;
    }
  }

  const { xp } = await awardXp(ctx.userId, { baseXp: REWARDS.MEAL_REGISTER.xp, baseCoins: REWARDS.MEAL_REGISTER.coins, detail: `Refeição: ${mealType}`, dryRun });

  let reply = `${MEAL_CAP(mealTypeLabel(ctx.lang, mealType))} registrado! 🍽️`;
  if (caloriesKcal !== null) {
    const parts = [`${caloriesKcal} kcal`];
    if (proteinG !== null) parts.push(`${proteinG}g prot`);
    if (carbsG !== null) parts.push(`${carbsG}g carb`);
    if (fatG !== null) parts.push(`${fatG}g gord`);
    reply += `\n📊 ${parts.join(" · ")}`;
  }
  reply += xpSuffix(xp, 0);

  return {
    reply,
    mutated: !dryRun,
    entities: [entity("meal", mealId, description || mealType, "logged", ctx.today, { mealType, date, caloriesKcal, proteinG })],
  };
};

export const manage_meal: Executor = async (args, ctx, { dryRun }) => {
  const op = asStr(args.op);
  const mealType = asStr(args.mealType);
  if (!mealType) return { reply: "Qual refeição? (café da manhã, almoço, jantar ou lanche)", mutated: false };
  const label = mealTypeLabel(ctx.lang, mealType);

  const existing = await prisma.meal.findFirst({ where: { userId: ctx.userId, date: ctx.today, type: mealType }, select: { id: true } });
  if (!existing) return { reply: `Não encontrei ${label} registrado hoje.`, mutated: false };

  if (op === "delete") {
    if (!dryRun) await prisma.meal.delete({ where: { id: existing.id } });
    return { reply: `${MEAL_CAP(label)} removido! ✅`, mutated: !dryRun, entities: [entity("meal", existing.id, label, "deleted", ctx.today, { mealType })] };
  }

  // edit
  const description = asStr(args.description);
  const quality = asStr(args.quality);
  if (!description && !quality) return { reply: "O que você quer mudar nessa refeição?", mutated: false };
  if (!dryRun) {
    await prisma.meal.update({
      where: { id: existing.id },
      data: { ...(description ? { note: description } : {}), ...(quality ? { quality } : {}) },
    });
  }
  return { reply: `${MEAL_CAP(label)} atualizado! ✅`, mutated: !dryRun, entities: [entity("meal", existing.id, description || label, "updated", ctx.today, { mealType })] };
};

export const log_water: Executor = async (args, ctx, { dryRun }) => {
  const op = asStr(args.op) || "add";
  const ml = intOrNull(args.milliliters) ?? 250;
  const goal = ctx.snapshot.waterToday?.goalMl ?? WATER_GOAL_ML;
  const existing = await prisma.waterIntake.findFirst({ where: { userId: ctx.userId, date: ctx.today } });
  const prev = existing?.milliliters ?? 0;

  if (op === "remove") {
    const next = Math.max(0, prev - ml);
    if (!dryRun) {
      if (existing) await prisma.waterIntake.update({ where: { id: existing.id }, data: { milliliters: next, goalReached: next >= goal } });
    }
    return { reply: `Removi ${ml}ml. Total: ${next}/${goal}ml 💧`, mutated: !dryRun, entities: [entity("water", existing?.id ?? dryId("water"), "água", "updated", ctx.today)] };
  }

  const next = prev + ml;
  const reachedNow = next >= goal && prev < goal;
  let waterId = existing?.id ?? dryId("water");
  if (!dryRun) {
    if (existing) {
      await prisma.waterIntake.update({ where: { id: existing.id }, data: { milliliters: next, goalReached: next >= goal } });
    } else {
      const created = await prisma.waterIntake.create({ data: { userId: ctx.userId, date: ctx.today, milliliters: next, goalReached: next >= goal }, select: { id: true } });
      waterId = created.id;
    }
  }
  const glass = await awardXp(ctx.userId, { baseXp: REWARDS.WATER_GLASS.xp, baseCoins: REWARDS.WATER_GLASS.coins, detail: "Água", dryRun });
  let bonus = { xp: 0, coins: 0 };
  if (reachedNow) bonus = await awardXp(ctx.userId, { baseXp: REWARDS.WATER_GOAL_REACHED.xp, baseCoins: REWARDS.WATER_GOAL_REACHED.coins, detail: "Meta de água", dryRun });
  const reply = `Água registrada! 💧 ${next}/${goal}ml${reachedNow ? " 🎉 meta batida!" : ""}${xpSuffix(glass.xp + bonus.xp, glass.coins + bonus.coins)}`;
  return { reply, mutated: !dryRun, entities: [entity("water", waterId, "água", "logged", ctx.today, { ml })] };
};
