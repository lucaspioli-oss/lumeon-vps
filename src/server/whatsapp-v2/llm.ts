/**
 * Camada de LLM — PLUGÁVEL.
 *
 * Default: OpenAI com tool-calling nativo (function calling). Trocar para Claude
 * (Anthropic) ou outro provedor é reimplementar apenas `planWithTools` mantendo
 * a mesma assinatura. Usamos temperature 0 para eliminar o não-determinismo que
 * afligia o bot legado (a MESMA frase produzia classificações diferentes).
 */

import { openai } from "@/lib/openai";
import type { ChatTurn, PlanResult, ToolCall } from "./types";

/**
 * Modelo default. Forte em tool-calling (≫ gpt-4.1-nano do legado) e custo-viável
 * em escala: gpt-4.1-mini ($0,40/$1,60 por MTok) vs gpt-4o ($2,50/$10) — ~6× mais
 * barato com qualidade equivalente em extração estruturada via schemas.
 * Override por env WHATSAPP_V2_MODEL (ex: "gpt-4.1", "gpt-4o", modelos mais novos).
 */
export const DEFAULT_MODEL = process.env.WHATSAPP_V2_MODEL || "gpt-4.1-mini";

/** Definição de ferramenta no formato OpenAI (function calling). */
export interface ToolDef {
  name: string;
  description: string;
  parameters: Record<string, unknown>; // JSON Schema
}

export interface PlanInput {
  system: string;
  history: ChatTurn[];
  userMessage: string;
  tools: ToolDef[];
  model?: string;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Retry com backoff para 429 (rate limit) e 5xx — resiliência em produção. */
async function withRetry<T>(fn: () => Promise<T>, max = 3): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= max; attempt++) {
    try {
      return await fn();
    } catch (err: unknown) {
      lastErr = err;
      const status = (err as { status?: number })?.status;
      const retriable = status === 429 || status === 500 || status === 503;
      if (!retriable || attempt === max) throw err;
      // Tenta respeitar "try again in Xs"; senão backoff exponencial.
      const msg = (err as { message?: string })?.message || "";
      const m = msg.match(/try again in ([\d.]+)s/i);
      const waitMs = m ? Math.ceil(parseFloat(m[1]) * 1000) + 500 : Math.min(2000 * 2 ** attempt, 12000);
      await sleep(waitMs);
    }
  }
  throw lastErr;
}

function safeParseArgs(raw: string | undefined | null): Record<string, unknown> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/**
 * Planeja a resposta: dado o contexto, o modelo escolhe e preenche ferramentas.
 * Retorna SEMPRE ao menos uma tool call (se o modelo só responder texto, viramos
 * isso num `chat`).
 */
export async function planWithTools(input: PlanInput): Promise<PlanResult> {
  const model = input.model || DEFAULT_MODEL;

  const messages: Array<{ role: "system" | "user" | "assistant"; content: string }> = [
    { role: "system", content: input.system },
    ...input.history.map((h) => ({ role: h.role, content: h.content })),
    { role: "user", content: input.userMessage },
  ];

  const completion = await withRetry(() =>
    openai.chat.completions.create({
      model,
      messages,
      tools: input.tools.map((t) => ({
        type: "function" as const,
        function: { name: t.name, description: t.description, parameters: t.parameters },
      })),
      tool_choice: "auto",
      parallel_tool_calls: true,
      temperature: 0,
      max_tokens: 1500,
    }),
  );

  const choice = completion.choices[0]?.message;
  const usage = {
    inputTokens: completion.usage?.prompt_tokens ?? 0,
    outputTokens: completion.usage?.completion_tokens ?? 0,
  };

  const toolCalls: ToolCall[] = [];
  for (const tc of choice?.tool_calls ?? []) {
    if (tc.type !== "function") continue;
    toolCalls.push({
      id: tc.id,
      name: tc.function.name,
      args: safeParseArgs(tc.function.arguments),
    });
  }

  // Se o modelo só devolveu texto, tratamos como um chat.
  const assistantText = choice?.content?.trim() || undefined;
  if (toolCalls.length === 0 && assistantText) {
    toolCalls.push({ name: "chat", args: { response: assistantText } });
  }

  return { toolCalls, assistantText, usage, model };
}
