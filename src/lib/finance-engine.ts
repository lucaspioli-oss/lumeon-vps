/**
 * Finance Engine — funções centrais para manipular transações e saldos atomicamente.
 *
 * Princípios:
 * - Toda mutação em saldo de conta passa por este módulo (nunca update direto).
 * - apply/revert são simétricos — uma cancela a outra.
 * - Funciona dentro de prisma.$transaction.
 */

import type { Prisma } from "@prisma/client";

export type TxType = "income" | "expense" | "transfer";

export interface TxEffectInput {
  type: TxType;
  amount: number;
  bankAccountId: string | null;       // origem (transfer) OU conta única (income/expense)
  toBankAccountId: string | null;     // só transfer
}

type Tx = Prisma.TransactionClient;

/**
 * Aplica o efeito de uma transação aos saldos das contas.
 *
 * - income:   bankAccount.balance += amount
 * - expense:  bankAccount.balance -= amount
 * - transfer: bankAccount.balance -= amount  AND  toBankAccount.balance += amount
 *
 * Se bankAccountId for null, no-op (transação sem conta — caso legado).
 */
export async function applyTransactionEffect(tx: Tx, input: TxEffectInput): Promise<void> {
  const { type, amount, bankAccountId, toBankAccountId } = input;

  if (!bankAccountId) return;

  if (type === "income") {
    await tx.bankAccount.update({
      where: { id: bankAccountId },
      data: { balance: { increment: amount } },
    });
    return;
  }

  if (type === "expense") {
    await tx.bankAccount.update({
      where: { id: bankAccountId },
      data: { balance: { decrement: amount } },
    });
    return;
  }

  if (type === "transfer") {
    if (!toBankAccountId) {
      throw new Error("Transferência sem conta de destino (toBankAccountId)");
    }
    if (bankAccountId === toBankAccountId) {
      throw new Error("Transferência não pode ter origem e destino iguais");
    }
    // Atomic: $transaction garante rollback se qualquer um falhar
    await tx.bankAccount.update({
      where: { id: bankAccountId },
      data: { balance: { decrement: amount } },
    });
    await tx.bankAccount.update({
      where: { id: toBankAccountId },
      data: { balance: { increment: amount } },
    });
    return;
  }
}

/**
 * Reverte o efeito de uma transação. Use ao deletar/editar.
 */
export async function revertTransactionEffect(tx: Tx, input: TxEffectInput): Promise<void> {
  const { type, amount, bankAccountId, toBankAccountId } = input;

  if (!bankAccountId) return;

  if (type === "income") {
    await tx.bankAccount.update({
      where: { id: bankAccountId },
      data: { balance: { decrement: amount } },
    });
    return;
  }

  if (type === "expense") {
    await tx.bankAccount.update({
      where: { id: bankAccountId },
      data: { balance: { increment: amount } },
    });
    return;
  }

  if (type === "transfer") {
    if (!toBankAccountId) {
      throw new Error("Transferência sem conta de destino (toBankAccountId)");
    }
    await tx.bankAccount.update({
      where: { id: bankAccountId },
      data: { balance: { increment: amount } },
    });
    await tx.bankAccount.update({
      where: { id: toBankAccountId },
      data: { balance: { decrement: amount } },
    });
    return;
  }
}

/**
 * Resolve a conta default do usuário. Usado quando POST /transactions vem sem bankAccountId.
 * Retorna null se o user não tiver nenhuma BankAccount (caso edge — migration deveria ter criado).
 */
export async function getDefaultBankAccountId(tx: Tx, userId: string): Promise<string | null> {
  const def = await tx.bankAccount.findFirst({
    where: { userId, isDefault: true, archived: false },
    select: { id: true },
  });
  if (def) return def.id;
  // Fallback: qualquer conta não-archived
  const any = await tx.bankAccount.findFirst({
    where: { userId, archived: false },
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });
  return any?.id ?? null;
}

/**
 * Categorias padrão do sistema (default ou comum entre users). Não devem ser duplicadas.
 */
const STANDARD_CATEGORY_NAMES = new Set([
  "alimentação", "alimentacao",
  "transporte",
  "moradia",
  "saúde", "saude",
  "lazer",
  "educação", "educacao",
  "compras",
  "outros",
  "renda", "salário", "salario",
  "ajuste de saldo",
  "transferência", "transferencia",
]);

const GENERIC_HINT_VALUES = new Set([
  "outros", "geral", "diversos", "n/a", "na", "sem categoria", "indefinida", "indefinido",
]);

function normalizeCategoryName(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
}

/**
 * Determina se um hint deve virar uma nova categoria custom.
 *
 * Regras:
 * - Hint não pode ser vazio nem genérico ("outros", "n/a", etc)
 * - Hint não pode ser uma categoria padrão (alimentação, transporte, etc) — essas
 *   já existem ou viriam de match na resolveCategoryForUser
 * - Hint deve ter entre 2 e 30 chars (sanidade)
 * - Hint não pode ser só números
 */
export function shouldAutoCreateCategory(hint: string): boolean {
  if (!hint) return false;
  const trimmed = hint.trim();
  if (trimmed.length < 2 || trimmed.length > 30) return false;
  if (/^\d+$/.test(trimmed)) return false; // só números
  const norm = normalizeCategoryName(trimmed);
  if (GENERIC_HINT_VALUES.has(norm)) return false;
  if (STANDARD_CATEGORY_NAMES.has(norm)) return false;
  return true;
}

/**
 * Capitaliza primeira letra (mantém acentos).
 */
function capitalize(s: string): string {
  if (!s) return s;
  return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
}

/**
 * Tenta resolver uma categoria existente; se não achar e o hint for específico,
 * cria nova Category per-user. Retorna sempre uma category id válida.
 *
 * Usado no fluxo de income/expense para evitar perder o hint do usuário (ex: "vício").
 */
export async function resolveOrCreateCategory(
  tx: Tx,
  userId: string,
  hint: string,
  fallbackCategoryId?: string,
): Promise<string> {
  const trimmed = (hint || "").trim();

  if (trimmed) {
    // 1. Match exato (case/accent-insensitive) com categorias do user ou default
    const norm = normalizeCategoryName(trimmed);
    const existing = await tx.category.findMany({
      where: { OR: [{ userId }, { isDefault: true }] },
      select: { id: true, name: true },
    });
    const exact = existing.find((c) => normalizeCategoryName(c.name) === norm);
    if (exact) return exact.id;

    // 2. Auto-create se hint é específico
    if (shouldAutoCreateCategory(trimmed)) {
      const newName = capitalize(trimmed);
      try {
        const created = await tx.category.create({
          data: {
            userId,
            name: newName,
            emoji: "🏷️",
            color: "#8B5CF6",
            isDefault: false,
          },
          select: { id: true },
        });
        return created.id;
      } catch (err) {
        // Pode falhar por @@unique([userId, name]) se outro request criou simultâneo
        const found = await tx.category.findFirst({
          where: { userId, name: newName },
          select: { id: true },
        });
        if (found) return found.id;
        throw err;
      }
    }
  }

  // 3. Fallback fornecido (geralmente "Outros")
  if (fallbackCategoryId) return fallbackCategoryId;

  // 4. Garantir que existe "Outros" pra esse user
  let outros = await tx.category.findFirst({
    where: { name: "Outros", OR: [{ userId }, { isDefault: true }] },
    select: { id: true },
  });
  if (!outros) {
    outros = await tx.category.create({
      data: { userId, name: "Outros", emoji: "📦", color: "#64748b", isDefault: false },
      select: { id: true },
    });
  }
  return outros.id;
}

/**
 * Garante que o user tem categoria "Transferência". Cria se não tiver.
 */
export async function ensureTransferCategoryId(tx: Tx, userId: string): Promise<string> {
  const found = await tx.category.findFirst({
    where: { userId, name: "Transferência" },
    select: { id: true },
  });
  if (found) return found.id;
  const created = await tx.category.create({
    data: {
      userId,
      name: "Transferência",
      emoji: "↔️",
      color: "#64748b",
      isDefault: false,
    },
    select: { id: true },
  });
  return created.id;
}

/**
 * Garante que o user tem categoria "Pagamento de Fatura". Cria se não tiver.
 * Usada quando o user paga a fatura do cartão de crédito — gera uma expense
 * vinculada à conta de pagamento.
 */
export async function ensureCardPaymentCategoryId(tx: Tx, userId: string): Promise<string> {
  const found = await tx.category.findFirst({
    where: { userId, name: "Pagamento de Fatura" },
    select: { id: true },
  });
  if (found) return found.id;
  const created = await tx.category.create({
    data: {
      userId,
      name: "Pagamento de Fatura",
      emoji: "💳",
      color: "#FF2E9F",
      isDefault: false,
    },
    select: { id: true },
  });
  return created.id;
}

/**
 * Validação básica de input de transferência. Lança erros user-friendly.
 */
export function validateTransfer(input: { amount: number; bankAccountId: string | null; toBankAccountId: string | null; }): void {
  if (!input.amount || input.amount <= 0) {
    throw new Error("Valor da transferência deve ser positivo");
  }
  if (!input.bankAccountId) {
    throw new Error("Selecione a conta de origem da transferência");
  }
  if (!input.toBankAccountId) {
    throw new Error("Selecione a conta de destino da transferência");
  }
  if (input.bankAccountId === input.toBankAccountId) {
    throw new Error("Conta de origem e destino não podem ser iguais");
  }
}

/**
 * Recalcula o saldo de uma conta a partir do zero (initialBalance + transactions).
 * Útil pra reconciliação. Não usar no fluxo normal — use apply/revert.
 */
export async function recomputeAccountBalance(tx: Tx, bankAccountId: string): Promise<number> {
  const account = await tx.bankAccount.findUnique({
    where: { id: bankAccountId },
    select: { initialBalance: true, adjustmentOffset: true, userId: true },
  });
  if (!account) throw new Error(`BankAccount ${bankAccountId} não encontrada`);

  const txs = await tx.transaction.findMany({
    where: {
      userId: account.userId,
      OR: [{ bankAccountId }, { toBankAccountId: bankAccountId }],
    },
    select: { type: true, amount: true, bankAccountId: true, toBankAccountId: true },
  });

  // initialBalance = valor real informado; adjustmentOffset = ajustes manuais.
  let balance = account.initialBalance + account.adjustmentOffset;
  for (const t of txs) {
    if (t.type === "income" && t.bankAccountId === bankAccountId) balance += t.amount;
    else if (t.type === "expense" && t.bankAccountId === bankAccountId) balance -= t.amount;
    else if (t.type === "transfer") {
      if (t.bankAccountId === bankAccountId) balance -= t.amount;
      if (t.toBankAccountId === bankAccountId) balance += t.amount;
    }
  }

  await tx.bankAccount.update({
    where: { id: bankAccountId },
    data: { balance },
  });

  return balance;
}
