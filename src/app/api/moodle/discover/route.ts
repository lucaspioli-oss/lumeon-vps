import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { rateLimit, getClientIp } from "@/lib/rate-limit";
import { assertSafeUrl, SsrfBlockedError } from "@/lib/security/ssrf-guard";
import { discoverSchema } from "@/server/moodle/schemas";
import { parsePublicConfig, buildLaunchTemplate } from "@/server/moodle/discover-core";
import { requireActivePlan } from "@/lib/require-plan";

const PROBE_TIMEOUT_MS = 8_000;

/**
 * POST /api/moodle/discover
 * Confirma que `siteUrl` é um Moodle com web service mobile habilitado, ANTES de
 * iniciar o fluxo de SSO launch. Toda URL é atacante-controlada → passa pelo
 * anti-SSRF antes de qualquer fetch.
 *
 * Sondamos `tool_mobile_get_public_config` pelo endpoint AJAX (POST, sem login) —
 * validado contra a USP real. O REST `/webservice/rest/server.php` NÃO serve essa
 * função sem token e devolveria `invalidtoken` num Moodle perfeitamente válido.
 */
export async function POST(request: NextRequest) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;

    const rl = rateLimit(`moodle-discover:${getClientIp(request)}`, 10, 60_000);
    if (!rl.success) {
      return NextResponse.json({ error: "Muitas tentativas. Aguarde um instante." }, { status: 429 });
    }

    const body = await request.json().catch(() => null);
    const parsed = discoverSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos", issues: parsed.error.issues },
        { status: 400 },
      );
    }

    let normalizedUrl: string;
    try {
      ({ normalizedUrl } = await assertSafeUrl(parsed.data.siteUrl));
    } catch (err) {
      if (err instanceof SsrfBlockedError) {
        return NextResponse.json({ error: "URL não permitida" }, { status: 400 });
      }
      throw err;
    }

    const probeUrl = `${normalizedUrl}/lib/ajax/service.php?info=tool_mobile_get_public_config`;
    let config: ReturnType<typeof parsePublicConfig> = null;
    try {
      const res = await fetch(probeUrl, {
        method: "POST",
        redirect: "manual",
        signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify([
          { index: 0, methodname: "tool_mobile_get_public_config", args: {} },
        ]),
      });
      if (res.ok) {
        config = parsePublicConfig((await res.json()) as unknown);
      }
    } catch {
      config = null;
    }

    if (!config || !config.mobileEnabled) {
      return NextResponse.json(
        { error: "Este site não é um Moodle com integração mobile habilitada" },
        { status: 400 },
      );
    }

    return NextResponse.json({
      ok: true,
      siteName: config.siteName,
      launchUrlTemplate: buildLaunchTemplate(config.launchUrl, normalizedUrl),
    });
  } catch (error) {
    console.error("[Moodle] Erro no discover:", error);
    return NextResponse.json({ error: "Falha ao verificar o site" }, { status: 500 });
  }
}
