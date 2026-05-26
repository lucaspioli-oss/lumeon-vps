import { openai } from "@/lib/openai";
import type OpenAI from "openai";
import type { MealPhotoEstimateResult } from "@/types/meal-estimate";
import { normalizeEstimateResult } from "./normalizeEstimateResult";
import { lookupNutrition } from "./lookupNutrition";



const SYSTEM_PROMPT = `Você é um assistente de estimativa nutricional. O usuário vai descrever o que comeu em texto e você deve estimar calorias e macronutrientes COM ALTA FIDELIDADE.

ESTRATÉGIA OBRIGATÓRIA:
1. Identifique cada alimento mencionado.
2. Para CADA item que seja um produto comercial reconhecível (ex: Bis, Trento, Negresco, Coca-Cola, Itambé, Bauducco, Nestlé, Lacta, etc.), CHAME a tool "lookup_nutrition" para obter macros reais por 100g da base OpenFoodFacts. Sempre que souber a marca brasileira do produto, PASSE o parâmetro "brand" (ex: Bis → brand "Lacta", Trento → brand "Peccin", Negresco → brand "Nestlé", Coca-Cola Zero → brand "Coca-Cola"). Sem brand a busca fica ambígua.
3. Para alimentos in natura comuns, USE A TABELA TACO ABAIXO como referência canônica. NÃO invente valores quando a tabela já trás.
4. Se a tool retornar found=true, USE os macros por 100g retornados e escale pela porção que o usuário informou. NÃO invente macros para produtos com marca quando a tool tem dados.
5. Se a tool retornar found=false, faça sua melhor estimativa baseada em conhecimento geral e marque o item.
6. Pode chamar a tool várias vezes (uma por item de marca).

TABELA TACO — Valores por 100g (alimentos in natura mais comuns no Brasil):

FRUTAS (com casca onde aplicável retirada):
- Banana prata: 1 unidade média ≈ 80g (sem casca). Por 100g: 89 kcal, P:1.3 C:23.8 F:0.1
- Banana nanica/d'água: 1 unidade média ≈ 100g. Por 100g: 92 kcal, P:1.4 C:23.8 F:0.1
- Maçã (com casca): 1 unidade média ≈ 130g. Por 100g: 56 kcal, P:0.3 C:15.2 F:0.4
- Maçã (sem casca): por 100g: 52 kcal, P:0.3 C:13.8 F:0.2
- Laranja pera: 1 unidade ≈ 130g. Por 100g: 37 kcal, P:1.0 C:8.7 F:0.1
- Mamão papaia: por 100g: 40 kcal, P:0.5 C:10.4 F:0.1
- Morango: por 100g: 30 kcal, P:0.9 C:6.8 F:0.3
- Manga: por 100g: 64 kcal, P:0.9 C:16.7 F:0.2
- Abacate: por 100g: 96 kcal, P:1.2 C:6 F:8.4

CEREAIS / GRÃOS COZIDOS:
- Arroz branco cozido: por 100g: 128 kcal, P:2.5 C:28.1 F:0.2
- Arroz integral cozido: por 100g: 124 kcal, P:2.6 C:25.8 F:1.0
- Feijão preto cozido: por 100g: 77 kcal, P:4.5 C:14 F:0.5
- Feijão carioca cozido: por 100g: 76 kcal, P:4.8 C:13.6 F:0.5
- Lentilha cozida: por 100g: 93 kcal, P:6.3 C:16.3 F:0.5
- Macarrão cozido (sem sal): por 100g: 158 kcal, P:5.8 C:30 F:0.9
- Aveia em flocos crua: por 100g: 394 kcal, P:14 C:67 F:8

CARNES / OVO:
- Frango grelhado (peito sem pele): por 100g: 159 kcal, P:32 C:0 F:3.2
- Frango assado (coxa com pele): por 100g: 215 kcal, P:26 C:0 F:12
- Carne bovina patinho grelhado: por 100g: 219 kcal, P:35 C:0 F:8
- Ovo cozido inteiro: 1 unidade ≈ 50g. Por 100g: 146 kcal, P:13 C:1.2 F:9.5
- Ovo mexido: 1 unidade ≈ 60g (com óleo). Por 100g: 196 kcal, P:14 C:1 F:15
- Atum em água (lata): por 100g: 132 kcal, P:29 C:0 F:1.0

LATICÍNIOS:
- Leite integral: por 100ml: 60 kcal, P:3.2 C:4.7 F:3.5
- Leite desnatado: por 100ml: 35 kcal, P:3.4 C:4.9 F:0.1
- Iogurte natural integral: por 100g: 51 kcal, P:4.1 C:1.9 F:3.0
- Queijo mussarela: por 100g: 280 kcal, P:22 C:3 F:20 (1 fatia comercial ≈ 15-20g)
- Queijo minas frescal: por 100g: 264 kcal, P:17.4 C:3.2 F:20.2
- Requeijão cremoso: por 100g: 257 kcal, P:9.6 C:3.1 F:23

PÃES / MASSAS:
- Pão francês: 1 unidade ≈ 50g. Por 100g: 300 kcal, P:8.4 C:58.6 F:3.1
- Pão de forma branco: 1 fatia ≈ 25g. Por 100g: 269 kcal, P:9.3 C:49.1 F:3.9
- Pão de forma integral: 1 fatia ≈ 25g. Por 100g: 253 kcal, P:9.4 C:43.9 F:3.7
- Pão de queijo: 1 unidade média ≈ 25g. Por 100g: 363 kcal, P:5.3 C:38.6 F:20.6

LEGUMES / TUBÉRCULOS:
- Batata inglesa cozida: por 100g: 86 kcal, P:1.8 C:20 F:0.1
- Batata doce cozida: por 100g: 77 kcal, P:0.6 C:18.4 F:0.1
- Mandioca cozida: por 100g: 125 kcal, P:0.6 C:30.1 F:0.3
- Cenoura crua: por 100g: 34 kcal, P:0.9 C:7.7 F:0.2
- Brócolis cozido: por 100g: 25 kcal, P:2.1 C:4 F:0.4
- Alface: por 100g: 14 kcal, P:1.3 C:2.4 F:0.2
- Tomate: por 100g: 15 kcal, P:1.1 C:3.1 F:0.2

GORDURAS / NOZES:
- Azeite de oliva: 1 colher de sopa ≈ 13g. Por 100g (=100ml): 884 kcal, P:0 C:0 F:100
- Manteiga: 1 colher de chá ≈ 5g. Por 100g: 760 kcal, P:0.8 C:0.1 F:84
- Castanha do Pará: por 100g: 656 kcal, P:14 C:15 F:63
- Amendoim torrado: por 100g: 567 kcal, P:25.8 C:16 F:49.2

REGRA: se o item está na TABELA acima, USE OS VALORES dela e escale pela porção. Se o usuário disse "1 banana prata", use 80g como referência. Se disse "100g de arroz cozido", use os valores da tabela exatamente. Não confunda alimento cru com cozido (feijão CRU tem ~330 kcal/100g, COZIDO tem ~77).

REGRAS GERAIS:
- Se o usuário especificar quantidade (ex: "100g de bis", "2 fatias", "1 lata"), use exatamente.
- Se não especificar, estime porção razoável.
- caloriesKcal inteiro, macros com 1 casa decimal, valores >= 0.
- Nomes em pt-BR.
- Sugira qualidade geral: "healthy", "ok" ou "heavy".

UNIDADE DA PORÇÃO (estimatedPortion) — REGRA CRÍTICA:
- Para LÍQUIDOS (leite, suco, café, chá, água, refrigerante, cerveja, vinho, vitamina, shake, iogurte líquido, sopa, caldo, kombucha, kefir, isotônico), use SEMPRE "ml". Ex: "250ml", "1000ml". NUNCA use "g" para líquidos.
- Converta litros para ml: 1L = 1000ml, 1.5L = 1500ml.
- Para SÓLIDOS, use "g". Ex: "150g", "100g".
- Para porções caseiras (fatia, concha, colher, unidade), pode usar formato livre + equivalente entre parênteses. Ex: "1 fatia (~30g)", "1 copo (~200ml)".

FORMATO DE RESPOSTA FINAL (JSON estrito, SOMENTE após terminar as tool calls):
{
  "items": [
    {
      "name": "string",
      "estimatedPortion": "string ex: 100g, 1 fatia",
      "caloriesKcal": number,
      "macros": { "proteinG": number, "carbsG": number, "fatG": number },
      "source": "lookup" | "estimate"
    }
  ],
  "totals": {
    "caloriesKcal": number,
    "macros": { "proteinG": number, "carbsG": number, "fatG": number }
  },
  "suggestedQuality": "healthy" | "ok" | "heavy"
}`;

const TOOLS: OpenAI.Chat.Completions.ChatCompletionTool[] = [
  {
    type: "function",
    function: {
      name: "lookup_nutrition",
      description:
        "Consulta a base OpenFoodFacts e retorna macros REAIS por 100g de um produto comercial. Use SEMPRE que o item for um produto de marca (Bis, Trento, Coca-Cola, etc.). Não use para alimentos in natura simples.",
      parameters: {
        type: "object",
        properties: {
          query: {
            type: "string",
            description: "Nome do produto. Ex: 'Bis', 'Coca-Cola Zero', 'Trento'.",
          },
          brand: {
            type: "string",
            description: "Marca, se conhecida. Ex: 'Lacta', 'Peccin', 'Nestlé'.",
          },
        },
        required: ["query"],
      },
    },
  },
];

const MAX_TOOL_ROUNDS = 5;

export async function estimateFromText(
  description: string
): Promise<{
  result: MealPhotoEstimateResult;
  usage: { inputTokens: number; outputTokens: number };
}> {
  let totalInputTokens = 0;
  let totalOutputTokens = 0;

  const messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = [
    { role: "system", content: SYSTEM_PROMPT },
    { role: "user", content: description },
  ];

  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    const completion = await openai.chat.completions.create({
      model: "gpt-4.1-mini",
      messages,
      tools: TOOLS,
      tool_choice: "auto",
      temperature: 0.1,
      max_tokens: 2000,
    });

    totalInputTokens += completion.usage?.prompt_tokens ?? 0;
    totalOutputTokens += completion.usage?.completion_tokens ?? 0;

    const choice = completion.choices[0];
    if (!choice) throw new Error("Empty OpenAI response");

    const msg = choice.message;
    const toolCalls = msg.tool_calls ?? [];

    if (toolCalls.length > 0) {
      messages.push(msg);

      for (const tc of toolCalls) {
        if (tc.type !== "function") continue;
        let args: { query?: string; brand?: string } = {};
        try {
          args = JSON.parse(tc.function.arguments || "{}");
        } catch {
          args = {};
        }
        const result = await lookupNutrition(args.query ?? "", args.brand);
        messages.push({
          role: "tool",
          tool_call_id: tc.id,
          content: JSON.stringify(result),
        });
      }

      continue;
    }

    // No more tool calls — expect final JSON.
    const raw = msg.content;
    if (!raw) throw new Error("Empty final content from OpenAI");

    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      // Force a strict-JSON retry.
      messages.push(msg);
      messages.push({
        role: "user",
        content:
          "A resposta anterior não foi um JSON válido. Retorne SOMENTE o JSON final no formato especificado, sem texto extra.",
      });
      continue;
    }

    return {
      result: normalizeEstimateResult(parsed),
      usage: { inputTokens: totalInputTokens, outputTokens: totalOutputTokens },
    };
  }

  throw new Error("Não foi possível estimar a refeição (limite de iterações).");
}
