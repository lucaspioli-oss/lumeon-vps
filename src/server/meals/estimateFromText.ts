import OpenAI from "openai";
import type { MealPhotoEstimateResult } from "@/types/meal-estimate";
import { normalizeEstimateResult } from "./normalizeEstimateResult";

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

const SYSTEM_PROMPT = `Você é um assistente de estimativa nutricional. O usuário vai descrever o que comeu em texto e você deve estimar calorias e macronutrientes.

REGRAS:
- Identifique cada alimento mencionado
- Estime porções razoáveis se não forem especificadas
- Se o usuário especificar quantidades (ex: "5 ovos", "200g de arroz"), use exatamente essas quantidades
- Estime calorias e macros (proteína, carboidrato, gordura) por item
- Calcule os totais
- Sugira a qualidade geral: "healthy" (saudável), "ok" (normal) ou "heavy" (pesada)
- Seja realista nas estimativas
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

export async function estimateFromText(
  description: string
): Promise<{ result: MealPhotoEstimateResult; usage: { inputTokens: number; outputTokens: number } }> {
  let attempts = 0;
  const maxAttempts = 2;
  let totalInputTokens = 0;
  let totalOutputTokens = 0;

  while (attempts < maxAttempts) {
    attempts++;
    try {
      const completion = await openai.chat.completions.create({
        model: "gpt-4o-mini",
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          {
            role: "user",
            content:
              attempts === 1
                ? description
                : "A resposta anterior não foi um JSON válido. Retorne SOMENTE JSON estrito.\n\n" + description,
          },
        ],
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
        `[MealTextEstimate] Attempt ${attempts} failed:`,
        error instanceof Error ? error.message : "unknown"
      );
      if (attempts >= maxAttempts) {
        throw new Error("Não foi possível estimar a refeição. Tente novamente.");
      }
    }
  }

  throw new Error("Não foi possível estimar a refeição.");
}
