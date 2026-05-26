/**
 * POST /api/iap/verify-receipt
 *
 * Chamado pelo app Flutter logo após a Apple processar uma compra inicial.
 * Recebe o JWS de transação, valida via lib oficial Apple, vincula ao User
 * logado e atualiza `User.iap*`. Esse é o "warm path" que ativa o usuário
 * em segundos — antes do webhook ASN v2 chegar.
 *
 * Auth: NextAuth (`auth()`). Sem session → 401.
 * Feature flag: `IAP_ENABLED=false` (default) → 503 sem side-effect.
 */

import { NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { iapEnabled } from "@/lib/feature-flags";
import {
  verifyAppleTransaction,
  UntrustedAppleJwsError,
  MalformedAppleJwsError,
} from "@/lib/iap/apple-jws";
import {
  IAP_BUNDLE_ID,
  IAP_PRODUCT_IDS,
  productIdToPlan,
} from "@/lib/iap/products";
import { sendFbCapiPurchaseMobile } from "@/lib/fb-capi";
import {
  logPlanChange,
  IAP_SNAPSHOT_SELECT,
  type IapStateSnapshot,
} from "@/lib/plan/plan-change-log";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const bodySchema = z.object({
  productId: z.string().min(1),
  transactionId: z.string().min(1),
  plan: z.enum(["monthly", "quarterly", "annual"]).optional(),
  source: z.string().optional(),
  verificationData: z.string().min(1),
});

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  if (!iapEnabled()) {
    return NextResponse.json(
      { error: "IAP disabled", code: "IAP_DISABLED" },
      { status: 503 }
    );
  }

  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let parsed: z.infer<typeof bodySchema>;
  try {
    const json = await request.json();
    parsed = bodySchema.parse(json);
  } catch (err) {
    return NextResponse.json(
      {
        error: "Invalid request body",
        details: err instanceof z.ZodError ? err.issues : undefined,
      },
      { status: 400 }
    );
  }

  if (!IAP_PRODUCT_IDS.includes(parsed.productId as (typeof IAP_PRODUCT_IDS)[number])) {
    console.error(
      `[iap-verify] unknown_product user=${userId} productId=${parsed.productId}`
    );
    return NextResponse.json(
      { error: "Unknown product", code: "UNKNOWN_PRODUCT" },
      { status: 400 }
    );
  }

  // ---------- Verificação JWS via lib oficial Apple ----------
  let tx: Awaited<ReturnType<typeof verifyAppleTransaction>>;
  try {
    tx = await verifyAppleTransaction(parsed.verificationData);
  } catch (err) {
    if (err instanceof UntrustedAppleJwsError || err instanceof MalformedAppleJwsError) {
      console.error(
        `[iap-verify] jws_invalid user=${userId} reason=${err.name} msg=${err.message}`
      );
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }
    console.error(
      `[iap-verify] jws_error user=${userId} err=${err instanceof Error ? err.message : String(err)}`
    );
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  if (tx.bundleId !== IAP_BUNDLE_ID) {
    console.error(
      `[iap-verify] bundle_mismatch user=${userId} got=${tx.bundleId} expected=${IAP_BUNDLE_ID}`
    );
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  if (!IAP_PRODUCT_IDS.includes(tx.productId as (typeof IAP_PRODUCT_IDS)[number])) {
    console.error(
      `[iap-verify] tx_product_unknown user=${userId} productId=${tx.productId}`
    );
    return NextResponse.json(
      { error: "Unknown product", code: "UNKNOWN_PRODUCT" },
      { status: 400 }
    );
  }

  // Confere coerência opcional entre body e payload (info, não bloqueia).
  if (tx.transactionId !== parsed.transactionId) {
    console.error(
      `[iap-verify] tx_id_mismatch user=${userId} body=${parsed.transactionId} jws=${tx.transactionId}`
    );
  }

  // ---------- Anti-fraude: receipt já vinculado a outro user? ----------
  const existing = await prisma.user.findUnique({
    where: { iapOriginalTransactionId: tx.originalTransactionId },
    select: { id: true },
  });
  if (existing && existing.id !== userId) {
    console.error(
      `[iap-verify] receipt_conflict user=${userId} existingUser=${existing.id} originalTransactionId=${tx.originalTransactionId}`
    );
    return NextResponse.json(
      {
        error: "Receipt already linked to another account",
        code: "RECEIPT_ALREADY_LINKED",
      },
      { status: 409 }
    );
  }

  const plan = productIdToPlan(tx.productId);
  const expiresAt = tx.expiresDate ? new Date(tx.expiresDate) : null;
  const now = new Date();
  // Status é derivado da data do receipt. Nunca forçamos "active" pra um
  // receipt já expirado — quem decide acesso é getEffectivePlan().
  // Se a Apple cancelou/refundou, o webhook ASN v2 sobrepõe esse estado.
  const derivedStatus: "active" | "expired" = expiresAt && expiresAt > now ? "active" : "expired";

  // ---------- UPDATE atômico ----------
  // Estratégia do iapAppAccountToken (Patch Opção A):
  //   - Se o User já tem token, mantém (não sobrescreve).
  //   - Se o JWS trouxe um appAccountToken UUID v4 válido, adota esse (futuras
  //     notificações encontram o User direto pelo mesmo token que o app
  //     também conhece).
  //   - Se nenhum dos dois, gera um agora — endpoint /account-token devolve
  //     esse mesmo token nas chamadas seguintes.
  //
  // Também coletamos `email`/`name` aqui para o CAPI mobile (Fase 7
  // analytics) — buildUserData hasheia ambos SHA-256 antes do envio.
  const existingUserRow = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      iapAppAccountToken: true,
      email: true,
      name: true,
      ...IAP_SNAPSHOT_SELECT,
    },
  });
  const txToken = tx.appAccountToken;
  const txTokenValid = typeof txToken === "string" && UUID_RE.test(txToken);
  let resolvedAccountToken: string | null = existingUserRow?.iapAppAccountToken ?? null;
  if (!resolvedAccountToken) {
    resolvedAccountToken = txTokenValid ? txToken! : crypto.randomUUID();
  }

  const before: IapStateSnapshot = {
    iapPlan: existingUserRow?.iapPlan ?? null,
    iapPlanStatus: existingUserRow?.iapPlanStatus ?? null,
    iapPlanExpiresAt: existingUserRow?.iapPlanExpiresAt ?? null,
    iapOriginalTransactionId: existingUserRow?.iapOriginalTransactionId ?? null,
  };
  const after: IapStateSnapshot = {
    iapPlan: plan,
    iapPlanStatus: derivedStatus,
    iapPlanExpiresAt: expiresAt,
    iapOriginalTransactionId: tx.originalTransactionId,
  };

  try {
    await prisma.$transaction(async (txDb) => {
      await txDb.user.update({
        where: { id: userId },
        data: {
          iapOriginalTransactionId: tx.originalTransactionId,
          iapTransactionId: tx.transactionId,
          iapProductId: tx.productId,
          iapPlan: plan,
          iapEnvironment: tx.environment,
          iapPlanStatus: derivedStatus,
          iapPlanExpiresAt: expiresAt,
          iapAutoRenewStatus: true,
          ...(existingUserRow?.iapAppAccountToken
            ? {}
            : { iapAppAccountToken: resolvedAccountToken }),
        },
      });
      await logPlanChange(
        { userId, source: "iap_verify", before, after },
        txDb
      );
    });
  } catch (err) {
    // P2002 aqui só pode acontecer se outro user já está vinculado a esse
    // originalTransactionId — em tese o check anti-fraude acima já cobriu,
    // mas há janela de corrida com o webhook. Tratamos como conflito.
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      console.error(
        `[iap-verify] race_p2002 user=${userId} originalTransactionId=${tx.originalTransactionId}`
      );
      return NextResponse.json(
        {
          error: "Receipt already linked to another account",
          code: "RECEIPT_ALREADY_LINKED",
        },
        { status: 409 }
      );
    }
    console.error(
      `[iap-verify] db_error user=${userId} err=${err instanceof Error ? err.message : String(err)}`
    );
    return NextResponse.json(
      { error: "Internal error", code: "DB_ERROR" },
      { status: 500 }
    );
  }

  console.log(
    `[iap-verify] ok user=${userId} productId=${tx.productId} transactionId=${tx.transactionId} environment=${tx.environment}`
  );

  // CAPI Purchase mobile — fire-and-forget. event_id = `purchase_${transactionId}`
  // garante dedup com o Pixel client que o app iOS dispara em paralelo. Se a
  // Apple re-entregar o mesmo `transactionId` (restore, JWS replay), o
  // Facebook agrupa pelo eventID e conta 1 conversão única. Erros internos
  // são tratados em sendFbCapiPurchaseMobile (try/catch + console.error).
  // `plan` aqui é não-null porque tx.productId passou pela validação em
  // IAP_PRODUCT_IDS — o guard satisfaz o TS.
  if (plan) {
    void sendFbCapiPurchaseMobile({
      email: existingUserRow?.email ?? null,
      name: existingUserRow?.name ?? null,
      plan,
      transactionId: tx.transactionId,
    });
  }

  return NextResponse.json({
    ok: true,
    plan,
    expiresAt: expiresAt ? expiresAt.toISOString() : null,
    environment: tx.environment,
  });
}
