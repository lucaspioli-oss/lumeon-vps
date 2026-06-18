/**
 * Executor financeiro: record_transaction (expense/income/recurring/transfer/
 * adjust_balance/edit/delete). Reusa o finance-engine (saldo atômico).
 */

import { applyTransactionEffect, getDefaultBankAccountId, shouldAutoCreateCategory } from "@/lib/finance-engine";
import type { Executor } from "../types";
import { prisma, REWARDS, awardXp, xpSuffix, asStr, isYmd, toNum, normalize, entity, dryId, findBestMatch } from "./shared";

const CATEGORY_KEYWORD_MAP: Array<{ keywords: string[]; matchNames: string[] }> = [
  { keywords: ["combustivel", "gasolina", "diesel", "etanol", "posto", "uber", "99", "taxi", "onibus", "metro", "passagem", "pedagio", "estacionamento"], matchNames: ["transporte"] },
  { keywords: ["mercado", "supermercado", "feira", "padaria", "acougue", "hortifruti"], matchNames: ["alimentacao", "alimentação", "mercado", "comida"] },
  { keywords: ["restaurante", "lanche", "lanchonete", "ifood", "delivery", "rappi", "fastfood", "pizza", "almoco", "jantar", "cafe"], matchNames: ["alimentação fora", "comida fora", "restaurante", "alimentação", "alimentacao"] },
  { keywords: ["farmacia", "remedio", "medico", "consulta", "exame", "hospital", "plano de saude"], matchNames: ["saúde", "saude"] },
  { keywords: ["academia", "gym", "personal", "yoga", "pilates", "crossfit"], matchNames: ["saúde", "saude", "lazer"] },
  { keywords: ["aluguel", "condominio", "iptu", "luz", "agua", "internet", "energia", "gas"], matchNames: ["moradia", "casa", "contas"] },
  { keywords: ["salario", "pix recebido", "freela", "freelance", "honorario", "comissao", "ferias"], matchNames: ["salário", "salario", "renda", "trabalho"] },
];

async function resolveCategory(userId: string, hintRaw: string, noteRaw: string) {
  const hint = normalize(hintRaw || "");
  const note = normalize(noteRaw || "");
  const hay = `${hint} ${note}`.trim();
  const cats = await prisma.category.findMany({ where: { OR: [{ userId }, { isDefault: true }] }, select: { id: true, name: true, emoji: true, color: true } });
  if (!cats.length) return null;
  if (hint) { const ex = cats.find((c) => normalize(c.name) === hint); if (ex) return ex; }
  if (hay) { const ct = cats.find((c) => { const cn = normalize(c.name); return cn.length >= 3 && (hay.includes(cn) || cn.includes(hay)); }); if (ct) return ct; }
  for (const e of CATEGORY_KEYWORD_MAP) {
    if (!e.keywords.some((k) => hay.includes(k))) continue;
    const cand = cats.find((c) => { const cn = normalize(c.name); return e.matchNames.some((mn) => normalize(mn) === cn || cn.includes(normalize(mn))); });
    if (cand) return cand;
  }
  return null;
}

async function ensureCategory(userId: string, hint: string, note: string, dryRun: boolean) {
  let category = await resolveCategory(userId, hint, note);
  let created = false;
  if (!category && shouldAutoCreateCategory(hint) && !dryRun) {
    try {
      const name = hint.charAt(0).toUpperCase() + hint.slice(1).toLowerCase();
      category = await prisma.category.create({ data: { userId, name, emoji: "🏷️", color: "#8B5CF6", isDefault: false }, select: { id: true, name: true, emoji: true, color: true } });
      created = true;
    } catch { /* race */ }
  }
  if (!category) category = await prisma.category.findFirst({ where: { name: "Outros", OR: [{ userId }, { isDefault: true }] }, select: { id: true, name: true, emoji: true, color: true } });
  if (!category && !dryRun) category = await prisma.category.create({ data: { userId, name: "Outros", emoji: "📦", color: "#64748b", isDefault: false }, select: { id: true, name: true, emoji: true, color: true } });
  return { category: category ?? { id: dryId("cat"), name: hint || "Outros", emoji: "📦", color: "#64748b" }, created };
}

export const record_transaction: Executor = async (args, ctx, { dryRun }) => {
  const op = asStr(args.op);
  const date = isYmd(args.date) ? (args.date as string) : ctx.today;

  // ── EXPENSE / INCOME ──────────────────────────────────────
  if (op === "expense" || op === "income") {
    const amount = toNum(args.amount);
    if (!amount || amount <= 0) return { reply: `Quanto foi ${op === "income" ? "a receita" : "a despesa"}?`, mutated: false };
    const note = asStr(args.note) || "";
    const { category, created } = await ensureCategory(ctx.userId, asStr(args.categoryHint) || "", note, dryRun);
    let id = dryId("txn");
    if (!dryRun) {
      const accId = await getDefaultBankAccountId(prisma, ctx.userId);
      const txn = await prisma.$transaction(async (tx) => {
        const t = await tx.transaction.create({ data: { type: op, amount, date, note: note || null, categoryId: category.id, userId: ctx.userId, bankAccountId: accId, source: "whatsapp-v2" }, select: { id: true } });
        await applyTransactionEffect(tx, { type: op, amount, bankAccountId: accId, toBankAccountId: null });
        return t;
      });
      id = txn.id;
    }
    const r = await awardXp(ctx.userId, { baseXp: REWARDS.TRANSACTION_REGISTER.xp, detail: `Transação: R$${amount.toFixed(2)}`, dryRun });
    const fmt = amount.toFixed(2).replace(".", ",");
    const noteText = note ? ` (${note})` : "";
    const catTag = created ? " ✨ (categoria nova)" : "";
    const head = op === "expense" ? `📤 Despesa de R$ ${fmt} registrada` : `📥 Receita de R$ ${fmt} registrada`;
    return { reply: `${head}${noteText}\nCategoria: ${category.emoji} ${category.name}${catTag}${xpSuffix(r.xp, 0)}`, mutated: !dryRun, entities: [entity("transaction", id, note || `R$${fmt}`, "created", ctx.today, { type: op, amount, date })] };
  }

  // ── RECURRING ──────────────────────────────────────
  if (op === "recurring") {
    const amount = toNum(args.amount);
    const txType = (asStr(args.txType) as string) || "expense";
    if (!amount || amount <= 0) return { reply: "Qual o valor da transação recorrente?", mutated: false };
    const frequency = (asStr(args.frequency) as string) || "monthly";
    const note = asStr(args.note) || "";
    const { category } = await ensureCategory(ctx.userId, asStr(args.categoryHint) || "", note, dryRun);
    const dayOfMonth = Number(args.dayOfMonth) || 1;
    let id = dryId("recurring");
    if (!dryRun) {
      const accId = await getDefaultBankAccountId(prisma, ctx.userId);
      const created = await prisma.recurringTransaction.create({ data: { type: txType, amount, note: note || null, frequency, dayOfMonth, categoryId: category.id, userId: ctx.userId, bankAccountId: accId, active: true }, select: { id: true } });
      id = created.id;
    }
    const fmt = amount.toFixed(2).replace(".", ",");
    return { reply: `🔁 Recorrência ${txType === "income" ? "de receita" : "de despesa"} criada: R$ ${fmt} (${frequency}${frequency === "monthly" ? `, dia ${dayOfMonth}` : ""})${note ? ` — ${note}` : ""}`, mutated: !dryRun, entities: [entity("transaction", id, note || `R$${fmt}`, "created", ctx.today, { recurring: true })] };
  }

  // ── TRANSFER ──────────────────────────────────────
  if (op === "transfer") {
    const amount = toNum(args.amount);
    if (!amount || amount <= 0) return { reply: "Qual o valor da transferência?", mutated: false };
    const accounts = await prisma.bankAccount.findMany({ where: { userId: ctx.userId, archived: false }, select: { id: true, name: true } });
    const from = findBestMatch(accounts.map((a) => ({ id: a.id, name: a.name })), asStr(args.fromAccount) || "");
    const to = findBestMatch(accounts.map((a) => ({ id: a.id, name: a.name })), asStr(args.toAccount) || "");
    if (!from || !to) return { reply: "Não identifiquei as contas. De qual conta para qual?", mutated: false };
    if (from.id === to.id) return { reply: "Origem e destino não podem ser a mesma conta.", mutated: false };
    let cat = await prisma.category.findFirst({ where: { name: "Transferência", OR: [{ userId: ctx.userId }, { isDefault: true }] }, select: { id: true } });
    if (!dryRun) {
      if (!cat) cat = await prisma.category.create({ data: { userId: ctx.userId, name: "Transferência", emoji: "🔄", color: "#64748b", isDefault: false }, select: { id: true } });
      await prisma.$transaction(async (tx) => {
        await tx.transaction.create({ data: { type: "expense", amount, date, note: `Transferência para ${to.name}`, categoryId: cat!.id, userId: ctx.userId, bankAccountId: from.id, source: "whatsapp-v2" } });
        await tx.transaction.create({ data: { type: "income", amount, date, note: `Transferência de ${from.name}`, categoryId: cat!.id, userId: ctx.userId, bankAccountId: to.id, source: "whatsapp-v2" } });
        await applyTransactionEffect(tx, { type: "transfer", amount, bankAccountId: from.id, toBankAccountId: to.id });
      });
    }
    const fmt = amount.toFixed(2).replace(".", ",");
    return { reply: `🔄 Transferência de R$ ${fmt}: ${from.name} → ${to.name}`, mutated: !dryRun, entities: [entity("transaction", dryId("transfer"), `${from.name}→${to.name}`, "created", ctx.today)] };
  }

  // ── ADJUST BALANCE ──────────────────────────────────────
  if (op === "adjust_balance") {
    const target = toNum(args.targetBalance);
    if (target === null) return { reply: "Para qual valor quer ajustar o saldo?", mutated: false };
    const current = ctx.snapshot.finance?.balance ?? 0;
    const delta = Math.round((target - current) * 100) / 100;
    if (delta === 0) return { reply: `Seu saldo já está em R$ ${target.toFixed(2)}.`, mutated: false };
    const txType = delta > 0 ? "income" : "expense";
    const { category } = await ensureCategory(ctx.userId, "Ajuste", asStr(args.note) || "ajuste de saldo", dryRun);
    if (!dryRun) {
      const accId = await getDefaultBankAccountId(prisma, ctx.userId);
      await prisma.$transaction(async (tx) => {
        await tx.transaction.create({ data: { type: txType, amount: Math.abs(delta), date, note: asStr(args.note) || "Ajuste de saldo", categoryId: category.id, userId: ctx.userId, bankAccountId: accId, source: "whatsapp-v2", sourceRef: "balance-adjustment" } });
        await applyTransactionEffect(tx, { type: txType, amount: Math.abs(delta), bankAccountId: accId, toBankAccountId: null });
      });
    }
    return { reply: `⚖️ Saldo ajustado para R$ ${target.toFixed(2)} (${delta > 0 ? "+" : "-"}R$ ${Math.abs(delta).toFixed(2)}).`, mutated: !dryRun, entities: [entity("transaction", dryId("adjust"), "ajuste de saldo", "created", ctx.today)] };
  }

  // ── EDIT / DELETE ──────────────────────────────────────
  if (op === "edit" || op === "delete") {
    const noteq = asStr(args.note);
    const amountq = toNum(args.amount);
    const todays = await prisma.transaction.findMany({ where: { userId: ctx.userId, date }, select: { id: true, note: true, amount: true, type: true, bankAccountId: true } });
    let target = noteq ? findBestMatch(todays.map((t) => ({ id: t.id, name: t.note || "" })), noteq) : null;
    let txn = target ? todays.find((t) => t.id === target!.id) : null;
    if (!txn && amountq !== null) txn = todays.find((t) => Math.abs(t.amount - amountq) < 0.005) ?? null;
    if (!txn) return { reply: "Não encontrei essa transação de hoje pra " + (op === "edit" ? "editar" : "excluir") + ".", mutated: false };

    if (op === "delete") {
      if (!dryRun) {
        await prisma.$transaction(async (tx) => {
          await applyTransactionEffect(tx, { type: (txn!.type === "income" ? "expense" : "income"), amount: txn!.amount, bankAccountId: txn!.bankAccountId, toBankAccountId: null });
          await tx.transaction.delete({ where: { id: txn!.id } });
        });
      }
      return { reply: `🗑️ Transação${txn.note ? ` "${txn.note}"` : ""} de R$ ${txn.amount.toFixed(2)} excluída.`, mutated: !dryRun, entities: [entity("transaction", txn.id, txn.note || "", "deleted", ctx.today)] };
    }

    const newAmount = toNum(args.newAmount);
    const newNote = asStr(args.newNote);
    if (newAmount === null && !newNote) return { reply: "O que você quer corrigir nessa transação?", mutated: false };
    if (!dryRun) {
      await prisma.$transaction(async (tx) => {
        if (newAmount !== null && newAmount !== txn!.amount) {
          // ajusta saldo pela diferença
          const diff = newAmount - txn!.amount;
          await applyTransactionEffect(tx, { type: txn!.type as "income" | "expense", amount: diff, bankAccountId: txn!.bankAccountId, toBankAccountId: null });
        }
        await tx.transaction.update({ where: { id: txn!.id }, data: { ...(newAmount !== null ? { amount: newAmount } : {}), ...(newNote ? { note: newNote } : {}) } });
      });
    }
    return { reply: `✏️ Transação atualizada${newAmount !== null ? ` para R$ ${newAmount.toFixed(2)}` : ""}.`, mutated: !dryRun, entities: [entity("transaction", txn.id, newNote || txn.note || "", "updated", ctx.today)] };
  }

  return { reply: "Não entendi a operação financeira.", mutated: false };
};
