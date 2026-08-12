import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { toFile } from "openai";
import { openai } from "@/lib/openai";
import { logAiUsage, calculateTtsCostCents } from "@/lib/ai-usage";
import { getUserContext, getSystemPrompt, generateTextResponse, resolveWeekdayInActions, resolveRelativeDateInActions, invalidateUserContextCache } from "@/lib/user-context";
import { checkBadges } from "@/lib/badges";
import { getRecentHistory, saveMessages } from "@/lib/lu-history";
import { checkRateLimit } from "@/lib/rate-limiter";
import { incrementCounter, recordLatency } from "@/lib/metrics";
import { sniffAudioExt } from "@/lib/audio-format";
import { transcribeAudio } from "@/lib/voice-transcribe";
import { requireActivePlan } from "@/lib/require-plan";

// Normalize text for natural TTS reading
function normalizeTTSText(text: string): string {
  let result = text;

  // Remove emojis (they cause artifacts)
  result = result.replace(/[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{1F1E0}-\u{1F1FF}\u{2600}-\u{27BF}\u{2702}-\u{27B0}\u{FE00}-\u{FE0F}\u{1F900}-\u{1F9FF}\u{200D}\u{20E3}\u{E0020}-\u{E007F}✅❌⬜🔑☀️🌙⭐🎯📝🍽️💰🔔📅💧📋✏️🗑️⚡]/gu, "");

  // Remove markdown formatting
  result = result.replace(/\*\*(.+?)\*\*/g, "$1"); // **bold**
  result = result.replace(/\*(.+?)\*/g, "$1");     // *italic*
  result = result.replace(/_(.+?)_/g, "$1");       // _italic_
  result = result.replace(/`(.+?)`/g, "$1");       // `code`

  // Remove special punctuation that TTS reads literally
  result = result.replace(/[—–]/g, ", ");  // em-dash, en-dash → pause
  result = result.replace(/\.\.\./g, ", "); // ellipsis → pause
  result = result.replace(/!{2,}/g, "!");   // multiple exclamation
  result = result.replace(/\?{2,}/g, "?");  // multiple question

  // Time: "13:00" → "treze horas", "01:00" → "uma hora", "14:30" → "quatorze e trinta"
  const numberWords: Record<number, string> = {
    0: "zero", 1: "uma", 2: "duas", 3: "três", 4: "quatro", 5: "cinco",
    6: "seis", 7: "sete", 8: "oito", 9: "nove", 10: "dez",
    11: "onze", 12: "doze", 13: "treze", 14: "quatorze", 15: "quinze",
    16: "dezesseis", 17: "dezessete", 18: "dezoito", 19: "dezenove",
    20: "vinte", 21: "vinte e uma", 22: "vinte e duas", 23: "vinte e três",
  };
  const minuteWords: Record<number, string> = {
    0: "", 1: "um", 2: "dois", 3: "três", 4: "quatro", 5: "cinco",
    6: "seis", 7: "sete", 8: "oito", 9: "nove", 10: "dez",
    11: "onze", 12: "doze", 13: "treze", 14: "quatorze", 15: "quinze",
    16: "dezesseis", 17: "dezessete", 18: "dezoito", 19: "dezenove",
    20: "vinte", 25: "vinte e cinco", 30: "trinta", 35: "trinta e cinco",
    40: "quarenta", 45: "quarenta e cinco", 50: "cinquenta", 55: "cinquenta e cinco",
  };
  result = result.replace(/(\d{1,2}):(\d{2})/g, (_, h, m) => {
    const hour = parseInt(h, 10);
    const min = parseInt(m, 10);
    const hourWord = numberWords[hour] || h;
    // Use singular "hora" only for 1h, plural "horas" for the rest
    if (min === 0) return hour === 1 ? `${hourWord} hora` : `${hourWord} horas`;
    const minWord = minuteWords[min] ?? String(min);
    return `${hourWord} e ${minWord}`;
  });

  // Date: "2026-03-01" → "primeiro de março"
  const months = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
  result = result.replace(/(\d{4})-(\d{2})-(\d{2})/g, (_, y, m, d) => {
    const day = parseInt(d, 10);
    const monthName = months[parseInt(m, 10) - 1] || m;
    const currentYear = new Date().getFullYear();
    const yearNum = parseInt(y, 10);
    const dayWord = day === 1 ? "primeiro" : String(day);
    // Omit year if it's current year
    if (yearNum === currentYear) return `${dayWord} de ${monthName}`;
    return `${dayWord} de ${monthName} de ${y}`;
  });

  // Currency: "R$ 150,00" or "R$ 150.00" → "cento e cinquenta reais"
  result = result.replace(/R\$\s?(\d+)[.,]00/g, "$1 reais");
  result = result.replace(/R\$\s?(\d+)[.,](\d{2})/g, "$1 reais e $2 centavos");
  result = result.replace(/R\$\s?(\d+)/g, "$1 reais");

  // Fractions: "3/5" → "3 de 5"
  result = result.replace(/(\d+)\/(\d+)/g, "$1 de $2");

  // Remove parentheses around single words (semanal), (diário), etc — just keep the word
  result = result.replace(/\((\w+)\)/g, "$1");

  // Clean up extra spaces and trailing punctuation
  result = result.replace(/\s{2,}/g, " ").trim();

  return result;
}

// Voice-specific: wraps generateTextResponse, normalizes for TTS
function generateSpokenResponse(action: Record<string, unknown>): string {
  const text = generateTextResponse(action);
  return normalizeTTSText(text);
}

export async function POST(request: NextRequest) {
  const requestStart = performance.now();
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;

    const userId = session.user.id;
    incrementCounter("voice_requests_total");

    // Rate limit: max 5 voice requests per user per 30 seconds (anti-spam)
    const rl = checkRateLimit("voice", userId, 5, 30_000);
    if (!rl.allowed) {
      incrementCounter("voice_rate_limited_total");
      return NextResponse.json(
        { error: "Muitas requisições. Tente novamente em alguns segundos.", retryAfterMs: rl.retryAfterMs },
        { status: 429 }
      );
    }

    // Daily limit: max 15 voice commands per user per day (cost control)
    const dailyRl = checkRateLimit("voice_daily", userId, 15, 86_400_000);
    if (!dailyRl.allowed) {
      incrementCounter("voice_daily_limited_total");
      return NextResponse.json(
        { error: "Você atingiu o limite diário de comandos de voz. Tente novamente amanhã!", limitReached: true },
        { status: 429 }
      );
    }

    // Start fetching user context and history immediately (runs in parallel with body parsing)
    const userContextPromise = getUserContext(userId, true);
    const historyPromise = getRecentHistory(userId);

    const contentType = request.headers.get("content-type") || "";
    let text: string;
    let voiceForTTS: string | null = null;

    if (contentType.includes("application/json")) {
      const body = await request.json();
      text = (body.text || "").trim();
      voiceForTTS = body.voice || null;
      if (!text) {
        return NextResponse.json({ error: "No text provided" }, { status: 400 });
      }
    } else {
      const formData = await request.formData();
      const audioFile = formData.get("audio") as File | null;

      if (!audioFile || audioFile.size === 0) {
        return NextResponse.json({ error: "No audio provided" }, { status: 400 });
      }

      if (audioFile.size > 10 * 1024 * 1024) {
        return NextResponse.json({ error: "Audio too large" }, { status: 400 });
      }

      // Read extra fields from FormData
      voiceForTTS = (formData.get("voice") as string) || null;

      const buf = Buffer.from(await audioFile.arrayBuffer());
      text = await transcribeAudio(buf, audioFile.type);
      if (!text || text.trim().length === 0) {
        return NextResponse.json({
          ok: true,
          transcription: "",
          actions: [],
          action: { type: "unknown", text: "" },
        });
      }
    }

    // Wait for user context and history
    const contextStart = performance.now();
    const [userContext, history] = await Promise.all([userContextPromise, historyPromise]);
    const contextMs = Math.round(performance.now() - contextStart);

    // Single LLM call — handles intent classification AND chat response generation
    const today = new Date().toISOString().split("T")[0];
    const messages: { role: "system" | "user" | "assistant"; content: string }[] = [
      { role: "system", content: getSystemPrompt(today, userContext) },
    ];

    // Add DB conversation history
    for (const msg of history) {
      messages.push({ role: msg.role, content: msg.content });
    }

    messages.push({ role: "user", content: text });

    const llmStart = performance.now();
    const completion = await openai.chat.completions.create({
      model: "gpt-4.1-nano",
      messages,
      response_format: { type: "json_object" },
      temperature: 0.3,
      max_tokens: 800,
    });
    const llmMs = Math.round(performance.now() - llmStart);

    const raw = completion.choices[0]?.message?.content;
    let actions: Record<string, unknown>[];
    try {
      const parsed = JSON.parse(raw || "{}");
      // Support both { "actions": [...] } and legacy single-action { "type": "..." }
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

    // Post-process: resolve weekday from original text (deterministic, overrides LLM)
    resolveWeekdayInActions(actions, text);

    // Post-process: resolve relative dates ("daqui a N dias", "semana que vem [dia]")
    // Must run AFTER resolveWeekdayInActions — overrides when "semana que vem" is detected
    resolveRelativeDateInActions(actions, text, today);

    // Strip recurrenceEnd from event creation — only supported via edit_event
    for (const a of actions) {
      if (a.type === "event" && a.recurrenceEnd) {
        delete a.recurrenceEnd;
      }
    }

    // Invalidate context cache if actions will mutate user state
    const hasMutatingAction = actions.some((a) => a.type !== "chat" && a.type !== "unknown" && a.type !== "navigate");
    if (hasMutatingAction) {
      invalidateUserContextCache(userId);
    }

    // Build spoken response from all actions
    const spokenParts = actions.map((a) => generateSpokenResponse(a));
    const spokenResponse = spokenParts.join(". ");

    // For backward compat, also return first action as `action`
    const firstAction = actions[0] || { type: "unknown", text };

    // Log usage (non-blocking)
    logAiUsage({
      userId,
      type: "voice_process",
      inputTokens: completion.usage?.prompt_tokens ?? 0,
      outputTokens: completion.usage?.completion_tokens ?? 0,
      metadata: { source: contentType.includes("application/json") ? "wake-word" : "audio", actionTypes: actions.map((a) => a.type) },
    }).catch(() => {});

    // Save to history (non-blocking)
    const textResponse = actions.map((a) => generateTextResponse(a)).join("\n\n");
    saveMessages({
      userId,
      channel: "voice",
      userMessage: text,
      assistantMessage: textResponse,
      actions: actions.length > 0 ? actions : null,
    }).catch((err) => console.error("[voice] Failed to save history:", err));

    // Combined mode: if client sends voice preference, generate TTS and stream it back
    // with JSON metadata in headers (saves a full round trip)
    if (voiceForTTS) {
      try {
        const ttsStart = performance.now();
        // Cliente nativo (Flutter/Dart) não toca PCM cru — devolve MP3 (container tocável
        // por qualquer player). Web continua em PCM (playback via Web Audio, baixa latência).
        const isNativeClient = (request.headers.get("user-agent") || "").includes("Dart");
        const ttsFormat: "mp3" | "pcm" = isNativeClient ? "mp3" : "pcm";
        const ttsContentType = isNativeClient ? "audio/mpeg" : "audio/pcm";
        const ttsResponse = await openai.audio.speech.create({
          model: "tts-1",
          voice: voiceForTTS as "nova" | "onyx" | "alloy" | "coral" | "echo" | "fable" | "shimmer",
          input: normalizeTTSText(spokenResponse),
          response_format: ttsFormat,
          speed: 1.0,
        });

        // Log TTS usage (non-blocking) — custo baseado em chars ($15/1M)
        logAiUsage({
          userId,
          type: "voice_tts",
          inputTokens: spokenResponse.length,
          outputTokens: 0,
          costCentsOverride: calculateTtsCostCents(spokenResponse.length),
          metadata: { textLength: spokenResponse.length, voice: voiceForTTS },
        }).catch(() => {});

        const ttsMs = Math.round(performance.now() - ttsStart);
        const totalMs = Math.round(performance.now() - requestStart);
        const promptTokens = completion.usage?.prompt_tokens ?? 0;
        const completionTokens = completion.usage?.completion_tokens ?? 0;

        console.log(`[voice] Breakdown: context=${contextMs}ms llm=${llmMs}ms tts=${ttsMs}ms total=${totalMs}ms tokens=${promptTokens}+${completionTokens} actions=${actions.length}`);
        recordLatency("voice_latency_ms", totalMs);
        recordLatency("voice_context_ms", contextMs);
        recordLatency("voice_llm_ms", llmMs);
        recordLatency("voice_tts_ms", ttsMs);

        const meta = JSON.stringify({ ok: true, transcription: text, actions, action: firstAction, spokenResponse });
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
        console.error("Combined TTS error, falling back to JSON:", ttsError);
        // Fall through to JSON response
      }
    }

    // Badge check for voice usage (non-blocking for TTS path above)
    checkBadges(userId, "voice", { voiceJustUsed: true }).catch(() => {});

    const totalMs = Math.round(performance.now() - requestStart);
    console.log(`[voice] Breakdown: context=${contextMs}ms llm=${llmMs}ms total=${totalMs}ms actions=${actions.length}`);
    recordLatency("voice_latency_ms", totalMs);
    recordLatency("voice_context_ms", contextMs);
    recordLatency("voice_llm_ms", llmMs);
    return NextResponse.json({ ok: true, transcription: text, actions, action: firstAction, spokenResponse });
  } catch (error: unknown) {
    incrementCounter("voice_errors_total");
    // Handle OpenAI rate limit errors with retry info
    if (error && typeof error === "object" && "status" in error && (error as { status: number }).status === 429) {
      console.warn("[voice] OpenAI rate limit hit:", error);
      return NextResponse.json(
        { error: "Serviço temporariamente sobrecarregado. Tente novamente em alguns segundos." },
        { status: 429 }
      );
    }
    console.error("Voice process error:", error);
    return NextResponse.json({ error: "Failed to process voice" }, { status: 500 });
  }
}
