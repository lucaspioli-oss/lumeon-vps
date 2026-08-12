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

// Whisper rejeita áudio abaixo da duração mínima (~0.1s) com HTTP 400. NÃO é recuperável
// por ffmpeg (não falta container, falta conteúdo) — tratamos como transcrição vazia.
function isTooShortError(e: unknown): boolean {
  const status = (e as { status?: number })?.status;
  const msg = String((e as { message?: string })?.message ?? e);
  return status === 400 && /too short|minimum audio length/i.test(msg);
}

// Piso de sanidade. Um WAV 16kHz mono 16-bit gera ~32KB/s, então <1500B é ~45ms — abaixo
// do mínimo do Whisper de qualquer forma. m4a degenerados (ex.: 28B de clientes nativos)
// caem aqui. Evita uma chamada garantida de HTTP 400 ao Whisper.
const MIN_AUDIO_BYTES = 1500;

/**
 * Transcreve áudio via Whisper, com fallback de normalização por ffmpeg quando o
 * decoder do Whisper recusa o input (container/codec esquisito de cliente nativo).
 * `language` é o código ISO-639-1 do idioma falado (pt/en/es...). Default "pt"
 * preserva o comportamento da voz; o Hub de Mensagens passa o locale do usuário.
 *
 * DEFESA EM PROFUNDIDADE: áudio inválido/degenerado (curto demais, container quebrado que
 * nem o ffmpeg recupera) retorna "" (string vazia) em vez de lançar — o chamador trata
 * como "não captei" e responde 200, nunca 500. Erros REAIS (OpenAI 5xx/quota, falha não
 * relacionada a decode) continuam sendo propagados para virar 500.
 */
export async function transcribeAudio(buf: Buffer, mime = "", language = "pt"): Promise<string> {
  // Defesa 1: buffer absurdamente pequeno não tem conteúdo transcrevível.
  if (buf.length < MIN_AUDIO_BYTES) {
    console.warn(`[voice] áudio degenerado (${buf.length}B < ${MIN_AUDIO_BYTES}B); retornando transcrição vazia`);
    return "";
  }

  const ext = sniffAudioExt(buf, mime);
  try {
    const file = await toFile(buf, `audio.${ext}`);
    const t = await openai.audio.transcriptions.create({ file, model: "whisper-1", language });
    return t.text;
  } catch (e) {
    // Defesa 2: Whisper diz que o áudio é curto demais → não dá p/ recuperar, vazio.
    if (isTooShortError(e)) {
      console.warn(`[voice] Whisper: áudio curto demais (.${ext}, ${buf.length}B); retornando vazio`);
      return "";
    }
    // Erro que não é de decode (OpenAI 5xx/quota etc.) → propaga p/ virar 500 real.
    if (!isDecodeError(e)) throw e;

    // Decode recusado: tenta normalizar via ffmpeg→wav (recupera m4a/aac nativo válido).
    console.warn(`[voice] Whisper recusou .${ext} (${buf.length}B); tentando fallback ffmpeg→wav`);
    let wav: Buffer;
    try {
      wav = await ffmpegToWav(buf);
    } catch (ffErr) {
      // Defesa 3: o ffmpeg também não decodificou (moov atom not found / Invalid data /
      // exit != 0) → áudio realmente inválido, vazio em vez de 500.
      const detail = String((ffErr as { message?: string })?.message ?? ffErr).slice(0, 200);
      console.warn(`[voice] fallback ffmpeg falhou p/ .${ext} (${buf.length}B): ${detail}; retornando vazio`);
      return "";
    }

    try {
      const file = await toFile(wav, "audio.wav");
      const t = await openai.audio.transcriptions.create({ file, model: "whisper-1", language });
      return t.text;
    } catch (e2) {
      // Whisper recusou até o WAV normalizado (curto demais / sem fala) → vazio.
      if (isTooShortError(e2) || isDecodeError(e2)) {
        console.warn(`[voice] Whisper recusou o WAV normalizado (.${ext}, ${buf.length}B); retornando vazio`);
        return "";
      }
      throw e2; // erro real (5xx/quota) → 500
    }
  }
}
