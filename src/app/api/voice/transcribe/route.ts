import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { toFile } from "openai";
import { openai } from "@/lib/openai";
import { logAiUsage } from "@/lib/ai-usage";
import { checkRateLimit } from "@/lib/rate-limiter";
import { transcribeAudio } from "@/lib/voice-transcribe";
import { normalizeLocale, whisperLanguage } from "@/lib/messages-i18n";
import { requireActivePlan } from "@/lib/require-plan";

export async function POST(request: NextRequest) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;

    const formData = await request.formData();
    const audioFile = formData.get("audio") as File | null;

    if (!audioFile || audioFile.size === 0) {
      return NextResponse.json({ error: "No audio provided" }, { status: 400 });
    }

    if (audioFile.size > 10 * 1024 * 1024) {
      return NextResponse.json({ error: "Audio too large" }, { status: 400 });
    }

    // Rate limit: max 10 transcriptions per user per 60 seconds
    const rl = checkRateLimit("transcribe", session.user.id, 10, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Muitas requisições. Tente novamente em alguns segundos." },
        { status: 429 }
      );
    }

    // Idioma do ditado (paridade com /api/messages). Sem `locale` → "pt" (comportamento
    // anterior). normalizeLocale tolera null/"pt-BR"/"en-US" e reduz a pt/en/es.
    const locale = normalizeLocale(formData.get("locale"));

    const buf = Buffer.from(await audioFile.arrayBuffer());
    const text = await transcribeAudio(buf, audioFile.type, whisperLanguage(locale));

    // Log usage (non-blocking)
    logAiUsage({
      userId: session.user.id,
      type: "voice_transcribe",
      inputTokens: 0,
      outputTokens: 0,
      metadata: { audioSizeBytes: audioFile.size, locale },
    }).catch(() => {});

    // transcribeAudio retorna "" para áudio inválido/degenerado (defesa em profundidade):
    // isso vira {ok:true, text:""} com HTTP 200 — o cliente mostra "não captei". O catch
    // abaixo só pega erros REAIS (OpenAI 5xx/quota), que continuam virando 500.
    return NextResponse.json({ ok: true, text: text || "" });
  } catch (error) {
    console.error("Voice transcribe error:", error);
    return NextResponse.json({ error: "Failed to transcribe" }, { status: 500 });
  }
}
