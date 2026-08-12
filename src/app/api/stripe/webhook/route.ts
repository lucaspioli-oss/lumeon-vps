import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { stripe, PLAN_DAYS, PRICE_IDS, PlanInterval } from "@/lib/stripe";
import { hash } from "bcryptjs";
import { randomBytes } from "crypto";
import Stripe from "stripe";
import { sendTrialStartEmail, sendWelcomeEmail, sendTrialConvertedEmail, sendCancellationEmail } from "@/lib/email";
import { validateTaxId } from "@/lib/validate-tax-id";

import { sendFbCapiPurchase, sendFbCapiStartTrial, sendFbCapiTrialConvert, sendFbCapiRenewal } from "@/lib/fb-capi";

const PLAN_PRICES: Record<string, number> = { monthly: 29.9, quarterly: 74.9, annual: 238.8 };

/** Folga após o fim do período pago, para a renovação ter tempo de acontecer. */
const GRACE_DAYS: Record<PlanInterval, number> = { monthly: 3, quarterly: 5, annual: 5 };

/**
 * Fim do período corrente da assinatura na Stripe.
 * A API nova moveu `current_period_end` do topo para dentro de `items.data[]`.
 */
function subscriptionPeriodEnd(sub: Stripe.Subscription): Date | null {
  const legacy = (sub as unknown as { current_period_end?: number }).current_period_end;
  const fromItem = sub.items?.data?.[0]?.current_period_end;
  const ts = legacy ?? fromItem;
  return ts ? new Date(ts * 1000) : null;
}

/**
 * Até quando o acesso vale, ancorado no período que a Stripe realmente cobriu.
 *
 * Antes era `hoje + PLAN_DAYS`, o que descolava do ciclo real: numa fatura
 * recuperada com atraso (cobrança falha → retry dias depois) o acesso passava
 * do período pago — um caso real chegou a 13 dias a mais. Sem a assinatura em
 * mãos, mantém o comportamento antigo como fallback.
 */
function accessExpiresAt(sub: Stripe.Subscription | null, plan: PlanInterval): Date {
  const periodEnd = sub ? subscriptionPeriodEnd(sub) : null;
  const grace = GRACE_DAYS[plan] ?? 3;
  if (periodEnd) {
    const d = new Date(periodEnd);
    d.setDate(d.getDate() + grace);
    return d;
  }
  const d = new Date();
  d.setDate(d.getDate() + (PLAN_DAYS[plan] || 33));
  return d;
}

/**
 * Extract subscription ID from a Stripe Invoice.
 * New Stripe SDK moved `subscription` to `parent.subscription_details.subscription`.
 */
function getInvoiceSubId(invoice: Stripe.Invoice): string | null {
  // Legacy field (older SDK versions)
  if (invoice.subscription) {
    return typeof invoice.subscription === "string"
      ? invoice.subscription
      : (invoice.subscription as { id?: string })?.id || null;
  }
  // New Stripe SDK: parent.subscription_details.subscription
  const parent = (invoice as Record<string, unknown>).parent as
    | { subscription_details?: { subscription?: string } }
    | undefined;
  if (parent?.subscription_details?.subscription) {
    return parent.subscription_details.subscription;
  }
  return null;
}

/**
 * Extract subscription ID from a Stripe Checkout Session.
 */
function getSessionSubId(session: Stripe.Checkout.Session): string | null {
  if (session.subscription) {
    return typeof session.subscription === "string"
      ? session.subscription
      : (session.subscription as { id?: string })?.id || null;
  }
  return null;
}

// Desconecta WhatsApp quando plano é revogado (cancelamento, reembolso, disputa)
async function disconnectWhatsApp(userId: string) {
  try {
    await prisma.settings.updateMany({
      where: { userId },
      data: { whatsappOptIn: false, whatsappVerified: false, whatsappPhone: null },
    });
    await prisma.notificationSchedule.deleteMany({ where: { userId } });
    console.log(`[stripe-webhook] WhatsApp desconectado para user ${userId}`);
  } catch (err) {
    console.error(`[stripe-webhook] Falha ao desconectar WhatsApp para user ${userId}:`, err);
  }
}

// Disable body parsing — Stripe needs raw body for signature verification
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const body = await request.text();
  const sig = request.headers.get("stripe-signature");

  if (!sig) {
    return NextResponse.json({ error: "Missing signature" }, { status: 400 });
  }

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(
      body,
      sig,
      process.env.STRIPE_WEBHOOK_SECRET!
    );
  } catch (err) {
    console.error("[stripe-webhook] Signature verification failed:", err);
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  try {
    switch (event.type) {
      case "checkout.session.completed": {
        const rawSession = event.data.object as Stripe.Checkout.Session;
        // Recarrega a session com tax_ids expandido (não vem no payload do webhook por padrão)
        let session: Stripe.Checkout.Session = rawSession;
        try {
          session = await stripe.checkout.sessions.retrieve(rawSession.id, {
            expand: ["customer_details.tax_ids"],
          });
        } catch (err) {
          console.error("[stripe-webhook] Failed to expand session tax_ids:", err);
        }
        const plan = (session.metadata?.plan || "monthly") as PlanInterval;
        // Idioma da LP de origem (/en, /es) — persistido p/ o app sair traduzido.
        const checkoutLocale = ["pt-BR", "en", "es"].includes(session.metadata?.locale || "")
          ? (session.metadata!.locale as string)
          : null;

        // Extrai dados fiscais para emissão de NFS-e
        // Prioridade: custom_field "cpf_cnpj" (Payment Links) > tax_id_collection (Checkout API)
        const cpfCustomField = session.custom_fields?.find((f) => f.key === "cpf_cnpj");
        const cpfCustomValue = cpfCustomField?.text?.value || null;
        const taxIdEntry = session.customer_details?.tax_ids?.[0];
        const taxIdValueRaw = cpfCustomValue || taxIdEntry?.value || null;

        let taxIdValue: string | null = null;
        let taxIdType: string | null = taxIdEntry?.type || null;
        let taxIdInvalid = false;
        if (taxIdValueRaw) {
          const v = validateTaxId(taxIdValueRaw);
          taxIdValue = v.normalized || null;
          taxIdType = v.type || taxIdType;
          taxIdInvalid = !v.valid;
          if (taxIdInvalid) {
            console.warn(`[stripe-webhook] CPF/CNPJ inválido recebido: "${taxIdValueRaw}" → normalizado "${v.normalized}" (session ${session.id})`);
          }
        }

        const billingAddr = session.customer_details?.address || null;
        const billingName = session.customer_details?.name || null;

        // Determina se o checkout criou uma assinatura em trial
        // Busca a subscription para verificar o status real
        let isTrialing = false;
        let trialEndDate: Date | null = null;
        // Valor/moeda recorrentes reais da assinatura — usados no predicted_ltv do
        // StartTrial e como fallback de valor do Purchase (cobre BRL, USD e Adaptive Pricing).
        let recurringAmount: number | null = null;
        let recurringCurrency: string | null = null;
        let sessionSub: Stripe.Subscription | null = null;
        const sessionSubId = getSessionSubId(session);
        if (sessionSubId) {
          try {
            const sub = await stripe.subscriptions.retrieve(sessionSubId);
            sessionSub = sub;
            if (sub.status === "trialing" && sub.trial_end) {
              isTrialing = true;
              trialEndDate = new Date(sub.trial_end * 1000);
            }
            const subItem = sub.items?.data?.[0];
            if (subItem?.price?.unit_amount != null) recurringAmount = subItem.price.unit_amount / 100;
            if (subItem?.price?.currency) recurringCurrency = subItem.price.currency;
          } catch (err) {
            console.error("[stripe-webhook] Failed to retrieve subscription for trial check:", err);
          }
        }

        const expiresAt = isTrialing && trialEndDate
          ? trialEndDate  // acesso até fim do trial
          : accessExpiresAt(sessionSub, plan);

        // 1. Try to find user by client_reference_id (logged-in checkout)
        let userId = session.client_reference_id || session.metadata?.userId;

        // 2. If no userId, find/create user by email from Stripe
        if (!userId) {
          const email =
            session.customer_details?.email ||
            session.customer_email ||
            null;

          if (!email) {
            console.error("[stripe-webhook] No userId and no email in checkout session");
            break;
          }

          let user = await prisma.user.findUnique({
            where: { email: email.toLowerCase().trim() },
            select: { id: true },
          });

          if (!user) {
            // Create new user — random password, they'll reset via email
            const tempPassword = randomBytes(16).toString("hex");
            const hashedPassword = await hash(tempPassword, 12);

            user = await prisma.user.create({
              data: {
                email: email.toLowerCase().trim(),
                password: hashedPassword,
                name: session.customer_details?.name || null,
              },
              select: { id: true },
            });

            console.log(`[stripe-webhook] Created new user ${user.id} for email ${email}`);
          }

          userId = user.id;
        }

        // Antes de sobrescrever, cancela a sub antiga no Stripe se existir e for diferente
        const existingUser = await prisma.user.findUnique({
          where: { id: userId },
          select: { stripeSubId: true },
        });
        const newSubId = sessionSubId || "";
        if (existingUser?.stripeSubId && existingUser.stripeSubId !== newSubId) {
          // Verificar qual sub é mais recente — NUNCA cancelar a mais nova
          try {
            const existingSub = await stripe.subscriptions.retrieve(existingUser.stripeSubId);
            const newSub = await stripe.subscriptions.retrieve(newSubId);
            if (existingSub.created < newSub.created) {
              // Sub existente é mais antiga → cancelar
              await stripe.subscriptions.cancel(existingUser.stripeSubId);
              console.log(`[stripe-webhook] Canceled older sub ${existingUser.stripeSubId} for user ${userId}`);
            } else {
              // Sub existente é mais NOVA → webhook atrasado, ignorar
              console.log(`[stripe-webhook] Ignoring stale checkout — existing sub ${existingUser.stripeSubId} is newer than ${newSubId}`);
              break;
            }
          } catch (err) {
            console.error(`[stripe-webhook] Failed to compare subs for user ${userId}:`, err);
          }
        }

        await prisma.user.update({
          where: { id: userId },
          data: {
            plan,
            planStatus: isTrialing ? "trialing" : "active",
            planExpiresAt: expiresAt,
            trialEnd: trialEndDate,
            stripeCustomerId: session.customer as string,
            stripeSubId: newSubId,
            canceledRenewal: false,
            // Pagou de verdade → deixa de ser conta de teste/cortesia e passa a
            // contar como pagante nas métricas (/admin/stats, meta-intelligence).
            // Também zera o gate de aprovação da família, senão um convidado que
            // assinasse continuaria barrado em "pending_approval" apesar de pagar.
            isTestUser: false,
            familyApprovalStatus: null,
            // Só grava locale quando veio da LP internacional (en/es); evita
            // sobrescrever preferência existente com o padrão pt-BR.
            ...(checkoutLocale && checkoutLocale !== "pt-BR" ? { locale: checkoutLocale } : {}),
            lpOrigin: session.metadata?.lp_page || null,
            lpUtmSource: session.metadata?.utm_source || null,
            lpUtmMedium: session.metadata?.utm_medium || null,
            lpUtmCampaign: session.metadata?.utm_campaign || null,
            lpSessionId: session.metadata?.lp_session_id || null,
            fbFbp: session.metadata?.fb_fbp || null,
            fbFbc: session.metadata?.fb_fbc || null,
            // Dados fiscais p/ NFS-e (não sobrescreve se vier vazio)
            ...(taxIdValue ? { taxId: taxIdValue, taxIdInvalid } : {}),
            ...(taxIdType ? { taxIdType } : {}),
            ...(billingName ? { billingName } : {}),
            ...(billingAddr?.line1 ? { billingLine1: billingAddr.line1 } : {}),
            ...(billingAddr?.line2 ? { billingLine2: billingAddr.line2 } : {}),
            ...(billingAddr?.city ? { billingCity: billingAddr.city } : {}),
            ...(billingAddr?.state ? { billingState: billingAddr.state } : {}),
            ...(billingAddr?.postal_code ? { billingPostalCode: billingAddr.postal_code } : {}),
            ...(billingAddr?.country ? { billingCountry: billingAddr.country } : {}),
          },
        });

        if (isTrialing) {
          console.log(`[stripe-webhook] User ${userId} started TRIAL plan=${plan} until ${trialEndDate?.toISOString()}`);
        } else {
          console.log(`[stripe-webhook] User ${userId} activated plan=${plan} until ${expiresAt.toISOString()}`);
        }

        const purchaseEmail = session.customer_details?.email || session.customer_email || null;

        // Envia email conforme o tipo de checkout
        if (purchaseEmail) {
          if (isTrialing) {
            sendTrialStartEmail(purchaseEmail, plan, checkoutLocale).catch((err) => {
              console.error(`[stripe-webhook] sendTrialStartEmail failed for ${purchaseEmail}:`, err);
            });
          } else {
            sendWelcomeEmail(purchaseEmail, checkoutLocale).catch((err) => {
              console.error(`[stripe-webhook] sendWelcomeEmail failed for ${purchaseEmail}:`, err);
            });
          }
        }

        // Marca lead como convertido se existir
        if (purchaseEmail) {
          await prisma.lpLead.updateMany({
            where: { email: purchaseEmail.toLowerCase().trim(), converted: false },
            data: { converted: true },
          }).catch(() => {});
        }

        // Registra checkout_complete no LP Analytics
        const lpSessionId = session.metadata?.lp_session_id;
        if (lpSessionId) {
          await prisma.lpEvent.create({
            data: {
              id: `stripe_${session.id}`,
              sessionId: lpSessionId,
              event: "checkout_complete",
              page: session.metadata?.lp_page || "lp_a",
              source: session.metadata?.utm_source ?? null,
              medium: session.metadata?.utm_medium ?? null,
              campaign: session.metadata?.utm_campaign ?? null,
              value: JSON.stringify({ plan, price: PLAN_PRICES[plan] ?? 49.9, orderId: session.id }),
            },
          }).catch(() => {});
        }

        // Facebook Conversions API
        const fbEmail = session.customer_details?.email || session.customer_email || null;
        const fbName = session.customer_details?.name || null;
        const fbPhone = session.customer_details?.phone || null;
        const fbp = session.metadata?.fb_fbp || null;
        const fbc = session.metadata?.fb_fbc || null;
        const clientIp = session.metadata?.client_ip || null;
        const clientUa = session.metadata?.client_ua || null;

        // Tenta buscar telefone do WhatsApp se nao veio do Stripe
        let phone = fbPhone;
        if (!phone && userId) {
          const settings = await prisma.settings.findFirst({
            where: { userId, whatsappVerified: true },
            select: { whatsappPhone: true },
          });
          if (settings?.whatsappPhone) phone = settings.whatsappPhone;
        }

        // Moeda real da sessão (Stripe devolve em minúsculas); valor cobrado em centavos.
        const fbCurrency = session.currency || recurringCurrency || "brl";
        const fbCountry = billingAddr?.country || null;
        if (isTrialing) {
          sendFbCapiStartTrial({
            email: fbEmail, name: fbName, phone, fbp, fbc, clientIp, clientUa, country: fbCountry,
            plan, sessionId: session.id,
            predictedLtv: recurringAmount ?? undefined,
            currency: fbCurrency,
          }).catch(() => {});
        } else {
          sendFbCapiPurchase({
            email: fbEmail, name: fbName, phone, fbp, fbc, clientIp, clientUa, country: fbCountry,
            plan, orderId: session.id,
            value: session.amount_total != null ? session.amount_total / 100 : (recurringAmount ?? undefined),
            currency: fbCurrency,
          }).catch(() => {});
        }

        break;
      }

      case "invoice.payment_succeeded": {
        const invoice = event.data.object as Stripe.Invoice;
        const subId = getInvoiceSubId(invoice);

        if (!subId) {
          console.error(`[stripe-webhook] invoice.payment_succeeded: could not extract subscription ID from invoice ${invoice.id}`);
          break;
        }

        // Ignora faturas de R$ 0 (geradas no início de trials — não é conversão)
        if ((invoice.amount_paid || 0) === 0) {
          console.log(`[stripe-webhook] Invoice R$0 ignored (trial start) for sub ${subId}`);
          break;
        }

        const user = await prisma.user.findFirst({
          where: { stripeSubId: subId },
          select: { id: true, plan: true, planStatus: true },
        });

        if (!user) {
          console.error(`[stripe-webhook] No user found for subscription ${subId}`);
          break;
        }

        const plan = (user.plan || "monthly") as PlanInterval;
        // Ancora no período que a Stripe cobriu, não em "hoje": uma fatura
        // recuperada dias depois da falha não deve esticar o acesso.
        let invoiceSub: Stripe.Subscription | null = null;
        try {
          invoiceSub = await stripe.subscriptions.retrieve(subId);
        } catch (err) {
          console.error(`[stripe-webhook] Failed to retrieve subscription ${subId} for expiry:`, err);
        }
        const expiresAt = accessExpiresAt(invoiceSub, plan);

        const wasTrialing = user.planStatus === "trialing";

        // Valor/moeda reais efetivamente cobrados nesta fatura (cobre BRL, USD e Adaptive Pricing).
        const invoiceCurrency = invoice.currency || "brl";
        const invoiceValue = (invoice.amount_paid ?? 0) / 100;

        // Busca email + fbp/fbc + telefone para CAPI
        const invoiceUser = await prisma.user.findUnique({
          where: { id: user.id },
          select: { email: true, name: true, fbFbp: true, fbFbc: true, locale: true, billingCountry: true },
        });
        // País real para advanced matching: cobrança da fatura > país salvo no User.
        const invoiceCountry = (invoice.customer_address?.country || invoiceUser?.billingCountry) ?? null;
        // Tenta buscar telefone do WhatsApp
        const invoicePhone = await prisma.settings.findFirst({
          where: { userId: user.id, whatsappVerified: true },
          select: { whatsappPhone: true },
        }).then(s => s?.whatsappPhone || null).catch(() => null);

        await prisma.user.update({
          where: { id: user.id },
          data: {
            planStatus: "active",
            planExpiresAt: expiresAt,
            // trialEnd é preservado como registro histórico (indica que user veio de trial)
          },
        });

        if (wasTrialing) {
          console.log(`[stripe-webhook] Trial CONVERTED to paid for user ${user.id}, plan=${plan}`);
          // Email de confirmação de conversão (trial → pago)
          if (invoiceUser?.email) {
            sendTrialConvertedEmail(invoiceUser.email, plan, invoiceUser.locale).catch((err) => {
              console.error(`[stripe-webhook] sendTrialConvertedEmail failed for ${invoiceUser.email}:`, err);
            });
          }
          // Trial converteu → dispara Purchase real + TrialConvert (sinal de qualidade)
          sendFbCapiPurchase({
            email: invoiceUser?.email || null,
            name: invoiceUser?.name || null,
            phone: invoicePhone,
            fbp: invoiceUser?.fbFbp || null,
            fbc: invoiceUser?.fbFbc || null,
            country: invoiceCountry,
            plan,
            orderId: invoice.id,
            value: invoiceValue,
            currency: invoiceCurrency,
          }).catch(() => {});
          sendFbCapiTrialConvert({
            email: invoiceUser?.email || null,
            name: invoiceUser?.name || null,
            phone: invoicePhone,
            fbp: invoiceUser?.fbFbp || null,
            fbc: invoiceUser?.fbFbc || null,
            country: invoiceCountry,
            plan,
            invoiceId: invoice.id,
            value: invoiceValue,
            currency: invoiceCurrency,
          }).catch(() => {});
        } else if (invoice.billing_reason === "subscription_create") {
          // Primeira fatura de compra direta (sem trial): o Purchase de aquisição JÁ foi
          // enviado no checkout.session.completed. Não redispara aqui (evita duplicação).
          console.log(`[stripe-webhook] First invoice paid for user ${user.id} (Purchase já enviado no checkout), plan=${plan}`);
        } else {
          // Renovação recorrente (subscription_cycle / update): NÃO é Purchase — dispara
          // evento custom Renewal para não poluir a atribuição/otimização de aquisição.
          console.log(`[stripe-webhook] Renewal for user ${user.id}, plan=${plan} → evento Renewal (nao Purchase)`);
          sendFbCapiRenewal({
            email: invoiceUser?.email || null,
            name: invoiceUser?.name || null,
            phone: invoicePhone,
            fbp: invoiceUser?.fbFbp || null,
            fbc: invoiceUser?.fbFbc || null,
            country: invoiceCountry,
            plan,
            invoiceId: invoice.id,
            value: invoiceValue,
            currency: invoiceCurrency,
          }).catch(() => {});
        }
        break;
      }

      case "invoice.payment_failed": {
        const invoice = event.data.object as Stripe.Invoice;
        const subId = getInvoiceSubId(invoice);

        if (!subId) {
          console.error(`[stripe-webhook] invoice.payment_failed: could not extract subscription ID from invoice ${invoice.id}`);
          break;
        }

        const user = await prisma.user.findFirst({
          where: { stripeSubId: subId },
          select: { id: true },
        });

        if (user) {
          await prisma.user.update({
            where: { id: user.id },
            data: { planStatus: "past_due" },
          });
          console.log(`[stripe-webhook] Payment failed for user ${user.id}`);
        }
        break;
      }

      case "customer.subscription.deleted": {
        const sub = event.data.object as Stripe.Subscription;

        // Safety: also match by customer ID to find user, then verify subId matches
        const user = await prisma.user.findFirst({
          where: { stripeSubId: sub.id },
          select: { id: true, pendingPlan: true, stripeCustomerId: true, stripeSubId: true },
        });

        // If user's current stripeSubId is DIFFERENT from the deleted sub, ignore
        // (webhook for an old sub arrived after a new sub was already set)
        if (user && user.stripeSubId && user.stripeSubId !== sub.id) {
          console.log(`[stripe-webhook] Ignoring stale subscription.deleted for ${sub.id} — user has newer sub ${user.stripeSubId}`);
          break;
        }

        if (user) {
          // Only execute pending upgrade if the subscription was canceled by
          // the USER's own upgrade flow (cancel_at_period_end), NOT by admin refund/manual cancel.
          // Check: sub.cancellation_details.reason === "cancellation_requested" means user-initiated
          // If it was canceled via API (admin refund), reason is usually null or "payment_failed"
          const wasUserUpgrade = user.pendingPlan
            && user.stripeCustomerId
            && sub.cancellation_details?.reason === "cancellation_requested";

          if (wasUserUpgrade) {
            // Executar upgrade agendado: criar nova assinatura com o plano pendente
            try {
              const newPlan = user.pendingPlan as PlanInterval;
              const defaultPayment = typeof sub.default_payment_method === "string"
                ? sub.default_payment_method
                : (sub.default_payment_method as Stripe.PaymentMethod | null)?.id;

              const newSub = await stripe.subscriptions.create({
                customer: user.stripeCustomerId,
                items: [{ price: PRICE_IDS[newPlan] }],
                ...(defaultPayment ? { default_payment_method: defaultPayment } : {}),
              });

              // Era `current_period_end + PLAN_DAYS` (fim do período + 33 dias
              // num mensal = quase dois meses de acesso), e `current_period_end`
              // saiu do topo da API nova, o que dava Date inválido.
              const expiresAt = accessExpiresAt(newSub, newPlan);

              await prisma.user.update({
                where: { id: user.id },
                data: {
                  plan: newPlan,
                  planStatus: "active",
                  stripeSubId: newSub.id,
                  planExpiresAt: expiresAt,
                  pendingPlan: null,
                  upgradeRemindedAt: null,
                },
              });
              await prisma.planChangeLog.create({
                data: {
                  userId: user.id,
                  action: "execute_upgrade",
                  toPlan: newPlan,
                  stripeSubId: newSub.id,
                  amountCents: newSub.items.data[0]?.price?.unit_amount ?? null,
                  scheduledFor: new Date(newSub.current_period_end * 1000),
                },
              });
              console.log(`[stripe-webhook] Upgrade executado: ${newPlan} para user ${user.id}`);
            } catch (err) {
              console.error("[stripe-webhook] Falha ao executar upgrade:", err);
              await prisma.user.update({
                where: { id: user.id },
                data: { planStatus: "canceled", stripeSubId: null, pendingPlan: null },
              });
              await disconnectWhatsApp(user.id);
            }
          } else {
            // Normal cancellation (admin, refund, payment failure, etc.)
            // Always clear pendingPlan to prevent accidental upgrade
            await prisma.user.update({
              where: { id: user.id },
              data: { planStatus: "canceled", stripeSubId: null, pendingPlan: null },
            });
            await disconnectWhatsApp(user.id);
            console.log(`[stripe-webhook] Subscription canceled for user ${user.id} (pendingPlan cleared)`);
          }
        }
        break;
      }

      case "charge.refunded": {
        const charge = event.data.object as Stripe.Charge;

        // Only revoke on full refund
        if (charge.amount_refunded < charge.amount) break;

        // Find user via customer ID
        const customerId = charge.customer as string | null;
        if (!customerId) break;

        const user = await prisma.user.findFirst({
          where: { stripeCustomerId: customerId },
          select: { id: true, stripeSubId: true },
        });

        if (user) {
          // Cancel the Stripe subscription so MRR updates correctly
          if (user.stripeSubId) {
            try {
              await stripe.subscriptions.cancel(user.stripeSubId);
              console.log(`[stripe-webhook] Subscription ${user.stripeSubId} canceled after refund`);
            } catch (err) {
              console.log(`[stripe-webhook] Sub cancel skipped (may already be canceled):`, (err as Error).message);
            }
          }
          await prisma.user.update({
            where: { id: user.id },
            data: {
              planStatus: "refunded",
              planExpiresAt: null,
              pendingPlan: null, // Clear to prevent accidental upgrade on subscription.deleted
              stripeSubId: null,
            },
          });
          await disconnectWhatsApp(user.id);
          console.log(`[stripe-webhook] Full refund — access revoked for user ${user.id} (pendingPlan cleared)`);
        }
        break;
      }

      case "charge.dispute.created": {
        // Chargeback filed — suspend access immediately
        const dispute = event.data.object as Stripe.Dispute;
        const customerId = dispute.customer as string | null;
        if (!customerId) break;

        const user = await prisma.user.findFirst({
          where: { stripeCustomerId: customerId },
          select: { id: true },
        });

        if (user) {
          await prisma.user.update({
            where: { id: user.id },
            data: {
              planStatus: "disputed",
              planExpiresAt: null,
            },
          });
          await disconnectWhatsApp(user.id);
          console.log(`[stripe-webhook] Chargeback dispute — access suspended for user ${user.id}`);
        }
        break;
      }

      case "customer.subscription.updated": {
        const sub = event.data.object as Stripe.Subscription;

        const user = await prisma.user.findFirst({
          where: { stripeSubId: sub.id },
          select: { id: true, planStatus: true, plan: true, email: true, canceledRenewal: true },
        });

        if (!user) break;

        // Registra se o usuário cancelou a renovação automática (trial OU ativo)
        // cancel_at_period_end=true OU cancel_at com data definida = cancelou renovação
        if (user.planStatus === "trialing" || user.planStatus === "active") {
          const nowCanceled = sub.cancel_at_period_end === true || sub.cancel_at != null;
          await prisma.user.update({
            where: { id: user.id },
            data: { canceledRenewal: nowCanceled },
          });
          if (nowCanceled) {
            console.log(`[stripe-webhook] ${user.planStatus} cancelou renovação automática: user ${user.id}`);
            // Email de confirmação de cancelamento — só dispara na primeira transição false→true
            if (user.canceledRenewal === false && user.email) {
              const expiresAt = sub.cancel_at
                ? new Date(sub.cancel_at * 1000)
                : sub.current_period_end
                  ? new Date(sub.current_period_end * 1000)
                  : null;
              sendCancellationEmail(user.email, expiresAt, user.plan || "monthly").catch((err) => {
                console.error(`[stripe-webhook] sendCancellationEmail failed for ${user.email}:`, err);
              });
            }
          } else {
            console.log(`[stripe-webhook] ${user.planStatus} reativou renovação automática: user ${user.id}`);
          }
        }

        // Trial → Active: quando assinatura sai do trial e vira ativa
        // Trial → Active: NÃO mudar aqui — esperar invoice.payment_succeeded confirmar o pagamento
        // O Stripe muda status pra "active" antes do pagamento ser processado
        if (sub.status === "active" && user.planStatus === "trialing") {
          console.log(`[stripe-webhook] Subscription leaving trial for user ${user.id} — waiting for invoice.payment_succeeded`);
          break;
        }

        // Past_due → Active: pagamento retried com sucesso (fallback caso invoice.payment_succeeded falhe)
        if (sub.status === "active" && user.planStatus === "past_due") {
          const plan = (user.plan || "monthly") as PlanInterval;
          const expiresAt = accessExpiresAt(sub, plan);
          await prisma.user.update({
            where: { id: user.id },
            data: { planStatus: "active", planExpiresAt: expiresAt },
          });
          console.log(`[stripe-webhook] Past_due RECOVERED to active for user ${user.id}`);
          break;
        }

        // Trial cancelado antes de converter
        if (sub.status === "canceled" && user.planStatus === "trialing") {
          await prisma.user.update({
            where: { id: user.id },
            data: { planStatus: "canceled", trialEnd: null },
          });
          await disconnectWhatsApp(user.id);
          console.log(`[stripe-webhook] Trial canceled (never paid) for user ${user.id}`);
          break;
        }

        // Revoke access if subscription becomes past_due, unpaid or canceled
        if (!["past_due", "unpaid", "canceled", "incomplete_expired"].includes(sub.status)) break;

        await prisma.user.update({
          where: { id: user.id },
          data: { planStatus: sub.status === "past_due" ? "past_due" : "canceled" },
        });
        // Desconecta WhatsApp para qualquer status que revogue acesso
        if (sub.status !== "past_due") {
          await disconnectWhatsApp(user.id);
        }
        console.log(`[stripe-webhook] Subscription status=${sub.status} for user ${user.id}`);
        break;
      }

      case "checkout.session.expired": {
        // Sessão expirou sem pagamento — captura email para remarketing se preenchido
        const session = event.data.object as Stripe.Checkout.Session;
        const email =
          session.customer_details?.email ||
          session.customer_email ||
          null;

        if (!email) break;

        const normalized = email.toLowerCase().trim();

        // Só salva se não for um usuário que já tem conta ativa
        const existingUser = await prisma.user.findUnique({
          where: { email: normalized },
          select: { id: true, planStatus: true },
        });

        if (existingUser?.planStatus === "active") break;

        // Upsert no LpLead — preserva se já existir
        const existingLead = await prisma.lpLead.findFirst({
          where: { email: normalized },
          orderBy: { createdAt: "desc" },
        });

        if (!existingLead) {
          await prisma.lpLead.create({
            data: {
              email: normalized,
              page: session.metadata?.lp_page || "lp_a",
              source: session.metadata?.utm_source || null,
              medium: session.metadata?.utm_medium || null,
              campaign: session.metadata?.utm_campaign || null,
              converted: false,
            },
          });
          console.log(`[stripe-webhook] Abandoned checkout lead captured: ${normalized}`);
        }
        break;
      }
    }
  } catch (err) {
    console.error("[stripe-webhook] Error processing event:", err);
    return NextResponse.json({ error: "Webhook handler failed" }, { status: 500 });
  }

  return NextResponse.json({ received: true });
}
