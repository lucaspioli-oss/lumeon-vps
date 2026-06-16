import { spawn } from "child_process";
import { toFile } from "openai";
import { openai } from "@/lib/openai";
import { sniffAudioExt } from "@/lib/audio-format";

// Normaliza áudio arbitrário (qualquer container/codec) para WAV 16kHz mono via ffmpeg.
// O ffmpeg é muito mais tolerante que o decoder interno do Whisper e recupera m4a/aac
// de clientes nativos (iOS/Flutter) que o Whisper recusa mesmo quando rotulados certo.
function ffmpegToWav(input: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const ff = spawn("ffmpeg", [
      "-hide_banner", "-loglevel", "error",
      "-i", "pipe:0",
      "-ar", "16000", "-ac", "1",
      "-f", "wav", "pipe:1",
    ]);
    const out: Buffer[] = [];
    const err: Buffer[] = [];
    ff.stdout.on("data", (d) => out.push(d));
    ff.stderr.on("data", (d) => err.push(d));
    ff.on("error", reject);
    ff.on("close", (code) => {
      if (code === 0 && out.length > 0) resolve(Buffer.concat(out));
      else reject(new Error(`ffmpeg exit ${code}: ${Buffer.concat(err).toString().slice(0, 300)}`));
    });
    ff.stdin.on("error", () => {}); // ignora EPIPE se o ffmpeg fechar cedo
    ff.stdin.end(input);
  });
}

function isDecodeError(e: unknown): boolean {
  const status = (e as { status?: number })?.status;
  const msg = String((e as { message?: string })?.message ?? e);
  return status === 400 && /could not be decoded|format is not supported/i.test(msg);
}

/**
 * Transcreve áudio via Whisper, com fallback de normalização por ffmpeg quando o
 * decoder do Whisper recusa o input (container/codec esquisito de cliente nativo).
 */
export async function transcribeAudio(buf: Buffer, mime = ""): Promise<string> {
  const ext = sniffAudioExt(buf, mime);
  try {
    const file = await toFile(buf, `audio.${ext}`);
    const t = await openai.audio.transcriptions.create({ file, model: "whisper-1", language: "pt" });
    return t.text;
  } catch (e) {
    if (!isDecodeError(e)) throw e;
    console.warn(`[voice] Whisper recusou .${ext} (${buf.length}B); tentando fallback ffmpeg→wav`);
    const wav = await ffmpegToWav(buf);
    const file = await toFile(wav, "audio.wav");
    const t = await openai.audio.transcriptions.create({ file, model: "whisper-1", language: "pt" });
    return t.text;
  }
}
