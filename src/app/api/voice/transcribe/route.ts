import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { toFile } from "openai";
import { openai } from "@/lib/openai";
import { logAiUsage } from "@/lib/ai-usage";
import { checkRateLimit } from "@/lib/rate-limiter";
import { transcribeAudio } from "@/lib/voice-transcribe";

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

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

    const buf = Buffer.from(await audioFile.arrayBuffer());
    const text = await transcribeAudio(buf, audioFile.type);

    // Log usage (non-blocking)
    logAiUsage({
      userId: session.user.id,
      type: "voice_transcribe",
      inputTokens: 0,
      outputTokens: 0,
      metadata: { audioSizeBytes: audioFile.size },
    }).catch(() => {});

    return NextResponse.json({ ok: true, text });
  } catch (error) {
    console.error("Voice transcribe error:", error);
    return NextResponse.json({ error: "Failed to transcribe" }, { status: 500 });
  }
}
