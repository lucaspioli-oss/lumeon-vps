import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { openai } from "@/lib/openai";
import { logAiUsage } from "@/lib/ai-usage";
import { checkRateLimit } from "@/lib/rate-limiter";
import { requireActivePlan } from "@/lib/require-plan";

const VALID_VOICES = ["nova", "onyx", "alloy", "coral", "echo", "fable", "shimmer"] as const;
type Voice = (typeof VALID_VOICES)[number];

export async function POST(request: NextRequest) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;

    const body = await request.json();
    const text = (body.text || "").trim();
    const voice: Voice = VALID_VOICES.includes(body.voice) ? body.voice : "nova";

    if (!text || text.length > 4096) {
      return NextResponse.json({ error: "Invalid text" }, { status: 400 });
    }

    // Rate limit: max 10 TTS requests per user per 60 seconds
    const rl = checkRateLimit("tts", session.user.id, 10, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Muitas requisições de áudio. Tente novamente em alguns segundos." },
        { status: 429 }
      );
    }

    const response = await openai.audio.speech.create({
      model: "tts-1",
      voice,
      input: text,
      response_format: "mp3",
      speed: 1.0,
    });

    // Log usage (non-blocking)
    logAiUsage({
      userId: session.user.id,
      type: "voice_tts",
      inputTokens: text.length,
      outputTokens: 0,
      metadata: { textLength: text.length, voice },
    }).catch(() => {});

    // Stream OpenAI's response directly to client (no server-side buffering)
    return new NextResponse(response.body as ReadableStream, {
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "no-cache",
      },
    });
  } catch (error) {
    console.error("TTS error:", error);
    return NextResponse.json({ error: "TTS failed" }, { status: 500 });
  }
}
