import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { rateLimit } from "@/lib/rate-limit";
import { assertSafeUrl, SsrfBlockedError } from "@/lib/security/ssrf-guard";
import { encryptToken } from "@/lib/crypto/moodle-token";
import { validateLaunchHash } from "@/server/moodle/client";
import { tokenAad } from "@/server/moodle/sync-core";
import { mapLaunchError } from "@/server/moodle/launch-errors";
import { createConnectionSchema } from "@/server/moodle/schemas";
import { requireActivePlan } from "@/lib/require-plan";

/**
 * GET /api/moodle/connections — lista as connections do usuário (nunca token).
 */
export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const connections = await prisma.moodleConnection.findMany({
      where: { userId: session.user.id },
      select: {
        id: true,
        siteUrl: true,
        siteName: true,
        moodleUsername: true,
        lastSyncAt: true,
        lastSyncStatus: true,
        lastSyncError: true,
        createdAt: true,
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({ connections });
  } catch (error) {
    console.error("[Moodle] Erro ao listar connections:", error);
    return NextResponse.json({ error: "Falha ao listar conexões" }, { status: 500 });
  }
}

/**
 * POST /api/moodle/connections — conclui o SSO launch: valida o hash + o token,
 * cifra e persiste (upsert por [userId, siteUrl canônico]). Nunca devolve o token.
 */
export async function POST(request: NextRequest) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;
    const userId = session.user.id;

    const rl = rateLimit(`moodle-connect:${userId}`, 5, 60_000);
    if (!rl.success) {
      return NextResponse.json({ error: "Muitas tentativas. Aguarde um instante." }, { status: 429 });
    }

    const body = await request.json().catch(() => null);
    const parsed = createConnectionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos", issues: parsed.error.issues },
        { status: 400 },
      );
    }
    const { siteUrl, encodedToken, passport } = parsed.data;

    let normalizedUrl: string;
    try {
      ({ normalizedUrl } = await assertSafeUrl(siteUrl));
    } catch (err) {
      if (err instanceof SsrfBlockedError) {
        return NextResponse.json({ error: "URL não permitida" }, { status: 400 });
      }
      throw err;
    }

    // validateLaunchHash já chama getSiteInfo internamente (não chamar de novo).
    let validated;
    try {
      validated = await validateLaunchHash(encodedToken, passport, normalizedUrl);
    } catch (err) {
      const mapped = mapLaunchError(err);
      if (mapped) return NextResponse.json({ error: mapped.error }, { status: mapped.status });
      throw err;
    }

    const { token, privateToken, siteInfo } = validated;
    // siteUrl CANÔNICO vem do siteInfo (não o que o user digitou) — é a chave de
    // unicidade e o AAD do token cifrado.
    const canonicalSiteUrl = siteInfo.siteurl;
    const aad = tokenAad(userId, canonicalSiteUrl);
    const encryptedToken = encryptToken(token, aad);
    const encryptedPrivateToken = privateToken ? encryptToken(privateToken, aad) : null;

    const connection = await prisma.moodleConnection.upsert({
      where: { userId_siteUrl: { userId, siteUrl: canonicalSiteUrl } },
      create: {
        userId,
        siteUrl: canonicalSiteUrl,
        siteName: siteInfo.sitename,
        moodleUserId: siteInfo.userid,
        moodleUsername: siteInfo.username,
        encryptedToken,
        encryptedPrivateToken,
        lastSyncStatus: "never",
      },
      update: {
        // Reconexão: token novo, limpa estado de erro anterior.
        siteName: siteInfo.sitename,
        moodleUserId: siteInfo.userid,
        moodleUsername: siteInfo.username,
        encryptedToken,
        encryptedPrivateToken,
        lastSyncStatus: "never",
        lastSyncError: null,
      },
      select: {
        id: true,
        siteUrl: true,
        siteName: true,
        moodleUsername: true,
        lastSyncStatus: true,
      },
    });

    return NextResponse.json(connection, { status: 201 });
  } catch (error) {
    console.error("[Moodle] Erro ao criar connection:", error);
    return NextResponse.json({ error: "Falha ao conectar ao Moodle" }, { status: 500 });
  }
}
