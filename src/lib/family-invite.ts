/**
 * Helpers do fluxo de teste da FAMÍLIA.
 *
 * Duas URLs:
 *  - Cadastro (pública, multi-uso):  /familia/{token}
 *  - Aprovação (secreta):            /familia-admin/{adminToken}
 *
 * Quem se cadastra entra como usuário de teste (isTestUser=true) em estado
 * "pending" e SÓ ganha acesso (planStatus="active" + planExpiresAt = +trialDays)
 * quando o admin aprova. Não conta como pagante ativo nem entra no CAC.
 */

import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { isAdmin } from "@/lib/admin";

export const FAMILY_TRIAL_DAYS_DEFAULT = 60;

/** Base URL pública, sem barra final. */
export function familyBaseUrl(): string {
  return (process.env.NEXTAUTH_URL || "https://lumeonapp.com").replace(/\/$/, "");
}

/**
 * Autoriza uma operação administrativa do fluxo família. Aceita:
 *  - adminToken secreto válido (FamilyInvite.adminToken), OU
 *  - sessão de um admin (ADMIN_EMAILS).
 */
export async function authorizeFamilyAdmin(adminToken: string | null | undefined): Promise<boolean> {
  if (adminToken) {
    const invite = await prisma.familyInvite.findUnique({
      where: { adminToken },
      select: { id: true },
    });
    if (invite) return true;
  }
  const session = await auth();
  if (session?.user?.email && isAdmin(session.user.email)) return true;
  return false;
}

/**
 * Avisa o admin no WhatsApp que há um novo pedido de teste. Best-effort: nunca
 * lança (o cadastro não pode quebrar por falha de notificação).
 */
export async function notifyAdminNewFamilyRequest(opts: {
  name: string;
  email: string;
  adminToken: string;
}): Promise<void> {
  try {
    const phone = (process.env.ADMIN_PHONE_MONITOR || "5511940887781").replace(/\D/g, "");
    if (!phone) return;
    const { sendTextMessage } = await import("@/lib/whatsapp");
    const approveUrl = `${familyBaseUrl()}/familia-admin/${opts.adminToken}`;
    const text =
      `🔔 *Novo pedido de teste (família)*\n\n` +
      `Nome: ${opts.name}\n` +
      `Email: ${opts.email}\n\n` +
      `Aprovar/recusar:\n${approveUrl}`;
    await sendTextMessage(phone, text);
  } catch (err) {
    console.error("[family-invite] notifyAdmin failed:", err instanceof Error ? err.message : err);
  }
}
