import { NextRequest, NextResponse } from "next/server";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";

/**
 * GET /api/media/covers/<shard>/<hash>.webp
 *
 * Serving read-only das capas de disciplina. Os arquivos vivem FORA do diretório de
 * deploy (`/home/ubuntu/lumeon-media`), senão sumiriam a cada blue/green — então o
 * `public/` do Next não os alcança e é preciso esta rota.
 *
 * O nginx pode assumir isto depois (`location /media/` com `alias`), que é mais barato:
 * o snippet está em `docs/estudos-subject-covers.md`. Enquanto não assumir, esta rota
 * responde no mesmo path público via rewrite do next.config.
 *
 * Nome derivado do hash do conteúdo → o arquivo é imutável → cache agressivo é seguro.
 */

const MEDIA_ROOT = process.env.COVERS_MEDIA_DIR || "/home/ubuntu/lumeon-media";
const COVERS_ROOT = path.join(MEDIA_ROOT, "covers");
const CACHE_CONTROL = "public, max-age=31536000, immutable";

/** Só `<shard>/<hash>.webp` gerado por nós — nada de `..`, subpath ou outra extensão. */
const SEGMENT_RE = /^[a-f0-9]{2}$/;
const FILE_RE = /^[a-f0-9]{6,64}\.webp$/;

export async function GET(_request: NextRequest, { params }: { params: Promise<{ key: string[] }> }) {
  const { key } = await params;

  if (!Array.isArray(key) || key.length !== 2 || !SEGMENT_RE.test(key[0]) || !FILE_RE.test(key[1])) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const absPath = path.join(COVERS_ROOT, key[0], key[1]);
  // Cinto e suspensório: mesmo com os regexes acima, confirma que o caminho resolvido
  // não escapou da raiz antes de abrir qualquer arquivo.
  if (!path.resolve(absPath).startsWith(path.resolve(COVERS_ROOT) + path.sep)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  try {
    const info = await stat(absPath);
    if (!info.isFile()) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const stream = Readable.toWeb(createReadStream(absPath)) as ReadableStream<Uint8Array>;
    return new NextResponse(stream, {
      status: 200,
      headers: {
        "Content-Type": "image/webp",
        "Content-Length": String(info.size),
        "Cache-Control": CACHE_CONTROL,
      },
    });
  } catch {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
}
