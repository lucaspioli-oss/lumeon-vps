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
  /estorno/i,                          // Generic chargeback
  /chargeback/i,                       // English chargeback
  /devoluc[aã]o/i,                     // Return/devolution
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

// --- Credit Card Refund Matching ---

/**
 * Normalize a merchant description for matching purposes.
 * Strips common prefixes, installment suffixes, dates, and noise.
 */
export function normalizeMerchant(description: string): string {
  let s = description.toLowerCase().trim();
  // Remove common payment prefixes
  s = s.replace(/^(pag\*|pg \*|pagseguro\*|paypal\*|mp \*|mercpago\*|ifd\*|int\*|cdb\*)/i, "");
  // Remove installment patterns: "01/12", "parcela 1/12", "1 de 12"
  s = s.replace(/\s*\d{1,2}\s*\/\s*\d{1,2}\s*$/, "");
  s = s.replace(/\s*parcela\s+\d+.*/i, "");
  s = s.replace(/\s*\d+\s+de\s+\d+\s*$/i, "");
  // Remove dates: dd/mm/yyyy, dd/mm/yy, dd/mm
  s = s.replace(/\s*\d{2}\/\d{2}(\/\d{2,4})?\s*/g, " ");
  // Remove trailing asterisks, hashes, random numbers at end
  s = s.replace(/[\*#]+/g, " ");
  s = s.replace(/\s+\d{3,}$/, "");
  // Collapse whitespace
  s = s.replace(/\s+/g, " ").trim();
  return s;
}

interface MatchableTx {
  id: string;
  type: string;
  description: string;
  amount: number;
  date: string;
  status: string;
  category: string | null;
  pluggyAccountId: string;
  pluggyAccount?: { subtype: string | null } | null;
}

/**
 * Matches CREDIT transactions on credit cards to their original DEBIT purchases.
 * Returns a Map of transaction IDs to their classification:
 * - "refund": matched to a purchase (reduces expenses)
 * - "credit_adjustment": unmatched credit (neutral — not income, not expense)
 *
 * Only processes CREDIT transactions on CREDIT_CARD accounts that aren't already
 * detected as refunds by description or as internal transactions.
 */
export function matchCreditCardRefunds(
  transactions: MatchableTx[]
): Map<string, "refund" | "credit_adjustment"> {
  const result = new Map<string, "refund" | "credit_adjustment">();

  // Separate credit card transactions
  const cardCredits: MatchableTx[] = [];
  const cardDebits: MatchableTx[] = [];

  for (const tx of transactions) {
    const subtype = tx.pluggyAccount?.subtype;
    if (subtype !== "CREDIT_CARD") continue;

    if (tx.type === "CREDIT") {
      const txInfo: PluggyTxInfo = {
        type: tx.type,
        category: tx.category,
        description: tx.description,
        amount: tx.amount,
        accountSubtype: subtype,
      };
      // Skip if already detected as refund by description or is internal
      if (isRefund(txInfo) || isInternalTransaction(txInfo)) continue;
      cardCredits.push(tx);
    } else if (tx.type === "DEBIT") {
      cardDebits.push(tx);
    }
  }

  // Track which debits have been matched (prevent double-matching)
  const matchedDebitIds = new Set<string>();

  for (const credit of cardCredits) {
    const creditMerchant = normalizeMerchant(credit.description);
    const creditAmount = Math.abs(credit.amount);
    const creditDate = new Date(credit.date);

    // 60-day window: look for DEBIT in same account, same merchant, same amount
    let matched = false;

    for (const debit of cardDebits) {
      if (matchedDebitIds.has(debit.id)) continue;
      if (debit.pluggyAccountId !== credit.pluggyAccountId) continue;

      const debitDate = new Date(debit.date);
      const daysDiff = (creditDate.getTime() - debitDate.getTime()) / (1000 * 60 * 60 * 24);
      if (daysDiff < 0 || daysDiff > 60) continue;

      const debitAmount = Math.abs(debit.amount);
      if (Math.abs(creditAmount - debitAmount) > 0.01) continue;

      const debitMerchant = normalizeMerchant(debit.description);
      if (creditMerchant === debitMerchant || creditMerchant.includes(debitMerchant) || debitMerchant.includes(creditMerchant)) {
        matched = true;
        matchedDebitIds.add(debit.id);
        break;
      }
    }

    result.set(credit.id, matched ? "refund" : "credit_adjustment");
  }

  return result;
}
