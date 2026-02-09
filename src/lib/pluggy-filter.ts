/**
 * Identifies Pluggy transactions that should NOT count as income/expense
 * in financial summaries, and detects refunds that reduce expenses.
 *
 * Internal operations inflate income/expense numbers and must be excluded:
 * - Credit card bill payments (both sides: CREDIT on card, DEBIT on checking)
 * - Credit card cash advances (using card limit for PIX)
 * - Internal bank transfers between own accounts
 *
 * Refunds/chargebacks are treated as NEGATIVE expenses:
 * - They reduce the total expense (netting out the original purchase)
 * - They do NOT appear as income
 */

// Pluggy categories that are ALWAYS internal operations
const INTERNAL_CATEGORIES = new Set([
  "Credit card payment",
  "Same person transfer",
  "Transfer - Internal",
]);

// Description patterns that indicate internal operations (both CREDIT and DEBIT side)
const INTERNAL_DESCRIPTION_PATTERNS = [
  /pagamento recebido/i,               // Card received payment (CREDIT on card)
  /pagamento de fatura/i,              // Bill payment (DEBIT on checking)
  /debito de cartao/i,                 // Card debit from checking (DEBIT on checking)
  /valor adicionado na conta por cart/i, // Credit card cash advance to checking
];

// Description patterns that indicate refunds/reimbursements
const REFUND_DESCRIPTION_PATTERNS = [
  /estorno de compra/i,                // Purchase refund (CREDIT on card)
  /^refund$/i,                         // Refund (CREDIT on card)
  /reembolso/i,                        // Reimbursement
];

export interface PluggyTxInfo {
  type: string;           // CREDIT | DEBIT
  category: string | null;
  description: string;
  amount: number;
  accountSubtype?: string | null; // CREDIT_CARD | CHECKING_ACCOUNT | SAVINGS_ACCOUNT
}

/**
 * Returns true if this transaction is a refund/reimbursement.
 * Refunds are treated as negative expenses (reduce total expenses).
 */
export function isRefund(tx: PluggyTxInfo): boolean {
  for (const pattern of REFUND_DESCRIPTION_PATTERNS) {
    if (pattern.test(tx.description)) {
      return true;
    }
  }
  return false;
}

/**
 * Returns true if this transaction is an internal financial operation
 * that should be excluded from income/expense calculations.
 * Refunds are NOT considered internal — they are negative expenses.
 */
export function isInternalTransaction(tx: PluggyTxInfo): boolean {
  // Refunds are NOT internal — they reduce expenses
  if (isRefund(tx)) {
    return false;
  }

  // Category-based detection (both CREDIT and DEBIT sides)
  if (tx.category && INTERNAL_CATEGORIES.has(tx.category)) {
    return true;
  }

  // Description-based detection
  for (const pattern of INTERNAL_DESCRIPTION_PATTERNS) {
    if (pattern.test(tx.description)) {
      return true;
    }
  }

  // CREDIT transactions on CREDIT_CARD accounts with negative amounts
  // are payments (money flowing back to the card) — not refunds (checked above)
  if (tx.type === "CREDIT" && tx.accountSubtype === "CREDIT_CARD" && tx.amount < 0) {
    return true;
  }

  return false;
}

/**
 * Determines the effective type for a Pluggy transaction:
 * - "income" / "expense" for normal transactions
 * - "refund" for refunds (should be treated as negative expense by callers)
 * - null for internal operations (excluded from calculations)
 */
export function getEffectiveType(tx: PluggyTxInfo): "income" | "expense" | "refund" | null {
  if (isRefund(tx)) {
    return "refund";
  }
  if (isInternalTransaction(tx)) {
    return null; // exclude from calculations
  }
  return tx.type === "CREDIT" ? "income" : "expense";
}
