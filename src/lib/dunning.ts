import { prisma } from "@/lib/db";
import { sendUserChannels } from "@/lib/user-channels";
import { Resend } from "resend";

const resend = new Resend(process.env.RESEND_API_KEY);
const FROM = "Lumeon <suporte@lumeonapp.com>";
const BASE = process.env.NEXTAUTH_URL || "https://lumeonapp.com";
const SUPPORT_WA = "https://wa.me/5511940887781?text=Preciso%20de%20ajuda%20com%20meu%20pagamento%20no%20Lumeon";
const PAYMENT_LINK = `${BASE}/assinatura`;

// ── Dunning schedule ──────────────────────────────────────────
// Step 1: Day 0 (immediately when payment fails)
// Step 2: Day 2-3 after failure
// Step 3: Day 7-8 after failure
const DUNNING_STEPS = [
  { step: 1, minDays: 0,  maxDays: 1,  category: "dunning_1" },
  { step: 2, minDays: 2,  maxDays: 4,  category: "dunning_2" },
  { step: 3, minDays: 7,  maxDays: 10, category: "dunning_3" },
];

// ── Messages ──────────────────────────────────────────────────

function getWhatsAppMessage(step: number, name: string, wasTrial: boolean): string {
  const firstName = name?.split(" ")[0] || "Oi";

  if (step === 1) {
    const reason = wasTrial
      ? "Seu período de teste gratuito no Lumeon encerrou e não conseguimos processar a cobrança no cartão cadastrado."
      : "Não conseguimos processar a renovação do seu plano no Lumeon.";
    return `Oi ${firstName}! 😕 ${reason}

Seus dados e progresso estão todos salvos! Para continuar usando, atualize seu meio de pagamento acessando:
${PAYMENT_LINK}

Se precisar de ajuda, fala com a gente: ${SUPPORT_WA}`;
  }

  if (step === 2) {
    return `Oi ${firstName}! Passando pra lembrar que seu acesso ao Lumeon está pausado porque não conseguimos processar o pagamento.

Seu progresso tá salvo — hábitos, streak, XP, tudo! Atualiza o pagamento pra voltar de onde parou:
${PAYMENT_LINK}

Qualquer dúvida: ${SUPPORT_WA}`;
  }

  return `${firstName}, última mensagem sobre isso! Seu acesso ao Lumeon continua pausado.

Se quiser voltar, é só atualizar o pagamento:
${PAYMENT_LINK}

Se decidiu não continuar, sem problemas! Foi bom te ter por aqui. Se mudar de ideia, seus dados estarão salvos. 💜`;
}

function getEmailHtml(step: number, name: string, wasTrial: boolean = true): { subject: string; html: string } {
  const firstName = name?.split(" ")[0] || "";

  const subjects: Record<number, string> = {
    1: "Seu trial acabou — atualize o pagamento pra continuar no Lumeon",
    2: "Seu acesso ao Lumeon está pausado — seus dados estão salvos",
    3: "Última chance: atualize o pagamento ou seus dados serão removidos",
  };

  const bodies: Record<number, string> = {
    1: `<p>Oi${firstName ? ` ${firstName}` : ""}!</p>
<p>${wasTrial ? "Seu período de teste gratuito de 7 dias no Lumeon encerrou e não conseguimos processar a cobrança no cartão cadastrado." : "Não conseguimos processar a renovação do seu plano no Lumeon."}</p>
<p><strong>Seus dados e progresso estão todos salvos!</strong> Para continuar usando, atualize seu meio de pagamento:</p>`,
    2: `<p>Oi${firstName ? ` ${firstName}` : ""}!</p>
<p>Passando pra lembrar que seu acesso ao Lumeon está pausado porque não conseguimos processar o pagamento.</p>
<p>Seu progresso tá salvo — hábitos, streak, XP, tudo! Atualiza o pagamento pra voltar de onde parou:</p>`,
    3: `<p>${firstName ? `${firstName}, ` : ""}última mensagem sobre isso!</p>
<p>Seu acesso ao Lumeon continua pausado. Se quiser voltar, é só atualizar o pagamento.</p>
<p>Se decidiu não continuar, sem problemas! Foi bom te ter por aqui. Se mudar de ideia, seus dados estarão salvos. 💜</p>`,
  };

  return {
    subject: subjects[step] || subjects[1],
    html: `<!DOCTYPE html>
<html lang="pt-BR">
<head><meta charset="UTF-8"/></head>
<body style="margin:0;padding:0;background:#060912;font-family:'Inter',-apple-system,sans-serif;">
<table width="100%" cellpadding="0" cellspacing="0" style="background:#060912;">
<tr><td align="center" style="padding:40px 16px;">
  <table width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#0B0F1A;border-radius:20px;border:1px solid #1E2D4A;">
    <tr><td style="padding:40px 40px 20px;text-align:center;border-bottom:1px solid #1E2D4A;">
      <img src="${BASE}/logo-lumeon.png" alt="Lumeon" width="120" style="height:auto;"/>
    </td></tr>
    <tr><td style="padding:32px 40px;color:#C4B5FD;font-size:15px;line-height:1.7;">
      ${bodies[step] || bodies[1]}
      <div style="text-align:center;margin:28px 0;">
        <a href="${PAYMENT_LINK}" style="display:inline-block;background:#8B5CF6;color:#fff;font-weight:700;font-size:15px;padding:14px 36px;border-radius:12px;text-decoration:none;">Atualizar pagamento</a>
      </div>
      <p style="font-size:13px;color:#8A8F98;">Precisa de ajuda? <a href="${SUPPORT_WA}" style="color:#A78BFA;">Fale conosco no WhatsApp</a></p>
    </td></tr>
  </table>
</td></tr>
</table>
</body></html>`,
  };
}

// ── Core dunning processor ────────────────────────────────────

export async function processDunning() {
  try {
    // Find all past_due users
    const pastDueUsers = await prisma.user.findMany({
      where: { planStatus: "past_due", stripeCustomerId: { not: null } },
      select: {
        id: true,
        name: true,
        email: true,
        trialEnd: true,
        planExpiresAt: true,
        settings: {
          select: { whatsappPhone: true, whatsappVerified: true, whatsappOptIn: true },
        },
      },
    });

    if (pastDueUsers.length === 0) return;

    console.log(`[dunning] Processing ${pastDueUsers.length} past_due users`);

    for (const user of pastDueUsers) {
      try {
        // Determine when the payment failed (trialEnd or planExpiresAt)
        const wasTrial = !!user.trialEnd;
        const failedAt = user.trialEnd || user.planExpiresAt;
        if (!failedAt) continue;

        const daysSinceFailure = Math.floor((Date.now() - failedAt.getTime()) / 86400000);

        // Find which dunning step to send
        for (const ds of DUNNING_STEPS) {
          if (daysSinceFailure < ds.minDays || daysSinceFailure > ds.maxDays) continue;

          // Check if already sent this step
          const dedupeKey = `${ds.category}_${user.id}`;
          const alreadySent = await prisma.notificationLog.findUnique({
            where: { dedupeKey },
          });
          if (alreadySent) continue;

          console.log(`[dunning] Sending step ${ds.step} to ${user.name} (${user.email}) — ${daysSinceFailure}d since failure`);

          // Cobrança é crítica: dispara push E WhatsApp em paralelo (modo 'both').
          // Se o user perde acesso por não pagar, vale o custo extra de garantir
          // que a mensagem chegue. Sem requireWhatsAppOptIn — dunning é transacional.
          const msg = getWhatsAppMessage(ds.step, user.name || "", wasTrial);
          const dispatch = await sendUserChannels({
            userId: user.id,
            title: "Pagamento pendente",
            body: msg,
            data: { actionUrl: "/assinatura", category: ds.category },
            mode: "both",
          });
          if (dispatch.pushSent) console.log(`[dunning] Push sent to ${user.name}`);
          if (dispatch.whatsappSent) console.log(`[dunning] WhatsApp sent to ${user.name}`);
          if (!dispatch.pushSent && !dispatch.whatsappSent) {
            console.log(`[dunning] No app channel reached ${user.email} (${dispatch.skipReason}) — email still goes`);
          }

          // Always send email (even if WhatsApp was sent)
          try {
            const { subject, html } = getEmailHtml(ds.step, user.name || "", wasTrial);
            await resend.emails.send({
              from: FROM,
              to: user.email,
              subject,
              html,
            });
            console.log(`[dunning] Email sent to ${user.email}`);
          } catch (err) {
            console.error(`[dunning] Email failed for ${user.email}:`, err);
          }

          // Log to prevent duplicates
          await prisma.notificationLog.create({
            data: {
              userId: user.id,
              category: ds.category,
              title: `Dunning step ${ds.step}`,
              body: `Payment recovery message ${ds.step}/3`,
              dedupeKey,
              status: "sent",
              sentAt: new Date(),
            },
          });

          // Only send one step per run per user
          break;
        }
      } catch (err) {
        console.error(`[dunning] Error processing user ${user.email}:`, err);
      }
    }
  } catch (err) {
    console.error("[dunning] Fatal error:", err);
  }
}
