import { openai } from "@/lib/openai";
import type OpenAI from "openai";



export interface LabelExtractionResult {
  productName: string;
  brand?: string;
  servingSize?: string;
  per100g: boolean;
  caloriesKcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
}

const SYSTEM_PROMPT = `Você é um assistente de extração de dados nutricionais. Analise a foto de uma tabela nutricional de um produto alimentício e extraia os dados.

REGRAS:
- Extraia o nome do produto SOMENTE se estiver legível na imagem. NUNCA invente ou use um nome genérico ("Produto", "Alimento" etc.) — a foto normalmente mostra só a tabela, sem o nome; nesse caso use null
- Extraia a marca se visível
- Prefira valores POR PORÇÃO quando disponíveis
- Se só houver valores por 100g, use esses e indique per100g: true
- Extraia: calorias (kcal), proteína (g), carboidratos (g), gordura total (g)
- Extraia o tamanho da porção (ex: "30g", "1 unidade (40g)")
- Se não conseguir ler algum valor, use 0
- Nomes em pt-BR

FORMATO DE RESPOSTA (JSON estrito):
{
  "productName": "string ou null - nome do produto; null se não estiver visível/legível",
  "brand": "string ou null - marca",
  "servingSize": "string ou null - tamanho da porção",
  "per100g": boolean,
  "caloriesKcal": number,
  "proteinG": number,
  "carbsG": number,
  "fatG": number
}

REGRAS DO JSON:
- Responda SOMENTE com o JSON, sem texto antes ou depois
- Todos os números devem ser >= 0
- caloriesKcal deve ser inteiro
- macros com 1 casa decimal`;

export async function estimateFromLabel(
  imageBase64: string
): Promise<{ result: LabelExtractionResult; usage: { inputTokens: number; outputTokens: number } }> {
  let imageUrl = imageBase64;
  if (!imageUrl.startsWith("data:")) {
    imageUrl = `data:image/jpeg;base64,${imageUrl}`;
  }

  let attempts = 0;
  const maxAttempts = 2;
  let totalInputTokens = 0;
  let totalOutputTokens = 0;

  while (attempts < maxAttempts) {
    attempts++;
    try {
      const messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = [
        { role: "system", content: SYSTEM_PROMPT },
        {
          role: "user",
          content: [
            {
              type: "text",
              text:
                attempts === 1
                  ? "Extraia os dados nutricionais desta tabela nutricional."
                  : "A resposta anterior não foi um JSON válido. Retorne SOMENTE JSON estrito.",
            },
            {
              type: "image_url",
              image_url: { url: imageUrl, detail: "high" },
            },
          ],
        },
      ];

      const completion = await openai.chat.completions.create({
        model: "gpt-4.1-nano",
        messages,
        response_format: { type: "json_object" },
        temperature: 0.1,
        max_tokens: 1000,
      });

      totalInputTokens += completion.usage?.prompt_tokens ?? 0;
      totalOutputTokens += completion.usage?.completion_tokens ?? 0;

      const raw = completion.choices[0]?.message?.content;
      if (!raw) throw new Error("Empty OpenAI response");

      const parsed = JSON.parse(raw);

      // Nome vazio quando a IA não leu um nome real: o cliente exibe o campo em
      // branco como obrigatório em vez de salvar um "Produto" genérico.
      const rawName = parsed.productName ? String(parsed.productName).trim() : "";
      const isGenericName = /^(produto|alimento|item)s?$/i.test(rawName);

      const result: LabelExtractionResult = {
        productName: isGenericName ? "" : rawName,
        brand: parsed.brand ? String(parsed.brand) : undefined,
        servingSize: parsed.servingSize ? String(parsed.servingSize) : undefined,
        per100g: !!parsed.per100g,
        caloriesKcal: Math.round(Math.max(0, Number(parsed.caloriesKcal) || 0)),
        proteinG: Math.round(Math.max(0, Number(parsed.proteinG) || 0) * 10) / 10,
        carbsG: Math.round(Math.max(0, Number(parsed.carbsG) || 0) * 10) / 10,
        fatG: Math.round(Math.max(0, Number(parsed.fatG) || 0) * 10) / 10,
      };

      return {
        result,
        usage: { inputTokens: totalInputTokens, outputTokens: totalOutputTokens },
      };
    } catch (error) {
      console.error(
        `[LabelEstimate] Attempt ${attempts} failed:`,
        error instanceof Error ? error.message : "unknown"
      );
      if (attempts >= maxAttempts) {
        throw new Error("Não foi possível ler a tabela nutricional. Tente novamente.");
      }
    }
  }

  throw new Error("Não foi possível ler a tabela nutricional.");
}
