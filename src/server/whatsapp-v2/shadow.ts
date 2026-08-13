/**
 * Shadow mode — validação do Lu Brain v2 contra tráfego REAL sem risco.
 *
 * Quando WHATSAPP_V2_SHADOW=1, cada mensagem que o bot legado (v1) processa é
 * TAMBÉM processada pelo v2 em dry-run (nada é gravado no banco) e o par de
 * resultados é logado em JSONL para comparação offline. O usuário só recebe a
 * resposta do v1 — o v2 nunca responde, nunca bloqueia e nunca derruba o fluxo.
 *
 * Log em caminho ABSOLUTO fora do working tree (sobrevive a deploys blue/green):
 *   /home/ubuntu/logs/wpp-v2-shadow.jsonl
 *
 * Análise rápida das divergências:
 *   jq 'select(.v2Error or (.v1.reply != .v2.reply))' /home/ubuntu/logs/wpp-v2-shadow.jsonl
 */

import { appendFile, mkdir } from "fs/promises";
import { processMessageV2 } from "./orchestrator";

const SHADOW_LOG_DIR = "/home/ubuntu/logs";
const SHADOW_LOG_FILE = `${SHADOW_LOG_DIR}/wpp-v2-shadow.jsonl`;
const SHADOW_TIMEOUT_MS = 30_000;

export function isShadowEnabled(): boolean {
  return process.env.WHATSAPP_V2_SHADOW === "1";
}

export interface ShadowInput {
  userId: string;
  message: string;
  v1Actions: unknown;
  v1Reply: string;
}

export async function runShadowComparison(input: ShadowInput): Promise<void> {
  if (!isShadowEnabled()) return;

  const startedAt = Date.now();
  const base = {
    ts: new Date().toISOString(),
    userId: input.userId,
    message: input.message,
    v1: { actions: input.v1Actions, reply: input.v1Reply },
  };

  let record: Record<string, unknown>;
  let timer: NodeJS.Timeout | undefined;
  try {
    const result = await Promise.race([
      processMessageV2({ userId: input.userId, message: input.message, dryRun: true }),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("shadow timeout")), SHADOW_TIMEOUT_MS);
      }),
    ]);
    record = {
      ...base,
      v2: {
        toolCalls: result.toolCalls,
        reply: result.reply,
        model: result.model,
        usage: result.usage,
        notes: result.notes,
      },
      latencyMs: Date.now() - startedAt,
    };
  } catch (err) {
    record = {
      ...base,
      v2Error: err instanceof Error ? err.message : String(err),
      latencyMs: Date.now() - startedAt,
    };
  } finally {
    if (timer) clearTimeout(timer);
  }

  try {
    await mkdir(SHADOW_LOG_DIR, { recursive: true });
    await appendFile(SHADOW_LOG_FILE, JSON.stringify(record) + "\n", "utf8");
  } catch (err) {
    console.error("[wpp-v2-shadow] Falha ao gravar log:", err);
  }
}
