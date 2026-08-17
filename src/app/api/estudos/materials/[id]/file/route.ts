import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { decryptToken } from "@/lib/crypto/moodle-token";
import { tokenAad } from "@/server/moodle/sync-core";
import {
  fetchMoodleFile,
  DOWNLOAD_MAX_BYTES,
  DOWNLOAD_TIMEOUT_MS,
  MoodleFileSsrfError,
  MoodleFileTooLargeError,
  MoodleFileTimeoutError,
  MoodleFileTokenInvalidError,
  MoodleFileError,
} from "@/server/moodle/file-fetch";

/**
 * GET /api/estudos/materials/[id]/file
 *
 * Proxy de download autenticado de um CourseMaterial. Valida que o material pertence a
 * uma disciplina do usuário logado, decifra o token da conexão e baixa o arquivo do
 * Moodle via `fetchMoodleFile` (anti-SSRF + limite de bytes + timeout), devolvendo o
 * binário com Content-Type/Content-Disposition corretos. O Flutter (F4) consome para
 * abrir/visualizar o arquivo sem expor o wstoken ao cliente.
 *
 * Resposta 200: binário (stream). Headers: Content-Type, Content-Disposition (inline),
 *   Cache-Control: private, no-store (conteúdo protegido por token).
 * Erros: 401 (sem sessão), 404 (material inexistente/alheio ou sem vínculo),
 *   400 (material sem arquivo baixável / link externo / SSRF), 413 (excede limite),
 *   502 (falha ao falar com o Moodle — com `code: "MOODLE_TOKEN_INVALID"` quando o
 *   token foi revogado e o usuário precisa reconectar a conta).
 */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const userId = session.user.id;
    const { id: materialId } = await params;

    // Ownership: material → studySubject → plan.userId. 404 não vaza existência.
    const material = await prisma.courseMaterial.findFirst({
      where: { id: materialId, studySubject: { plan: { userId } } },
      select: {
        fileUrl: true,
        fileName: true,
        mimeType: true,
        kind: true,
        studySubject: {
          select: {
            moodleCourse: {
              select: {
                connection: { select: { siteUrl: true, userId: true, encryptedToken: true } },
              },
            },
          },
        },
      },
    });

    if (!material) {
      return NextResponse.json({ error: "Material não encontrado" }, { status: 404 });
    }
    if (!material.fileUrl || material.kind === "link") {
      return NextResponse.json(
        { error: "Material sem arquivo para download (link externo ou sem anexo)." },
        { status: 400 },
      );
    }
    const connection = material.studySubject?.moodleCourse?.connection;
    if (!connection) {
      return NextResponse.json({ error: "Conexão Moodle não encontrada" }, { status: 404 });
    }

    let token: string;
    try {
      token = decryptToken(connection.encryptedToken, tokenAad(connection.userId, connection.siteUrl));
    } catch {
      return NextResponse.json({ error: "Não foi possível autenticar no Moodle." }, { status: 502 });
    }

    let file: { buffer: Buffer; mimeType: string | null; fileName: string | null };
    try {
      // Teto do proxy (100MB), maior que o do pipeline de IA: aqui o arquivo só
      // atravessa para o app, não é parseado.
      file = await fetchMoodleFile(connection.siteUrl, token, material.fileUrl, {
        maxBytes: DOWNLOAD_MAX_BYTES,
        timeoutMs: DOWNLOAD_TIMEOUT_MS,
      });
    } catch (err) {
      if (err instanceof MoodleFileSsrfError) {
        return NextResponse.json({ error: "Download bloqueado por segurança." }, { status: 400 });
      }
      if (err instanceof MoodleFileTooLargeError) {
        return NextResponse.json({ error: "Arquivo muito grande para download." }, { status: 413 });
      }
      // Token revogado no Moodle: o arquivo NÃO volta sozinho — só reconectando.
      // Mantemos 502 (mesmo status de antes) para não mudar o contrato com o app;
      // o que muda é a mensagem, que agora diz o que fazer, e o `code` que o
      // Flutter pode usar para abrir o fluxo de reconexão.
      if (err instanceof MoodleFileTokenInvalidError) {
        return NextResponse.json(
          {
            error: "Seu acesso ao Moodle expirou. Reconecte sua conta para abrir os materiais.",
            code: "MOODLE_TOKEN_INVALID",
          },
          { status: 502 },
        );
      }
      if (err instanceof MoodleFileTimeoutError || err instanceof MoodleFileError) {
        return NextResponse.json({ error: "Não conseguimos baixar o arquivo do Moodle." }, { status: 502 });
      }
      throw err;
    }

    const contentType = file.mimeType || material.mimeType || "application/octet-stream";
    const rawName = material.fileName || file.fileName || "arquivo";
    const safeName = rawName.replace(/[\r\n"\\]/g, "_");
    const disposition = `inline; filename="${safeName}"; filename*=UTF-8''${encodeURIComponent(rawName)}`;

    return new NextResponse(new Uint8Array(file.buffer), {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Length": String(file.buffer.byteLength),
        "Content-Disposition": disposition,
        "Cache-Control": "private, no-store, max-age=0",
      },
    });
  } catch (error) {
    console.error("[Estudos] Erro no proxy de download:", error);
    return NextResponse.json({ error: "Falha ao baixar arquivo" }, { status: 500 });
  }
}
