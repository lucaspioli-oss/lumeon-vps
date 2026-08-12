import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { verifyEmailToken, signEmailToken } from "@/lib/email-token";

export const dynamic = "force-dynamic";

const BASE = process.env.NEXTAUTH_URL || "https://lumeonapp.com";

function page(title: string, message: string, linkText: string, linkHref: string): Response {
  const html = `<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width, initial-scale=1.0"/><title>${title}</title></head>
<body style="margin:0;background:#060912;font-family:'Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#EDEDED;">
<div style="min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;">
  <div style="max-width:440px;width:100%;background:#0B0F1A;border:1px solid #1E2D4A;border-radius:20px;padding:40px;text-align:center;">
    <img src="${BASE}/logo-lumeon.png" alt="Lumeon" width="120" style="height:auto;margin-bottom:24px;"/>
    <h1 style="font-size:22px;font-weight:800;margin:0 0 12px;">${title}</h1>
    <p style="font-size:15px;color:#8A8F98;line-height:1.7;margin:0 0 24px;">${message}</p>
    <a href="${linkHref}" style="color:#A78BFA;text-decoration:none;font-weight:600;font-size:14px;">${linkText}</a>
  </div>
</div>
</body></html>`;
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8" } });
}

export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get("token");
  const action = req.nextUrl.searchParams.get("action");
  const userId = verifyEmailToken(token);

  if (!userId) {
    return page(
      "Link inválido",
      "Este link de cancelamento expirou ou é inválido. Você pode gerenciar suas preferências dentro do app.",
      "Ir para o Lumeon →",
      `${BASE}/settings`,
    );
  }

  const resubscribe = action === "resubscribe";
  try {
    await prisma.settings.upsert({
      where: { userId },
      update: resubscribe
        ? { emailOptOut: false, emailOptOutAt: null }
        : { emailOptOut: true, emailOptOutAt: new Date() },
      create: { userId, emailOptOut: !resubscribe, emailOptOutAt: resubscribe ? null : new Date() },
    });
  } catch (err) {
    console.error("[email/unsubscribe] Falha ao atualizar Settings:", err);
    return page("Algo deu errado", "Não conseguimos atualizar sua preferência agora. Tente de novo em instantes.", "Ir para o Lumeon →", `${BASE}/settings`);
  }

  if (resubscribe) {
    return page(
      "Inscrição reativada ✅",
      "Pronto! Você voltará a receber os e-mails do Lumeon que ajudam você a manter a rotina.",
      "Ir para o Lumeon →",
      `${BASE}/dash`,
    );
  }

  const resubUrl = `${BASE}/api/email/unsubscribe?action=resubscribe&token=${encodeURIComponent(signEmailToken(userId))}`;
  return page(
    "Inscrição cancelada",
    "Você não receberá mais e-mails de ativação e novidades do Lumeon. E-mails essenciais (cobrança, segurança) continuam sendo enviados. Mudou de ideia?",
    "Quero voltar a receber",
    resubUrl,
  );
}
