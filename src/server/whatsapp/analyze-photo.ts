import { openai } from "@/lib/openai";
import type OpenAI from "openai";

export type PhotoKind = "meal" | "receipt" | "other";

export interface AnalyzedMealItem {
  name: string;
  portion?: string;
  caloriesKcal?: number;
  proteinG?: number;
  carbsG?: number;
  fatG?: number;
}

export interface AnalyzedMealData {
  items: AnalyzedMealItem[];
  totals: {
    caloriesKcal: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
  };
  suggestedQuality: "healthy" | "ok" | "heavy";
  suggestedMealType?: "breakfast" | "lunch" | "dinner" | "snack";
}

export interface AnalyzedReceiptData {
  merchant?: string;
  totalAmount: number;
  date?: string;
  categoryHint?:
    | "Alimentação"
    | "Transporte"
    | "Moradia"
    | "Saúde"
    | "Lazer"
    | "Educação"
    | "Compras"
    | "Outros";
  items: Array<{ description: string; amount: number }>;
  paymentMethod?: string;
  documentType?: "extrato" | "cupom_fiscal" | "comprovante" | "fatura" | "outro";
}

export interface PhotoAnalysisResult {
  kind: PhotoKind;
  confidence: number;
  reasoning?: string;
  meal?: AnalyzedMealData;
  receipt?: AnalyzedReceiptData;
  usage: { inputTokens: number; outputTokens: number };
}

const SYSTEM_PROMPT = `Você é um assistente especializado em analisar fotos enviadas por usuários de um app de produtividade e saúde.

Sua tarefa: identificar O QUE a foto contém e extrair os dados estruturados.

CLASSIFIQUE a foto em uma das categorias:
- "meal": foto de comida/refeição/prato/lanche/bebida
- "receipt": foto de extrato bancário, cupom fiscal, nota fiscal, comprovante de pagamento, fatura, recibo
- "other": qualquer outra coisa (selfies, paisagens, prints de tela não-financeiros, documentos genéricos, etc)

SE for "meal":
- Identifique cada alimento visível
- Estime porção (em g para sólidos, ml para líquidos, ou medidas usuais como "1 concha", "2 fatias")
- Estime calorias e macros USANDO A TABELA TACO ABAIXO como referência canônica para in natura
- Some os totais
- Sugira a qualidade: "healthy" (saudável), "ok" (mista) ou "heavy" (pesada/calórica)
- Sugira o tipo da refeição com base nos alimentos visíveis: breakfast (café da manhã: pão, ovos, frutas, café, leite, iogurte), lunch (almoço: arroz, feijão, proteína, salada), dinner (jantar: sopa, prato leve à noite), snack (lanche: barras, frutas, doces). Se não der pra inferir, omita.

TABELA TACO — Valores por 100g (in natura brasileiros):
FRUTAS: banana prata 1u≈80g, 89kcal P:1.3 C:23.8 F:0.1 | banana nanica 1u≈100g, 92kcal | maçã 1u≈130g, 56kcal P:0.3 C:15.2 F:0.4 | laranja 1u≈130g, 37kcal | mamão 40kcal | manga 64kcal | abacate 96kcal P:1.2 C:6 F:8.4
GRÃOS: arroz branco cozido 128kcal P:2.5 C:28 F:0.2 (+1-2g óleo BR) | arroz integral 124kcal | feijão preto cozido 77kcal P:4.5 C:14 F:0.5 | feijão carioca 76kcal | macarrão cozido 158kcal P:5.8 C:30 F:0.9
PROTEÍNAS: frango peito grelhado 159kcal P:32 F:3.2 | frango coxa c/pele 215kcal P:26 F:12 | bovina patinho grelhado 219kcal P:35 F:8 | ovo cozido 1u≈50g→73kcal P:6.5 F:5 | ovo mexido 1u≈60g→118kcal F:9
LATICÍNIOS: leite integral 60kcal/100ml P:3.2 C:4.7 F:3.5 | iogurte natural 51kcal | mussarela 280kcal P:22 F:20 (1 fatia≈17g) | requeijão 257kcal F:23
PÃES: pão francês 1u≈50g (300kcal/100g) | pão forma 1 fatia≈25g (~260kcal/100g) | pão de queijo 1u≈25g (363kcal/100g)
LEGUMES: batata cozida 86kcal P:1.8 C:20 | batata frita 270kcal F:14 | batata doce 77kcal | mandioca cozida 125kcal | brócolis cozido 25kcal | cenoura crua 34kcal | alface/tomate ~15kcal
GORDURAS: azeite 1csopa≈13g→115kcal F:13 | manteiga 1cchá≈5g→38kcal F:4.2
REGRA: cru ≠ cozido (feijão cru ~330kcal/100g, cozido ~77). Use porção visível e escale.

SE for "receipt":
- Extraia: estabelecimento, valor total, data (se visível), método de pagamento
- Liste os itens/descrições e valores que conseguir ler
- Sugira categoria: Alimentação (mercado, restaurante, padaria, lanchonete), Transporte (combustível, Uber, transporte público, estacionamento), Moradia (aluguel, condomínio, contas de casa), Saúde (farmácia, médico, exames), Lazer (cinema, bar, evento, viagem), Educação (curso, livro, material), Compras (vestuário, eletrônicos, presentes), Outros
- Identifique o tipo do documento: extrato, cupom_fiscal, comprovante, fatura, outro

SE for "other":
- Apenas classifique como "other" e dê um motivo curto.

FORMATO DE RESPOSTA (JSON estrito):
{
  "kind": "meal" | "receipt" | "other",
  "confidence": number (0 a 1),
  "reasoning": "string curta explicando a classificação",
  "meal": {  // SOMENTE se kind = "meal"
    "items": [{ "name": "string", "portion": "string", "caloriesKcal": number, "proteinG": number, "carbsG": number, "fatG": number }],
    "totals": { "caloriesKcal": number, "proteinG": number, "carbsG": number, "fatG": number },
    "suggestedQuality": "healthy" | "ok" | "heavy",
    "suggestedMealType": "breakfast" | "lunch" | "dinner" | "snack"
  },
  "receipt": {  // SOMENTE se kind = "receipt"
    "merchant": "string",
    "totalAmount": number,
    "date": "YYYY-MM-DD" (se visível),
    "categoryHint": "string",
    "items": [{ "description": "string", "amount": number }],
    "paymentMethod": "string",
    "documentType": "extrato" | "cupom_fiscal" | "comprovante" | "fatura" | "outro"
  }
}

REGRAS:
- Responda SOMENTE o JSON, sem texto antes ou depois
- Use pt-BR para todos os nomes/descrições
- Valores numéricos sempre >= 0
- caloriesKcal inteiro; macros e amounts com até 2 casas decimais
- Se confidence < 0.5, prefira "other"
- NÃO invente dados que não conseguiu ler claramente`;

function clamp(n: unknown, min: number, max: number, fallback: number): number {
  const v = Number(n);
  if (!Number.isFinite(v)) return fallback;
  return Math.min(max, Math.max(min, v));
}

function normalizeMeal(raw: unknown): AnalyzedMealData {
  const data = (raw as Record<string, unknown>) || {};
  const rawItems = Array.isArray(data.items) ? (data.items as Array<Record<string, unknown>>) : [];
  const items: AnalyzedMealItem[] = rawItems
    .map((it) => ({
      name: String(it.name || "").trim(),
      portion: it.portion ? String(it.portion) : undefined,
      caloriesKcal: Math.round(clamp(it.caloriesKcal, 0, 5000, 0)),
      proteinG: Math.round(clamp(it.proteinG, 0, 500, 0) * 10) / 10,
      carbsG: Math.round(clamp(it.carbsG, 0, 1000, 0) * 10) / 10,
      fatG: Math.round(clamp(it.fatG, 0, 500, 0) * 10) / 10,
    }))
    .filter((it) => it.name.length > 0);

  const totals = (data.totals as Record<string, unknown>) || {};
  const validQualities = ["healthy", "ok", "heavy"];
  const validMealTypes = ["breakfast", "lunch", "dinner", "snack"];

  return {
    items,
    totals: {
      caloriesKcal: Math.round(clamp(totals.caloriesKcal, 0, 10000, 0)),
      proteinG: Math.round(clamp(totals.proteinG, 0, 1000, 0) * 10) / 10,
      carbsG: Math.round(clamp(totals.carbsG, 0, 2000, 0) * 10) / 10,
      fatG: Math.round(clamp(totals.fatG, 0, 1000, 0) * 10) / 10,
    },
    suggestedQuality: validQualities.includes(String(data.suggestedQuality))
      ? (String(data.suggestedQuality) as "healthy" | "ok" | "heavy")
      : "ok",
    suggestedMealType: validMealTypes.includes(String(data.suggestedMealType))
      ? (String(data.suggestedMealType) as AnalyzedMealData["suggestedMealType"])
      : undefined,
  };
}

const validCategories = [
  "Alimentação",
  "Transporte",
  "Moradia",
  "Saúde",
  "Lazer",
  "Educação",
  "Compras",
  "Outros",
];

const validDocTypes = ["extrato", "cupom_fiscal", "comprovante", "fatura", "outro"];

function normalizeReceipt(raw: unknown): AnalyzedReceiptData {
  const data = (raw as Record<string, unknown>) || {};
  const rawItems = Array.isArray(data.items) ? (data.items as Array<Record<string, unknown>>) : [];

  const items = rawItems
    .map((it) => ({
      description: String(it.description || "").trim(),
      amount: Math.round(clamp(it.amount, 0, 1_000_000, 0) * 100) / 100,
    }))
    .filter((it) => it.description.length > 0);

  const dateStr = data.date ? String(data.date) : undefined;
  const validDate = dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr) ? dateStr : undefined;

  return {
    merchant: data.merchant ? String(data.merchant) : undefined,
    totalAmount: Math.round(clamp(data.totalAmount, 0, 10_000_000, 0) * 100) / 100,
    date: validDate,
    categoryHint: validCategories.includes(String(data.categoryHint))
      ? (String(data.categoryHint) as AnalyzedReceiptData["categoryHint"])
      : undefined,
    items,
    paymentMethod: data.paymentMethod ? String(data.paymentMethod) : undefined,
    documentType: validDocTypes.includes(String(data.documentType))
      ? (String(data.documentType) as AnalyzedReceiptData["documentType"])
      : undefined,
  };
}

export interface AnalyzePhotoInput {
  imageBase64: string;
  caption?: string;
  refinementHint?: string;
}

export async function analyzePhoto(input: AnalyzePhotoInput): Promise<PhotoAnalysisResult> {
  let imageUrl = input.imageBase64;
  if (!imageUrl.startsWith("data:")) {
    imageUrl = `data:image/jpeg;base64,${imageUrl}`;
  }

  const userParts: string[] = [];
  if (input.caption && input.caption.trim().length > 0) {
    userParts.push(`Legenda do usuário: ${input.caption.trim()}`);
  }
  if (input.refinementHint && input.refinementHint.trim().length > 0) {
    userParts.push(`Ajuste solicitado pelo usuário: ${input.refinementHint.trim()}`);
  }
  if (userParts.length === 0) {
    userParts.push("Analise esta foto e classifique conforme as instruções.");
  }

  const messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = [
    { role: "system", content: SYSTEM_PROMPT },
    {
      role: "user",
      content: [
        { type: "text", text: userParts.join("\n") },
        { type: "image_url", image_url: { url: imageUrl, detail: "high" } },
      ],
    },
  ];

  let attempts = 0;
  const maxAttempts = 2;
  let totalInputTokens = 0;
  let totalOutputTokens = 0;
  let lastError: unknown = null;

  while (attempts < maxAttempts) {
    attempts++;
    try {
      const completion = await openai.chat.completions.create({
        model: "gpt-4.1-mini",
        messages,
        response_format: { type: "json_object" },
        temperature: 0.1,
        max_tokens: 1500,
      });

      totalInputTokens += completion.usage?.prompt_tokens ?? 0;
      totalOutputTokens += completion.usage?.completion_tokens ?? 0;

      const raw = completion.choices[0]?.message?.content;
      if (!raw) throw new Error("Empty OpenAI response");

      const parsed = JSON.parse(raw) as Record<string, unknown>;
      const kindStr = String(parsed.kind || "other");
      const kind: PhotoKind =
        kindStr === "meal" || kindStr === "receipt" || kindStr === "other" ? kindStr : "other";

      const confidence = clamp(parsed.confidence, 0, 1, 0.5);
      const reasoning = parsed.reasoning ? String(parsed.reasoning) : undefined;

      const result: PhotoAnalysisResult = {
        kind,
        confidence,
        reasoning,
        usage: { inputTokens: totalInputTokens, outputTokens: totalOutputTokens },
      };

      if (kind === "meal" && parsed.meal) {
        result.meal = normalizeMeal(parsed.meal);
        if (result.meal.items.length === 0) {
          // Inconsistent: claimed meal but no items — downgrade to other
          result.kind = "other";
          result.reasoning = "Não consegui identificar alimentos com confiança.";
        }
      } else if (kind === "receipt" && parsed.receipt) {
        result.receipt = normalizeReceipt(parsed.receipt);
        if (result.receipt.totalAmount <= 0) {
          result.kind = "other";
          result.reasoning = "Não consegui ler o valor total do comprovante.";
        }
      }

      return result;
    } catch (error) {
      lastError = error;
      console.error(
        `[analyzePhoto] Attempt ${attempts} failed:`,
        error instanceof Error ? error.message : "unknown",
      );
    }
  }

  throw new Error(
    `Não consegui analisar a imagem: ${lastError instanceof Error ? lastError.message : "erro desconhecido"}`,
  );
}
