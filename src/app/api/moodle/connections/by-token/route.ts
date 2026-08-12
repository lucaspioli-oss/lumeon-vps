import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { rateLimit } from "@/lib/rate-limit";
import { assertSafeUrl, SsrfBlockedError } from "@/lib/security/ssrf-guard";
import { encryptToken } from "@/lib/crypto/moodle-token";
import { getSiteInfo, MoodleTokenInvalidError } from "@/server/moodle/client";
import { tokenAad } from "@/server/moodle/sync-core";
import { mapLaunchError } from "@/server/moodle/launch-errors";
import { createConnectionByTokenSchema } from "@/server/moodle/schemas";
import { requireActivePlan } from "@/lib/require-plan";

/**
 * POST /api/moodle/connections/by-token — fallback para Moodles com `forcedurlscheme`
 * no admin (ex.: e-Disciplinas USP), onde o SSO Launch redireciona ao app nativo do
 * Moodle e o callback nunca volta. O usuário gera o wstoken em
 * `/admin/tool/mobile/getsitetoken.php?service=moodle_mobile_app` e cola aqui.
 *
 * Sem passport/siteid: confiamos em `getSiteInfo(siteUrl, token)` — só o Moodle
 * legítimo aceita o token e devolve o `siteurl` canônico (usado como chave de
 * unicidade e AAD da cifragem). Risco extra é nulo: para gerar o token o user já
 * precisou se autenticar no Moodle.
 *
 * `encryptedPrivateToken` fica null aqui — token manual não traz private token.
 */
export async function POST(request: NextRequest) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;
    const userId = session.user.id;

    const rl = rateLimit(`moodle-connect-token:${userId}`, 5, 60_000);
    if (!rl.success) {
      return NextResponse.json({ error: "Muitas tentativas. Aguarde um instante." }, { status: 429 });
    }

    const body = await request.json().catch(() => null);
    const parsed = createConnectionByTokenSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos", issues: parsed.error.issues },
        { status: 400 },
      );
    }
    const { siteUrl, token } = parsed.data;

    let normalizedUrl: string;
    try {
      ({ normalizedUrl } = await assertSafeUrl(siteUrl));
    } catch (err) {
      if (err instanceof SsrfBlockedError) {
        return NextResponse.json({ error: "URL não permitida" }, { status: 400 });
      }
      throw err;
    }

    let siteInfo;
    try {
      siteInfo = await getSiteInfo(normalizedUrl, token);
    } catch (err) {
      if (err instanceof MoodleTokenInvalidError) {
        return NextResponse.json({ error: "Token recusado pelo Moodle" }, { status: 400 });
      }
      const mapped = mapLaunchError(err);
      if (mapped) return NextResponse.json({ error: mapped.error }, { status: mapped.status });
      throw err;
    }

    const canonicalSiteUrl = siteInfo.siteurl;
    const aad = tokenAad(userId, canonicalSiteUrl);
    const encryptedToken = encryptToken(token, aad);

    const connection = await prisma.moodleConnection.upsert({
      where: { userId_siteUrl: { userId, siteUrl: canonicalSiteUrl } },
      create: {
        userId,
        siteUrl: canonicalSiteUrl,
        siteName: siteInfo.sitename,
        moodleUserId: siteInfo.userid,
        moodleUsername: siteInfo.username,
        encryptedToken,
        encryptedPrivateToken: null,
        lastSyncStatus: "never",
      },
      update: {
        siteName: siteInfo.sitename,
        moodleUserId: siteInfo.userid,
        moodleUsername: siteInfo.username,
        encryptedToken,
        encryptedPrivateToken: null,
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
    console.error("[Moodle] Erro ao criar connection (by-token):", error);
    return NextResponse.json({ error: "Falha ao conectar ao Moodle" }, { status: 500 });
  }
}
