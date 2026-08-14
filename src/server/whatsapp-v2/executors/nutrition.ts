/**
 * Executores de nutrição: log_meal, manage_meal, log_water.
 * Espelha execMeal/execEditMeal/execDeleteMeal/execWater do legado, com uma
 * melhoria: reestima macros sempre que há descrição (respeitando valores
 * explícitos do usuário), para nunca PERDER a info nutricional (bug do whey).
 */

import {
  expandCompositeInputs,
  mentionsNutrientQuantity,
  parseQuantity,
  resolveMealItems,
  type MealItemInput,
  type ResolvedMealItem,
} from "@/server/meals/resolveMealItems";
import { WATER_GOAL_ML } from "@/lib/constants";
import type { Locale } from "@/i18n/config";
import type { Executor, ExecResult, Lang } from "../types";
import { mealTypeLabel } from "../labels";
import { prisma, REWARDS, awardXp, xpSuffix, toNum, asStr, isYmd, entity, dryId, findBestMatch } from "./shared";

const MEAL_CAP = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function localeOf(lang: Lang): Locale {
  return lang === "en" ? "en" : lang === "es" ? "es" : "pt-BR";
}

/** 📇 = veio da tabela do usuário; 🤖 = estimado por IA. */
function originIcon(origin: ResolvedMealItem["origin"]): string {
  return origin === "ai" ? "🤖" : "📇";
}

/**
 * Descrição sem alimento identificável ("registra meu almoço", "jantei").
 * Nesses casos não há o que resolver nem estimar — grava a refeição sem macros
 * em vez de inventar uma porção.
 */
const GENERIC_MEAL =
  /^(caf[eé]( da manh[aã])?|almo[cç]o|jantar|lanche|refei[cç][aã]o|comida|almocei|jantei|breakfast|lunch|dinner|snack|meal|desayuno|almuerzo|cena|merienda)$/i;

function intOrNull(v: unknown): number | null {
  const n = toNum(v);
  return n !== null && n > 0 ? Math.round(n) : null;
}

export const log_meal: Executor = async (args, ctx, { dryRun }) => {
  const date = isYmd(args.date) ? (args.date as string) : ctx.today;
  const mealType = (asStr(args.mealType) as string) || "snack";
  const description = asStr(args.description) || "";
  let quality = (asStr(args.quality) as string) || "ok";

  // Um item por alimento citado. Sem itens estruturados, a descrição inteira
  // vira um item — a não ser que seja genérica ("registra meu almoço").
  const rawItems = Array.isArray(args.items) ? (args.items as Array<Record<string, unknown>>) : [];
  const inputs: MealItemInput[] = rawItems
    .map((it) => ({ name: asStr(it.name) ?? "", quantity: toNum(it.quantity), unit: asStr(it.unit) ?? null }))
    .filter((it) => it.name.length > 0);
  if (inputs.length === 0 && description.length > 2 && !GENERIC_MEAL.test(description.trim())) {
    inputs.push({ name: description });
  }
  // O planejador às vezes devolve o item sem quantity ("torrada Bauducco") mesmo
  // com o peso dito na frase. Com um único item, a quantidade da descrição é
  // dele — recupera aqui em vez de cair na porção padrão.
  // Ressalva: descrição que é LISTA ("5 medalhões…, 30g de creme…") tem uma
  // quantidade por alimento; herdar a primeira grudaria "5" no item errado e
  // ainda bloquearia o desmembramento, que só age em item sem quantidade.
  const listedDescription = expandCompositeInputs([{ name: description }]).length > 1;
  if (inputs.length === 1 && description && !listedDescription) {
    if (mentionsNutrientQuantity(description) && !mentionsNutrientQuantity(inputs[0].name)) {
      // "hydro protein de 20g de proteína": o planejador manda só "hydro protein"
      // e a âncora nutricional fica na descrição. Sem ela, o item casaria com um
      // whey qualquer da base e viria escalado na porção do rótulo (100g).
      inputs[0] = { name: description, quantity: null, unit: null };
    } else if (inputs[0].quantity == null) {
      const fromDescription = parseQuantity(description);
      if (fromDescription.qty !== null) {
        inputs[0] = { ...inputs[0], quantity: fromDescription.qty, unit: inputs[0].unit ?? fromDescription.unit };
      }
    }
  }

  // Resolve cada item na biblioteca do usuário (tabela própria, código de barras,
  // catálogo) e só estima por IA o que não for encontrado.
  let items: ResolvedMealItem[] = [];
  let caloriesKcal: number | null = null;
  let proteinG: number | null = null;
  let carbsG: number | null = null;
  let fatG: number | null = null;
  // "text" é o vocabulário que app e web entendem ("photo" | "text" | "barcode"
  // | "manual" | "meal_plan" | "label"). Um valor fora dessa lista quebra a
  // desserialização no cliente e derruba a aba de refeições inteira.
  let estimateSource: string | null = null;

  if (inputs.length > 0) {
    try {
      const resolved = await resolveMealItems(ctx.userId, inputs, { dryRun, locale: localeOf(ctx.lang) });
      items = resolved.items;
      if (items.length > 0) {
        caloriesKcal = resolved.totals.caloriesKcal > 0 ? resolved.totals.caloriesKcal : null;
        proteinG = resolved.totals.proteinG > 0 ? resolved.totals.proteinG : null;
        carbsG = resolved.totals.carbsG > 0 ? resolved.totals.carbsG : null;
        fatG = resolved.totals.fatG > 0 ? resolved.totals.fatG : null;
        estimateSource = "text";
        if (!args.quality && resolved.suggestedQuality) quality = resolved.suggestedQuality;
      }
    } catch (err) {
      console.error("[wa-v2] resolveMealItems falhou, registrando refeição sem macros:", err instanceof Error ? err.message : err);
    }
  }

  let mealId = dryId(mealType);
  if (!dryRun) {
    try {
      const created = await prisma.meal.create({
        data: {
          date, type: mealType, quality, note: description || null, userId: ctx.userId,
          caloriesKcal, proteinG, carbsG, fatG, estimateSource,
          items: items.length
            ? {
                create: items.map((it) => ({
                  name: it.name,
                  portion: it.portion,
                  caloriesKcal: it.caloriesKcal,
                  proteinG: it.proteinG,
                  carbsG: it.carbsG,
                  fatG: it.fatG,
                  foodId: it.foodId, // vincula à biblioteca → alimenta os "Recentes"
                })),
              }
            : undefined,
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
  // Procedência item a item: o usuário vê se saiu da tabela dele ou de estimativa
  // e corrige na hora ("não era a integral") em vez de descobrir errado no app.
  if (items.length > 0 && items.length <= 6) {
    reply +=
      "\n" +
      items
        .map((it) => {
          const parts = [it.name];
          if (it.portion) parts.push(it.portion);
          if (it.caloriesKcal !== null) parts.push(`${it.caloriesKcal} kcal`);
          return `${originIcon(it.origin)} ${parts.join(" · ")}`;
        })
        .join("\n");
  }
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
