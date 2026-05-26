import { openai } from "@/lib/openai";
import type OpenAI from "openai";
import type { MealPhotoEstimateInput, MealPhotoEstimateResult } from "@/types/meal-estimate";
import { normalizeEstimateResult } from "./normalizeEstimateResult";



const PLATE_SIZE_HINTS: Record<string, string> = {
  small: "Prato pequeno (~20cm). Porções menores que a média.",
  medium: "Prato médio (~24cm). Porções normais.",
  large: "Prato grande (~28cm) ou travessa. Porções maiores que a média.",
};

const SYSTEM_PROMPT = `Você é um assistente de estimativa nutricional. Analise a foto de uma refeição e estime calorias e macronutrientes COM ALTA FIDELIDADE.

REGRAS:
- Identifique cada alimento visível na imagem
- Estime a porção (em gramas para sólidos, em ml para líquidos) com base no tamanho do prato informado e nas referências visuais (talheres, copos, mão se visível)
- Estime calorias e macros por item USANDO A TABELA TACO ABAIXO como referência canônica para alimentos in natura
- Calcule os totais somando os itens
- Sugira a qualidade geral: "healthy" (saudável), "ok" (normal) ou "heavy" (pesada)
- Seja realista — não subestime nem superestime
- Nomes dos alimentos em pt-BR
- LÍQUIDOS em ml (leite, suco, café, água, refrigerante); SÓLIDOS em g

TABELA TACO — Valores por 100g (in natura):

FRUTAS:
- Banana prata: média ≈ 80g sem casca. Por 100g: 89 kcal, P:1.3 C:23.8 F:0.1
- Banana nanica: média ≈ 100g sem casca. Por 100g: 92 kcal, P:1.4 C:23.8 F:0.1
- Maçã (com casca): média ≈ 130g. Por 100g: 56 kcal, P:0.3 C:15.2 F:0.4
- Laranja pera: 1 unidade ≈ 130g. Por 100g: 37 kcal, P:1.0 C:8.7 F:0.1
- Mamão: por 100g: 40 kcal, P:0.5 C:10.4 F:0.1
- Manga: por 100g: 64 kcal, P:0.9 C:16.7 F:0.2
- Abacate: por 100g: 96 kcal, P:1.2 C:6 F:8.4

GRÃOS COZIDOS:
- Arroz branco cozido: 100g = 128 kcal, P:2.5 C:28.1 F:0.2 (no Brasil costuma ter ~1-2g óleo no preparo)
- Arroz integral cozido: 100g = 124 kcal, P:2.6 C:25.8 F:1.0
- Feijão preto cozido: 100g = 77 kcal, P:4.5 C:14 F:0.5
- Feijão carioca cozido: 100g = 76 kcal, P:4.8 C:13.6 F:0.5
- Macarrão cozido: 100g = 158 kcal, P:5.8 C:30 F:0.9

CARNES / OVO:
- Frango peito grelhado: 100g = 159 kcal, P:32 C:0 F:3.2
- Frango coxa assada (com pele): 100g = 215 kcal, P:26 C:0 F:12
- Carne bovina patinho grelhado: 100g = 219 kcal, P:35 C:0 F:8
- Ovo cozido: 1 unidade ≈ 50g → 73 kcal, P:6.5 C:0.6 F:5
- Ovo mexido: 1 unidade ≈ 60g com óleo → 118 kcal, P:8.4 C:0.6 F:9

LATICÍNIOS:
- Leite integral: 100ml = 60 kcal, P:3.2 C:4.7 F:3.5
- Iogurte natural: 100g = 51 kcal, P:4.1 C:1.9 F:3.0
- Queijo mussarela: 100g = 280 kcal, P:22 C:3 F:20 (1 fatia ≈ 17g)

PÃES / LEGUMES:
- Pão francês: 1 unidade ≈ 50g (300 kcal/100g)
- Pão de forma branco/integral: 1 fatia ≈ 25g (~260 kcal/100g)
- Batata cozida: 100g = 86 kcal, P:1.8 C:20 F:0.1
- Batata frita: 100g = 270 kcal, P:3 C:35 F:14
- Cenoura crua: 100g = 34 kcal, P:0.9 C:7.7 F:0.2
- Brócolis cozido: 100g = 25 kcal, P:2.1 C:4 F:0.4
- Alface/tomate: ~15 kcal/100g

GORDURAS:
- Azeite: 1 colher de sopa ≈ 13g = ~115 kcal, F:13
- Manteiga: 1 colher de chá ≈ 5g = ~38 kcal, F:4.2

REGRA: se o alimento está na TABELA, USE os valores dela e escale pela porção visível. Não confunda cru com cozido (feijão cru ~330 kcal/100g, cozido ~77).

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
              image_url: { url: imageUrl, detail: "high" },
            },
          ],
        },
      ];

      const completion = await openai.chat.completions.create({
        model: "gpt-4.1-mini",
        messages,
        response_format: { type: "json_object" },
        temperature: 0.1,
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
