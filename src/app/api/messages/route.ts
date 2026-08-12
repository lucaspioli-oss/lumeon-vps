import { NextRequest, NextResponse } from "next/server";
import { requireActivePlan } from "@/lib/require-plan";
import { openai } from "@/lib/openai";
import { logAiUsage, calculateChatCostCents, calculateTtsCostCents } from "@/lib/ai-usage";
import {
  getUserContext,
  getSystemPrompt,
  resolveWeekdayInActions,
  resolveRelativeDateInActions,
  invalidateUserContextCache,
} from "@/lib/user-context";
import {
  getRecentHistory,
  saveMessages,
  clearChannelHistory,
  countUserMessagesSince,
} from "@/lib/lu-history";
import { checkRateLimit } from "@/lib/rate-limiter";
import { incrementCounter, recordLatency } from "@/lib/metrics";
import { transcribeAudio } from "@/lib/voice-transcribe";
import { normalizeTTSText, ttsSpeedForLocale } from "@/lib/tts-normalize";
import {
  normalizeLocale,
  whisperLanguage,
  localeDirective,
  generateLocalizedTextResponse,
} from "@/lib/messages-i18n";

// Modelo conversacional do Hub de Mensagens. Configurável por env (MESSAGES_CHAT_MODEL)
// para ajustar custo/qualidade. Default = gpt-4.1-mini: chat rico e focado no app, mas
// ~3-4x mais rápido e ~5x mais barato que o gpt-4.1 (que, com o system prompt de ~18k
// tokens, levava 30-40s/turno — UX inviável p/ chat). A extração de actions é idêntica
// (a voz faz o mesmo com nano). Suba p/ "gpt-4.1" via env se quiser o topo de qualidade.
const CHAT_MODEL = process.env.MESSAGES_CHAT_MODEL || "gpt-4.1-mini";

// Anti-spam por minuto (in-memory; tudo bem resetar no blue/green).
const SPAM_MAX_PER_MIN = 15;
const SPAM_WINDOW_MS = 60_000;

// Teto diário FOLGADO, com backing DURÁVEL (conta mensagens do canal no DB nas
// últimas 24h — sobrevive ao blue/green). NÃO é o teto de 15/dia da voz.
const DAILY_LIMIT = Number(process.env.MESSAGES_DAILY_LIMIT || 100);
const DAY_MS = 86_400_000;

const CHANNEL = "messages" as const;

/**
 * POST /api/messages — Hub de Mensagens (chat estilo ChatGPT/Gemini do app Flutter).
 *
 * Endpoint NOVO, independente de /api/voice/process (que fica intacto). Reusa o mesmo
 * pipeline STT→LLM→actions[] da voz, mas: conversa ISOLADA por canal (`messages`),
 * rate limit próprio (anti-spam + teto diário durável), modelo conversacional, i18n
 * (pt/en/es) e expõe `displayText` (markdown rico p/ a bolha) além do `spokenResponse`.
 *
 * Request:
 *  - Texto: application/json { text, locale, voice?, reset? }
 *  - Áudio: multipart/form-data { audio, locale, voice?, reset? }
 *  - voice ausente → sem TTS (JSON). voice:"nova" → combined mode (MP3 no corpo).
 *  - reset:true → limpa o histórico server-side do canal antes de processar o turno.
 */
export async function POST(request: NextRequest) {
  const requestStart = performance.now();
  try {
    // Auth + gating de plano (ativo/trial), igual à voz. Lê o plano direto do DB.
    const gate = await requireActivePlan();
    if (gate.blocked) return gate.response;
    const userId = gate.session.user!.id as string;

    incrementCounter("messages_requests_total");

    // Anti-spam por minuto
    const rl = checkRateLimit("messages_spam", userId, SPAM_MAX_PER_MIN, SPAM_WINDOW_MS);
    if (!rl.allowed) {
      incrementCounter("messages_rate_limited_total");
      return NextResponse.json(
        { error: "Muitas mensagens em sequência. Aguarde alguns segundos.", retryAfterMs: rl.retryAfterMs },
        { status: 429 },
      );
    }

    // ─── Parse do request ──────────────────────────────────────────────
    const contentType = request.headers.get("content-type") || "";
    const isJson = contentType.includes("application/json");

    let text: string | null = null;
    let audioBuf: Buffer | null = null;
    let audioMime = "";
    let voiceForTTS: string | null = null;
    let localeRaw: unknown = null;
    let reset = false;

    if (isJson) {
      const body = await request.json();
      text = (body.text || "").trim();
      voiceForTTS = body.voice || null;
      localeRaw = body.locale;
      reset = body.reset === true || body.reset === "true";
      if (!text) {
        return NextResponse.json({ error: "No text provided" }, { status: 400 });
      }
    } else {
      const formData = await request.formData();
      const audioFile = formData.get("audio") as File | null;
      voiceForTTS = (formData.get("voice") as string) || null;
      localeRaw = formData.get("locale");
      const resetField = formData.get("reset");
      reset = resetField === "true" || resetField === "1";

      if (!audioFile || audioFile.size === 0) {
        return NextResponse.json({ error: "No audio provided" }, { status: 400 });
      }
      if (audioFile.size > 10 * 1024 * 1024) {
        return NextResponse.json({ error: "Audio too large" }, { status: 400 });
      }
      audioBuf = Buffer.from(await audioFile.arrayBuffer());
      audioMime = audioFile.type;
    }

    const locale = normalizeLocale(localeRaw);

    // ─── Teto diário durável (antes de qualquer custo de OpenAI) ────────
    const since = new Date(Date.now() - DAY_MS);
    const usedToday = await countUserMessagesSince(userId, CHANNEL, since);
    if (usedToday >= DAILY_LIMIT) {
      incrementCounter("messages_daily_limited_total");
      return NextResponse.json(
        { error: "Você atingiu o limite diário do chat. Tente novamente amanhã!", limitReached: true },
        { status: 429 },
      );
    }

    // ─── reset:true → nova conversa (limpa histórico do canal) ──────────
    if (reset) {
      await clearChannelHistory(userId, CHANNEL).catch((err) =>
        console.error("[messages] Failed to reset channel history:", err),
      );
    }

    // Context + histórico (FILTRADO por canal — não herda voz/WhatsApp). Disparados
    // após o reset para refletir o estado limpo.
    const userContextPromise = getUserContext(userId, true);
    const historyPromise = getRecentHistory(userId, 40, CHANNEL);

    // ─── Transcrição (áudio) ────────────────────────────────────────────
    if (audioBuf) {
      text = await transcribeAudio(audioBuf, audioMime, whisperLanguage(locale));
      if (!text || text.trim().length === 0) {
        return NextResponse.json({
          ok: true,
          transcription: "",
          displayText: "",
          spokenResponse: "",
          actions: [],
          action: { type: "unknown", text: "" },
          meta: { model: CHAT_MODEL, promptTokens: 0, completionTokens: 0 },
        });
      }
    }

    // ─── Contexto + histórico ───────────────────────────────────────────
    const contextStart = performance.now();
    const [userContext, history] = await Promise.all([userContextPromise, historyPromise]);
    const contextMs = Math.round(performance.now() - contextStart);

    const today = new Date().toISOString().split("T")[0];
    const messages: { role: "system" | "user" | "assistant"; content: string }[] = [
      { role: "system", content: getSystemPrompt(today, userContext) + localeDirective(locale) },
    ];
    for (const msg of history) {
      messages.push({ role: msg.role, content: msg.content });
    }
    messages.push({ role: "user", content: text! });

    // ─── LLM (mesma extração de actions[] da voz) ───────────────────────
    const llmStart = performance.now();
    const completion = await openai.chat.completions.create({
      model: CHAT_MODEL,
      messages,
      response_format: { type: "json_object" },
      temperature: 0.4,
      max_tokens: 1000,
    });
    const llmMs = Math.round(performance.now() - llmStart);

    const raw = completion.choices[0]?.message?.content;
    let actions: Record<string, unknown>[];
    try {
      const parsed = JSON.parse(raw || "{}");
      if (Array.isArray(parsed.actions)) {
        actions = parsed.actions;
      } else if (parsed.type) {
        actions = [parsed];
      } else {
        actions = [{ type: "unknown", text }];
      }
    } catch {
      actions = [{ type: "unknown", text }];
    }

    // Pós-processamento idêntico ao da voz (determinístico, sobrepõe o LLM).
    resolveWeekdayInActions(actions, text!);
    resolveRelativeDateInActions(actions, text!, today);
    for (const a of actions) {
      if (a.type === "event" && a.recurrenceEnd) delete a.recurrenceEnd;
    }

    const hasMutatingAction = actions.some(
      (a) => a.type !== "chat" && a.type !== "unknown" && a.type !== "navigate",
    );
    if (hasMutatingAction) invalidateUserContextCache(userId);

    // displayText = markdown rico p/ a bolha. spokenResponse = curto, normalizado p/ TTS.
    const displayText = actions.map((a) => generateLocalizedTextResponse(a, locale)).join("\n\n");
    const spokenResponse = actions
      .map((a) => normalizeTTSText(generateLocalizedTextResponse(a, locale), locale))
      .join(". ");
    const firstAction = actions[0] || { type: "unknown", text };

    const promptTokens = completion.usage?.prompt_tokens ?? 0;
    const completionTokens = completion.usage?.completion_tokens ?? 0;

    // Log de uso (non-blocking)
    logAiUsage({
      userId,
      type: "messages_chat",
      inputTokens: promptTokens,
      outputTokens: completionTokens,
      costCentsOverride: calculateChatCostCents(CHAT_MODEL, promptTokens, completionTokens),
      metadata: {
        source: isJson ? "text" : "audio",
        locale,
        model: CHAT_MODEL,
        actionTypes: actions.map((a) => a.type),
      },
    }).catch(() => {});

    // Persiste no histórico do canal (non-blocking)
    saveMessages({
      userId,
      channel: CHANNEL,
      userMessage: text!,
      assistantMessage: displayText,
      actions: actions.length > 0 ? actions : null,
    }).catch((err) => console.error("[messages] Failed to save history:", err));

    // ─── Combined mode: voice presente → devolve TTS no corpo ───────────
    if (voiceForTTS) {
      try {
        const ttsStart = performance.now();
        // Cliente nativo (Flutter/Dart) toca MP3; web tocaria PCM (Web Audio).
        const isNativeClient = (request.headers.get("user-agent") || "").includes("Dart");
        const ttsFormat: "mp3" | "pcm" = isNativeClient ? "mp3" : "pcm";
        const ttsContentType = isNativeClient ? "audio/mpeg" : "audio/pcm";
        const ttsResponse = await openai.audio.speech.create({
          model: "tts-1",
          voice: voiceForTTS as "nova" | "onyx" | "alloy" | "coral" | "echo" | "fable" | "shimmer",
          input: spokenResponse,
          response_format: ttsFormat,
          speed: ttsSpeedForLocale(locale),
        });

        logAiUsage({
          userId,
          type: "messages_tts",
          inputTokens: spokenResponse.length,
          outputTokens: 0,
          costCentsOverride: calculateTtsCostCents(spokenResponse.length),
          metadata: { textLength: spokenResponse.length, voice: voiceForTTS, locale },
        }).catch(() => {});

        const ttsMs = Math.round(performance.now() - ttsStart);
        const totalMs = Math.round(performance.now() - requestStart);

        console.log(
          `[messages] Breakdown: context=${contextMs}ms llm=${llmMs}ms tts=${ttsMs}ms total=${totalMs}ms tokens=${promptTokens}+${completionTokens} actions=${actions.length} locale=${locale}`,
        );
        recordLatency("messages_latency_ms", totalMs);
        recordLatency("messages_context_ms", contextMs);
        recordLatency("messages_llm_ms", llmMs);
        recordLatency("messages_tts_ms", ttsMs);

        const meta = JSON.stringify({
          ok: true,
          transcription: text,
          displayText,
          spokenResponse,
          actions,
          action: firstAction,
          meta: { model: CHAT_MODEL, promptTokens, completionTokens },
        });
        const timing = JSON.stringify({ contextMs, llmMs, ttsMs, totalMs, promptTokens, completionTokens });

        return new NextResponse(ttsResponse.body as ReadableStream, {
          headers: {
            "Content-Type": ttsContentType,
            "X-Voice-Meta": Buffer.from(meta).toString("base64"),
            "X-Voice-Timing": Buffer.from(timing).toString("base64"),
            "Access-Control-Expose-Headers": "X-Voice-Meta, X-Voice-Timing",
            "Cache-Control": "no-cache",
          },
        });
      } catch (ttsError) {
        console.error("[messages] Combined TTS error, falling back to JSON:", ttsError);
        // cai no JSON abaixo
      }
    }

    const totalMs = Math.round(performance.now() - requestStart);
    console.log(
      `[messages] Breakdown: context=${contextMs}ms llm=${llmMs}ms total=${totalMs}ms actions=${actions.length} locale=${locale}`,
    );
    recordLatency("messages_latency_ms", totalMs);
    recordLatency("messages_context_ms", contextMs);
    recordLatency("messages_llm_ms", llmMs);

    return NextResponse.json({
      ok: true,
      transcription: text,
      displayText,
      spokenResponse,
      actions,
      action: firstAction,
      meta: { model: CHAT_MODEL, promptTokens, completionTokens },
    });
  } catch (error: unknown) {
    incrementCounter("messages_errors_total");
    if (error && typeof error === "object" && "status" in error && (error as { status: number }).status === 429) {
      console.warn("[messages] OpenAI rate limit hit:", error);
      return NextResponse.json(
        { error: "Serviço temporariamente sobrecarregado. Tente novamente em alguns segundos." },
        { status: 429 },
      );
    }
    console.error("[messages] process error:", error);
    return NextResponse.json({ error: "Failed to process message" }, { status: 500 });
  }
}
