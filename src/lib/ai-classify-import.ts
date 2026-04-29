import { openai } from "@/lib/openai";
import { prisma } from "@/lib/db";
import { normalizeMerchantKey, CLASSIFY_SYSTEM_PROMPT } from "@/lib/ai-classify";
import { MACRO_CATEGORIES } from "@/lib/category-groups";
import type { ParsedTransaction } from "@/lib/statement-parser";


const MACRO_IDS = MACRO_CATEGORIES.map((m) => m.id);

export interface ClassifiedTransaction {
  date: string;
  description: string;
  amount: number;
  type: "income" | "expense";
  suggestedCategoryId: string | null;
  suggestedCategoryName: string | null;
  suggestedEmoji: string | null;
  macroGroup: string;
  isDuplicate: boolean;
}

export interface ClassifyImportResult {
  transactions: ClassifiedTransaction[];
  usage: { inputTokens: number; outputTokens: number };
}

interface ClassifyResult {
  key: string;
  merchantName: string;
  aiCategory: string;
  aiEmoji: string;
  macroGroup: string;
}

export async function classifyImportedTransactions(
  userId: string,
  parsed: ParsedTransaction[]
): Promise<ClassifyImportResult> {
  if (parsed.length === 0) {
    return { transactions: [], usage: { inputTokens: 0, outputTokens: 0 } };
  }

  // 1. Normalize merchant keys for caching
  const txWithKeys = parsed.map((tx) => ({
    ...tx,
    merchantKey: normalizeMerchantKey(tx.description),
  }));

  // 2. Check merchant category cache
  const uniqueKeys = [...new Set(txWithKeys.map((t) => t.merchantKey))];
  const cached = await prisma.merchantCategory.findMany({
    where: { userId, merchantKey: { in: uniqueKeys } },
  });
  const cacheMap = new Map(cached.map((c) => [c.merchantKey, c]));

  // 3. Identify uncached keys (only for expense transactions)
  const uncachedKeys = uniqueKeys.filter(
    (k) => !cacheMap.has(k) && txWithKeys.some((tx) => tx.merchantKey === k && tx.type === "expense")
  );

  // 4. Classify uncached via GPT-4o-mini
  let aiInputTokens = 0;
  let aiOutputTokens = 0;

  if (uncachedKeys.length > 0) {
    const keyToDesc = new Map<string, string>();
    for (const tx of txWithKeys) {
      if (uncachedKeys.includes(tx.merchantKey) && !keyToDesc.has(tx.merchantKey)) {
        keyToDesc.set(tx.merchantKey, tx.description);
      }
    }

    const prompt = Array.from(keyToDesc.entries())
      .map(([key, desc]) => `- key: "${key}" | descrição: "${desc}"`)
      .join("\n");

    try {
      const response = await openai.chat.completions.create({
        model: "gpt-4.1-nano",
        temperature: 0.1,
        messages: [
          { role: "system", content: CLASSIFY_SYSTEM_PROMPT },
          { role: "user", content: `Classifique as seguintes transações:\n\n${prompt}` },
        ],
      });

      aiInputTokens = response.usage?.prompt_tokens ?? 0;
      aiOutputTokens = response.usage?.completion_tokens ?? 0;

      const content = response.choices[0]?.message?.content?.trim() || "[]";
      const cleaned = content.replace(/^```json?\s*/i, "").replace(/\s*```$/i, "");
      const results = JSON.parse(cleaned) as ClassifyResult[];

      // Save to cache
      for (const r of results) {
        const macroGroup = MACRO_IDS.includes(r.macroGroup) ? r.macroGroup : "outros";
        await prisma.merchantCategory.upsert({
          where: { userId_merchantKey: { userId, merchantKey: r.key } },
          update: {
            merchantName: r.merchantName,
            aiCategory: r.aiCategory,
            aiEmoji: r.aiEmoji,
            macroGroup,
          },
          create: {
            userId,
            merchantKey: r.key,
            merchantName: r.merchantName,
            aiCategory: r.aiCategory,
            aiEmoji: r.aiEmoji,
            macroGroup,
          },
        });
        cacheMap.set(r.key, {
          merchantKey: r.key,
          merchantName: r.merchantName,
          aiCategory: r.aiCategory,
          aiEmoji: r.aiEmoji,
          macroGroup,
        } as typeof cached[0]);
      }
    } catch (err) {
      console.error("[ai-classify-import] GPT error:", err);
    }
  }

  // 5. Get user categories and map macroGroup → categoryId pelo NOME.
  // O modelo Category não tem campo `macroGroup` no schema; o mapeamento usa o nome
  // da categoria (que coincide com MACRO_CATEGORIES.name em pt-BR para defaults).
  const userCategories = await prisma.category.findMany({
    where: { userId },
    select: { id: true, name: true, emoji: true },
  });

  const macroNameToId = new Map(MACRO_CATEGORIES.map((m) => [m.id, m.name.toLowerCase()]));
  const categoryByGroup = new Map<string, typeof userCategories[0]>();
  for (const macro of MACRO_CATEGORIES) {
    const target = macro.name.toLowerCase();
    const cat = userCategories.find((c) => c.name.toLowerCase() === target);
    if (cat) categoryByGroup.set(macro.id, cat);
  }
  // Fallback: aceita match parcial (ex.: "alimentação" em "Alimentação fora").
  for (const macro of MACRO_CATEGORIES) {
    if (categoryByGroup.has(macro.id)) continue;
    const target = macroNameToId.get(macro.id) ?? macro.id;
    const cat = userCategories.find((c) => c.name.toLowerCase().includes(target));
    if (cat) categoryByGroup.set(macro.id, cat);
  }

  // 6. Detect duplicates — fetch existing transactions in the date range
  const dates = parsed.map((t) => t.date).filter(Boolean);
  const minDate = dates.sort()[0];
  const maxDate = dates.sort().reverse()[0];

  const existingTxs = await prisma.transaction.findMany({
    where: {
      userId,
      date: { gte: minDate, lte: maxDate },
    },
    select: { date: true, amount: true, note: true },
  });

  const existingFingerprints = new Set(
    existingTxs.map(
      (t) => `${t.date}|${t.amount.toFixed(2)}|${(t.note || "").toLowerCase().trim()}`
    )
  );

  // 7. Build final classified list
  const classified: ClassifiedTransaction[] = txWithKeys.map((tx) => {
    const cache = cacheMap.get(tx.merchantKey);
    const macroGroup = cache?.macroGroup || "outros";
    const cat = categoryByGroup.get(macroGroup);

    const fingerprint = `${tx.date}|${tx.amount.toFixed(2)}|${tx.description.toLowerCase().trim()}`;
    const isDuplicate = existingFingerprints.has(fingerprint);

    return {
      date: tx.date,
      description: tx.description,
      amount: tx.amount,
      type: tx.type,
      suggestedCategoryId: cat?.id || null,
      suggestedCategoryName: cat?.name || cache?.aiCategory || null,
      suggestedEmoji: cat?.emoji || cache?.aiEmoji || null,
      macroGroup,
      isDuplicate,
    };
  });

  return { transactions: classified, usage: { inputTokens: aiInputTokens, outputTokens: aiOutputTokens } };
}
