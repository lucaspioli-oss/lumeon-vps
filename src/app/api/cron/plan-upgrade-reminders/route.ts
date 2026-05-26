import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { stripe, PRICE_IDS, PlanInterval } from "@/lib/stripe";
import { sendUserChannels } from "@/lib/user-channels";

/**
 * GET/POST /api/cron/plan-upgrade-reminders
 *
 * Avisa via WhatsApp todos os usuários com upgrade agendado (pendingPlan != null)
 * cuja renovação está entre 36h e 60h à frente. Idempotente — usa o campo
 * upgradeRemindedAt para garantir que cada usuário receba 1 aviso por agendamento.
 *
 * Auth: header `Authorization: Bearer <CRON_SECRET>`.
 *
 * Recomendado rodar a cada 6h-12h via cron externo.
 */

const PLAN_LABELS: Record<string, string> = {
  monthly: "Mensal",
  quarterly: "Trimestral",
  annual: "Anual",
};

const WINDOW_MIN_MS = 36 * 60 * 60 * 1000;
const WINDOW_MAX_MS = 60 * 60 * 60 * 1000;

function formatBRL(cents: number) {
  return (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function formatDateBR(date: Date) {
  return date.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
}

async function handle(request: NextRequest) {
  const authHeader = request.headers.get("authorization") || "";
  const expected = process.env.CRON_SECRET;
  if (!expected) {
    return NextResponse.json({ error: "CRON_SECRET not configured" }, { status: 500 });
  }
  if (authHeader !== `Bearer ${expected}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const startedAt = new Date().toISOString();
  const now = Date.now();

  const candidates = await prisma.user.findMany({
    where: {
      pendingPlan: { not: null },
      stripeSubId: { not: null },
      planStatus: "active",
      upgradeRemindedAt: null,
    },
    select: {
      id: true,
      name: true,
      plan: true,
      pendingPlan: true,
      stripeSubId: true,
    },
  });

  const results: Array<{
    userId: string;
    status: "sent" | "skipped_out_of_window" | "skipped_no_channel" | "skipped_stripe_error" | "failed";
    detail?: string;
    renewsAt?: string;
  }> = [];

  for (const user of candidates) {
    try {
      const sub = await stripe.subscriptions.retrieve(user.stripeSubId!);
      const renewsAtMs = sub.current_period_end * 1000;
      const delta = renewsAtMs - now;

      if (delta < WINDOW_MIN_MS || delta > WINDOW_MAX_MS) {
        results.push({ userId: user.id, status: "skipped_out_of_window", renewsAt: new Date(renewsAtMs).toISOString() });
        continue;
      }

      // Valor do PLANO PENDENTE (não o atual — a sub ativa ainda é a do plano antigo).
      let pendingAmount: number | null = null;
      const pendingPriceId = PRICE_IDS[user.pendingPlan as PlanInterval];
      if (pendingPriceId) {
        try {
          const pendingPrice = await stripe.prices.retrieve(pendingPriceId);
          pendingAmount = pendingPrice.unit_amount ?? null;
        } catch {}
      }

      const renewsAt = new Date(renewsAtMs);
      const priceLabel = pendingAmount != null ? formatBRL(pendingAmount) : "(valor do novo plano)";
      const dateLabel = formatDateBR(renewsAt);
      const pendingLabel = PLAN_LABELS[user.pendingPlan!] ?? user.pendingPlan;
      const currentLabel = PLAN_LABELS[user.plan ?? ""] ?? user.plan;

      const firstName = (user.name || "").split(" ")[0] || "Oi";
      const message =
        `${firstName}, é a Lu 👋\n\n` +
        `Lembrete: em ~48h seu plano vai trocar de *${currentLabel}* pra *${pendingLabel}* ` +
        `e seu cartão será cobrado *${priceLabel}* em *${dateLabel}*.\n\n` +
        `Se quiser cancelar essa troca e continuar no ${currentLabel}, é só abrir o app, ` +
        `tocar no seu avatar e clicar no X ao lado de "Upgrade agendado". ✨`;

      const dispatch = await sendUserChannels({
        userId: user.id,
        title: "Troca de plano em ~48h",
        body: message,
        data: { actionUrl: "/settings", category: "plan_upgrade_reminder" },
        mode: "prefer-push",
      });

      // Marca como avisado se entregou em qualquer canal OU se o user não tem
      // canal disponível (não adianta retentar amanhã se não há pra onde mandar).
      const delivered = dispatch.pushSent || dispatch.whatsappSent;
      const noChannel = !delivered && !!dispatch.skipReason;
      if (delivered || noChannel) {
        await prisma.user.update({
          where: { id: user.id },
          data: { upgradeRemindedAt: new Date() },
        });
      }

      if (delivered) {
        results.push({ userId: user.id, status: "sent", renewsAt: renewsAt.toISOString() });
      } else if (noChannel) {
        results.push({ userId: user.id, status: "skipped_no_channel", detail: dispatch.skipReason });
      } else {
        results.push({ userId: user.id, status: "failed", detail: "send_failed" });
      }
    } catch (err) {
      const detail = err instanceof Error ? err.message : "unknown";
      console.error(`[cron/plan-upgrade-reminders] user ${user.id}:`, detail);
      results.push({ userId: user.id, status: "failed", detail });
    }
  }

  const sent = results.filter(r => r.status === "sent").length;
  return NextResponse.json({
    ok: true,
    startedAt,
    finishedAt: new Date().toISOString(),
    scanned: candidates.length,
    sent,
    results,
  });
}

export const GET = handle;
export const POST = handle;
