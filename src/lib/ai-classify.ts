import OpenAI from "openai";
import { prisma } from "@/lib/db";
import { MACRO_CATEGORIES } from "@/lib/category-groups";

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

const MACRO_IDS = MACRO_CATEGORIES.map((m) => m.id);

const SYSTEM_PROMPT = `Você é um classificador de transações financeiras brasileiras. Para cada transação, analise a descrição e identifique:

1. merchantName: nome legível do estabelecimento/serviço (ex: "Claude AI", "iFood", "Spotify")
2. aiCategory: subcategoria específica em português (ex: "Streaming de Música", "Assinatura de IA", "Delivery de Comida", "Supermercado Online", "Farmácia Online")
3. aiEmoji: um emoji representativo
4. macroGroup: um dos IDs: ${MACRO_IDS.join(", ")}

Regras:
- Seja específico na subcategoria (não use categorias genéricas como "Compras" ou "Serviços")
- Se não conseguir identificar, use merchantName: a própria descrição, aiCategory: "Outros", aiEmoji: "📦", macroGroup: "outros"
- Responda APENAS um JSON array, sem markdown, sem explicação

FORMATO DE RESPOSTA (JSON array estrito):
[
  { "key": "CHAVE_ORIGINAL", "merchantName": "Nome Legível", "aiCategory": "Subcategoria", "aiEmoji": "🎯", "macroGroup": "id_macro" }
]`;

// Normaliza a descrição da transação em uma chave de merchant para cache.
// Remove sufixos como asterisco/XXXX, números de parcela, datas, etc.
function normalizeMerchantKey(description: string): string {
  return description
    .toUpperCase()
    .replace(/\s*\*.*$/, "") // Remove tudo após *
    .replace(/\s*\/\d{2,}.*$/, "") // Remove /XXXX...
    .replace(/\s*-\s*\d+\/\d+$/, "") // Remove parcela -3/12
    .replace(/\s*PARC\s*\d+.*$/i, "") // Remove PARC 3 DE 12
    .replace(/\s*\d{2}\/\d{2}\/\d{2,4}$/, "") // Remove data final
    .replace(/\s+/g, " ")
    .trim();
}

interface ClassifyResult {
  key: string;
  merchantName: string;
  aiCategory: string;
  aiEmoji: string;
  macroGroup: string;
}

/**
 * Classifica transações Pluggy sem aiCategory usando GPT-4o-mini + cache por merchant.
 */
export async function classifyTransactions(userId: string): Promise<{ classified: number; usage: { inputTokens: number; outputTokens: number } }> {
  // 1. Buscar transações DEBIT não classificadas do usuário
  // Apenas despesas são classificadas pela IA — receitas (CREDIT) não precisam de subcategoria
  const unclassified = await prisma.pluggyTransaction.findMany({
    where: {
      aiCategory: null,
      type: "DEBIT",
      pluggyAccount: {
        pluggyItem: {
          userId,
          status: { not: "DISCONNECTED" },
        },
      },
    },
    select: {
      id: true,
      description: true,
      descriptionRaw: true,
    },
    take: 200, // Limitar por batch
  });

  if (unclassified.length === 0) return { classified: 0, usage: { inputTokens: 0, outputTokens: 0 } };

  // 2. Normalizar merchant keys
  const txWithKeys = unclassified.map((tx) => ({
    ...tx,
    merchantKey: normalizeMerchantKey(tx.descriptionRaw || tx.description),
  }));

  // 3. Checar cache existente
  const uniqueKeys = [...new Set(txWithKeys.map((t) => t.merchantKey))];
  const cached = await prisma.merchantCategory.findMany({
    where: {
      userId,
      merchantKey: { in: uniqueKeys },
    },
  });
  const cacheMap = new Map(cached.map((c) => [c.merchantKey, c]));

  // 4. Atualizar transações que já têm cache
  const cachedTxs = txWithKeys.filter((tx) => cacheMap.has(tx.merchantKey));
  const uncachedTxs = txWithKeys.filter((tx) => !cacheMap.has(tx.merchantKey));

  for (const tx of cachedTxs) {
    const c = cacheMap.get(tx.merchantKey)!;
    await prisma.pluggyTransaction.update({
      where: { id: tx.id },
      data: {
        aiCategory: c.aiCategory,
        aiEmoji: c.aiEmoji,
        aiMerchant: c.merchantName,
      },
    });
  }

  if (uncachedTxs.length === 0) return { classified: cachedTxs.length, usage: { inputTokens: 0, outputTokens: 0 } };

  // 5. Agrupar por merchantKey (1 por key) para reduzir tokens
  const keyToDescription = new Map<string, string>();
  for (const tx of uncachedTxs) {
    if (!keyToDescription.has(tx.merchantKey)) {
      keyToDescription.set(tx.merchantKey, tx.descriptionRaw || tx.description);
    }
  }

  // 6. Chamar GPT-4o-mini
  const prompt = Array.from(keyToDescription.entries())
    .map(([key, desc]) => `- key: "${key}" | descrição: "${desc}"`)
    .join("\n");

  let results: ClassifyResult[] = [];
  let aiInputTokens = 0;
  let aiOutputTokens = 0;
  try {
    const response = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      temperature: 0.1,
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: `Classifique as seguintes transações:\n\n${prompt}` },
      ],
    });

    aiInputTokens = response.usage?.prompt_tokens ?? 0;
    aiOutputTokens = response.usage?.completion_tokens ?? 0;

    const content = response.choices[0]?.message?.content?.trim() || "[]";
    const cleaned = content.replace(/^```json?\s*/i, "").replace(/\s*```$/i, "");
    results = JSON.parse(cleaned) as ClassifyResult[];
  } catch (err) {
    console.error("[ai-classify] GPT error:", err);
    return { classified: cachedTxs.length, usage: { inputTokens: aiInputTokens, outputTokens: aiOutputTokens } };
  }

  // 7. Validar e salvar no cache + atualizar transações
  const resultMap = new Map(results.map((r) => [r.key, r]));
  let classified = cachedTxs.length;

  for (const [key] of keyToDescription) {
    const result = resultMap.get(key);
    if (!result) continue;

    // Validar macroGroup
    const macroGroup = MACRO_IDS.includes(result.macroGroup) ? result.macroGroup : "outros";

    // Salvar no cache
    await prisma.merchantCategory.upsert({
      where: { userId_merchantKey: { userId, merchantKey: key } },
      update: {
        merchantName: result.merchantName,
        aiCategory: result.aiCategory,
        aiEmoji: result.aiEmoji,
        macroGroup,
      },
      create: {
        userId,
        merchantKey: key,
        merchantName: result.merchantName,
        aiCategory: result.aiCategory,
        aiEmoji: result.aiEmoji,
        macroGroup,
      },
    });

    // Atualizar todas as transações com este merchantKey
    const matchingTxs = uncachedTxs.filter((tx) => tx.merchantKey === key);
    for (const tx of matchingTxs) {
      await prisma.pluggyTransaction.update({
        where: { id: tx.id },
        data: {
          aiCategory: result.aiCategory,
          aiEmoji: result.aiEmoji,
          aiMerchant: result.merchantName,
        },
      });
      classified++;
    }
  }

  return { classified, usage: { inputTokens: aiInputTokens, outputTokens: aiOutputTokens } };
}
