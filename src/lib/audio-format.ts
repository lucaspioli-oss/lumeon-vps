/**
 * Detecta a extensão real de um buffer de áudio pelos magic bytes (container signature).
 *
 * O Whisper decide o formato pela extensão do filename passado ao `toFile`. Clientes
 * diferentes mandam o mesmo conteúdo com rótulos inconsistentes — o app Flutter (iOS)
 * grava AAC-LC em container m4a mas anuncia `audio/mp4`, e o Whisper REJEITA esse
 * conteúdo quando rotulado `.mp4` embora ACEITE como `.m4a`. Confiar no Content-Type
 * é frágil; aqui priorizamos a assinatura dos bytes e só usamos o MIME como fallback.
 */
export function sniffAudioExt(b: Buffer, mime = ""): string {
  const at = (off: number, sig: string) =>
    b.length >= off + sig.length && b.toString("latin1", off, off + sig.length) === sig;

  if (at(4, "ftyp")) return "m4a"; // MP4/M4A/AAC (Flutter record, Safari)
  if (at(0, "OggS")) return "ogg"; // ogg/opus
  if (at(0, "RIFF") && at(8, "WAVE")) return "wav";
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return "webm"; // EBML
  if (at(0, "fLaC")) return "flac";
  if (at(0, "ID3") || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0)) return "mp3";

  if (mime.includes("wav")) return "wav";
  if (mime.includes("mp4") || mime.includes("m4a") || mime.includes("aac")) return "m4a";
  if (mime.includes("ogg")) return "ogg";
  if (mime.includes("mpeg") || mime.includes("mp3")) return "mp3";
  return "webm";
}
