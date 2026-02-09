import OpenAI from "openai";
import type { MealPhotoEstimateInput, MealPhotoEstimateResult } from "@/types/meal-estimate";
import { normalizeEstimateResult } from "./normalizeEstimateResult";

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

const PLATE_SIZE_HINTS: Record<string, string> = {
  small: "Prato pequeno (~20cm). Porções menores que a média.",
  medium: "Prato médio (~24cm). Porções normais.",
  large: "Prato grande (~28cm) ou travessa. Porções maiores que a média.",
};

const SYSTEM_PROMPT = `Você é um assistente de estimativa nutricional. Analise a foto de uma refeição e estime calorias e macronutrientes.

REGRAS:
- Identifique cada alimento visível na imagem
- Estime a porção com base no tamanho do prato informado
- Estime calorias e macros (proteína, carboidrato, gordura) por item
- Calcule os totais
- Sugira a qualidade geral: "healthy" (saudável), "ok" (normal) ou "heavy" (pesada)
- Seja realista nas estimativas, não subestime nem superestime
- Use valores em gramas para macros e kcal para calorias
- Nomes dos alimentos em pt-BR

FORMATO DE RESPOSTA (JSON estrito):
{
  "items": [
    {
      "name": "string - nome do alimento em pt-BR",
      "estimatedPortion": "string - ex: 150g, 1 concha, 2 fatias",
      "caloriesKcal": number,
      "macros": {
        "proteinG": number,
        "carbsG": number,
        "fatG": number
      }
    }
  ],
  "totals": {
    "caloriesKcal": number,
    "macros": {
      "proteinG": number,
      "carbsG": number,
      "fatG": number
    }
  },
  "suggestedQuality": "healthy" | "ok" | "heavy"
}

REGRAS DO JSON:
- Responda SOMENTE com o JSON, sem texto antes ou depois
- Todos os números devem ser >= 0
- caloriesKcal deve ser inteiro
- macros com 1 casa decimal
- totals deve ser a soma dos itens`;

export async function estimateFromPhoto(
  input: MealPhotoEstimateInput
): Promise<{ result: MealPhotoEstimateResult; usage: { inputTokens: number; outputTokens: number } }> {
  const plateSizeHint = PLATE_SIZE_HINTS[input.plateSize] || PLATE_SIZE_HINTS.medium;

  let userText = `Tamanho do prato: ${plateSizeHint}`;
  if (input.description) {
    userText += `\nDescrição do usuário: ${input.description}`;
  }

  let imageUrl = input.imageBase64;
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
                  ? userText
                  : "A resposta anterior não foi um JSON válido. Retorne SOMENTE JSON estrito.\n\n" + userText,
            },
            {
              type: "image_url",
              image_url: { url: imageUrl, detail: "low" },
            },
          ],
        },
      ];

      const completion = await openai.chat.completions.create({
        model: "gpt-4o-mini",
        messages,
        response_format: { type: "json_object" },
        temperature: 0.3,
        max_tokens: 2000,
      });

      totalInputTokens += completion.usage?.prompt_tokens ?? 0;
      totalOutputTokens += completion.usage?.completion_tokens ?? 0;

      const raw = completion.choices[0]?.message?.content;
      if (!raw) throw new Error("Empty OpenAI response");

      const parsed = JSON.parse(raw);
      return {
        result: normalizeEstimateResult(parsed),
        usage: { inputTokens: totalInputTokens, outputTokens: totalOutputTokens },
      };
    } catch (error) {
      console.error(
        `[MealEstimate] Attempt ${attempts} failed:`,
        error instanceof Error ? error.message : "unknown"
      );
      if (attempts >= maxAttempts) {
        throw new Error("Não foi possível estimar a refeição. Tente novamente.");
      }
    }
  }

  throw new Error("Não foi possível estimar a refeição.");
}
