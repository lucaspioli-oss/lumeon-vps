/**
 * GET /api/me/access
 *
 * Endpoint canônico de gate de acesso ao app.
 * Fonte única de verdade pro Flutter decidir entre Login, Onboarding, Home e Paywall.
 *
 * Flutter NUNCA decide localmente (não compara expiresAt). Apenas obedece esta resposta.
 *
 * Auth: NextAuth session. Sem sessão → 401.
 * Cache: no-store (status muda com pagamentos/webhooks).
 */

import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { isAdmin } from "@/lib/admin";
import { getEffectivePlan, type EffectivePlanStatus } from "@/lib/plan/effective-plan";
import { isCourtesyAccess } from "@/lib/plan/courtesy";
import { investmentsEnabledFor } from "@/lib/feature-flags";
import { finCoreConfigured } from "@/lib/fin-core-client";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type AccessReason =
  | "no_subscription"
  | "expired"
  | "canceled"
  | "refunded"
  | "past_due"
  | "disputed"
  | "trialing"
  | "in_grace"
  | "pending_approval"
  | null;

interface AppUpdateInfo {
  minBuild: number; // piso bloqueante (hard). 0 = desligado
  latestBuild: number; // recomendado (soft). 0 = desligado
  storeUrl: string | null; // deep link da loja
}

interface AccessResponse {
  canAccessApp: boolean;
  paywallRequired: boolean;
  reason: AccessReason;
  /**
   * Acesso liberado manualmente (cortesia), sem cartão. Campo aditivo: `reason`
   * segue no vocabulário existente ("trialing" durante, "expired" depois) para
   * não quebrar clientes antigos; quem conhece o flag pode ajustar a copy do
   * paywall ("sua cortesia terminou" em vez de "sua assinatura expirou").
   */
  courtesy?: boolean;
  /**
   * A carteira de investimentos tem dado servível. Campo aditivo: enquanto for
   * ausente/false o app mantém o slot "Investido" no travessão com selo "em
   * breve" e NÃO soma no patrimônio — regra deliberada, o número grande do topo
   * nunca pode mentir. Só liga quando a rota existe, o usuário passa no gate e
   * já houve pelo menos uma sincronização.
   */
  investmentsApiReady?: boolean;
  plan: {
    source: "stripe" | "iap" | null;
    name: "monthly" | "quarterly" | "annual" | null;
    expiresAt: string | null;
  } | null;
  user: {
    id: string;
    email: string | null;
    isAdmin: boolean;
    onboardingCompleted: boolean;
  };
  update: AppUpdateInfo | null;
}

function reasonFromEffective(
  status: EffectivePlanStatus,
  iapPlanStatus: string | null,
): AccessReason {
  if (status === "active") {
    // Grace IAP também mapeia pra "active" — distingue pelo raw pra UI exibir aviso.
    if (iapPlanStatus === "in_grace" || iapPlanStatus === "in_billing_retry") {
      return "in_grace";
    }
    return null;
  }
  if (status === "trialing") return "trialing";
  if (status === null) return "no_subscription";
  return status;
}

/**
 * Resolve a política de versão (force-update) pra plataforma do app.
 * Fonte: env vars (sem storage). Fail-open: sem nada configurado → null.
 *
 * ⚠️ minBuild/latestBuild só podem referenciar build JÁ PUBLICADO na loja.
 * Setar um build que só existe em TestFlight/beta prende a base na tela
 * bloqueante sem saída (a loja oferece o build antigo de volta).
 */
function updateFor(platform: string | null): AppUpdateInfo | null {
  const ios = platform === "ios";
  const min =
    Number(ios ? process.env.APP_MIN_BUILD_IOS : process.env.APP_MIN_BUILD_ANDROID) || 0;
  const latest =
    Number(ios ? process.env.APP_LATEST_BUILD_IOS : process.env.APP_LATEST_BUILD_ANDROID) || 0;
  const storeUrl =
    (ios ? process.env.APP_STORE_URL_IOS : process.env.APP_STORE_URL_ANDROID) || null;
  if (!min && !latest) return null; // nada configurado → fail-open
  return { minBuild: min, latestBuild: latest, storeUrl };
}

/**
 * A carteira só está "pronta" quando há dado de verdade para mostrar.
 *
 * A ordem dos testes é a barata primeiro: fora do gate (a esmagadora maioria)
 * responde sem tocar no banco. Esta rota é o gate canônico do app e roda a cada
 * abertura — não pode ganhar uma query por chamada.
 */
async function investmentsReady(userId: string, email: string | null): Promise<boolean> {
  if (!investmentsEnabledFor(email) || !finCoreConfigured()) return false;
  const state = await prisma.investmentPortfolioSync.findUnique({
    where: { userId },
    select: { syncedAt: true },
  });
  return Boolean(state?.syncedAt);
}

function noStoreJson<T>(body: T, status = 200): NextResponse {
  const res = NextResponse.json(body, { status });
  res.headers.set("Cache-Control", "private, no-store, max-age=0");
  return res;
}

export async function GET(request: Request) {
  const platform = new URL(request.url).searchParams.get("platform");

  const session = await auth();
  if (!session?.user?.id) {
    return noStoreJson({ error: "Unauthorized" }, 401);
  }

  const userId = session.user.id;

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      email: true,
      onboardingCompleted: true,
      plan: true,
      planStatus: true,
      planExpiresAt: true,
      iapPlan: true,
      iapPlanStatus: true,
      iapPlanExpiresAt: true,
      iapGracePeriodExpiresAt: true,
      iapEnvironment: true,
      familyApprovalStatus: true,
      stripeSubId: true,
    },
  });

  if (!user) {
    return noStoreJson({ error: "User not found" }, 404);
  }

  const admin = isAdmin(user.email);
  const effective = getEffectivePlan(user);

  // Teste da família ainda aguardando liberação: sem acesso, mas NÃO é paywall
  // de compra (não deve oferecer assinatura). App exibe "aguardando aprovação".
  if (!admin && user.familyApprovalStatus === "pending") {
    const body: AccessResponse = {
      canAccessApp: false,
      paywallRequired: false,
      reason: "pending_approval",
      plan: null,
      user: {
        id: userId,
        email: user.email,
        isAdmin: false,
        onboardingCompleted: user.onboardingCompleted,
      },
      update: updateFor(platform),
    };
    return noStoreJson(body);
  }

  // Admin bypass: acesso liberado independente de plano.
  // `plan` ainda reflete o estado real (pode ser null) — útil pra debug e UI.
  if (admin) {
    const body: AccessResponse = {
      canAccessApp: true,
      paywallRequired: false,
      reason: null,
      ...((await investmentsReady(userId, user.email)) ? { investmentsApiReady: true } : {}),
      plan: effective.plan
        ? {
            source: effective.source === "none" ? null : effective.source,
            name: effective.plan,
            expiresAt: effective.expiresAt ? effective.expiresAt.toISOString() : null,
          }
        : null,
      user: {
        id: userId,
        email: user.email,
        isAdmin: true,
        onboardingCompleted: user.onboardingCompleted,
      },
      update: updateFor(platform),
    };
    return noStoreJson(body);
  }

  const canAccess = effective.status === "active" || effective.status === "trialing";
  const reason = reasonFromEffective(effective.status, user.iapPlanStatus);
  const courtesy = isCourtesyAccess(user);

  const body: AccessResponse = {
    canAccessApp: canAccess,
    paywallRequired: !canAccess,
    reason,
    ...(courtesy ? { courtesy: true } : {}),
    ...((await investmentsReady(userId, user.email)) ? { investmentsApiReady: true } : {}),
    plan: effective.plan
      ? {
          source: effective.source === "none" ? null : effective.source,
          name: effective.plan,
          expiresAt: effective.expiresAt ? effective.expiresAt.toISOString() : null,
        }
      : null,
    user: {
      id: userId,
      email: user.email,
      isAdmin: false,
      onboardingCompleted: user.onboardingCompleted,
    },
    update: updateFor(platform),
  };

  return noStoreJson(body);
}
