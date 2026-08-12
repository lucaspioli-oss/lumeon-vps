import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { stripe } from "@/lib/stripe";
import { hash } from "bcryptjs";

/**
 * Janela em que o session_id do Checkout ainda serve para definir a senha.
 * O fluxo real acontece em minutos (o usuário cai em /bem-vindo logo após pagar).
 */
const SETUP_WINDOW_MS = 24 * 60 * 60 * 1000;

export async function POST(request: NextRequest) {
  try {
    const { sessionId, password, name, email: newEmail } = await request.json();

    if (!sessionId || !password) {
      return NextResponse.json({ error: "Session ID and password required" }, { status: 400 });
    }

    if (typeof password !== "string" || password.length < 8) {
      return NextResponse.json({ error: "Senha deve ter pelo menos 8 caracteres" }, { status: 400 });
    }

    // Verify Stripe session
    const checkoutSession = await stripe.checkout.sessions.retrieve(sessionId);
    if (!checkoutSession || checkoutSession.payment_status !== "paid") {
      return NextResponse.json({ error: "Invalid session" }, { status: 400 });
    }

    // O session_id viaja na URL (/bem-vindo?session_id=...) — fica no histórico
    // do browser, no Referer e em analytics. Sem limite ele valia para sempre
    // como credencial de troca de senha/email: quem o obtivesse tomava a conta.
    // Agora expira e só pode ser usado uma vez.
    const createdAtMs = (checkoutSession.created ?? 0) * 1000;
    if (!createdAtMs || Date.now() - createdAtMs > SETUP_WINDOW_MS) {
      console.warn(`[onboarding/setup] session expirada para setup: ${sessionId}`);
      return NextResponse.json(
        { error: "Este link expirou. Use 'esqueci minha senha' para entrar.", code: "SESSION_EXPIRED" },
        { status: 410 }
      );
    }

    const jaUsada = await prisma.checkoutSetupUse.findUnique({
      where: { sessionId },
      select: { sessionId: true },
    });
    if (jaUsada) {
      console.warn(`[onboarding/setup] tentativa de reuso de session: ${sessionId}`);
      return NextResponse.json(
        { error: "Esta sessão já foi usada. Use 'esqueci minha senha' para entrar.", code: "SESSION_ALREADY_USED" },
        { status: 409 }
      );
    }

    const originalEmail =
      checkoutSession.customer_details?.email ||
      checkoutSession.customer_email ||
      null;

    if (!originalEmail) {
      return NextResponse.json({ error: "No email in session" }, { status: 400 });
    }

    // Find user
    const user = await prisma.user.findUnique({
      where: { email: originalEmail.toLowerCase().trim() },
      select: { id: true },
    });

    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    // If user wants to change email, check availability
    const finalEmail = newEmail
      ? newEmail.toLowerCase().trim()
      : originalEmail.toLowerCase().trim();

    if (newEmail && newEmail.toLowerCase().trim() !== originalEmail.toLowerCase().trim()) {
      const existing = await prisma.user.findUnique({
        where: { email: finalEmail },
        select: { id: true },
      });
      if (existing && existing.id !== user.id) {
        return NextResponse.json({ error: "Este email já está em uso" }, { status: 409 });
      }
    }

    // Update password, name, and optionally email
    const hashedPassword = await hash(password, 12);
    // Marca a sessão como usada na mesma transação: se o update falhar, o
    // usuário pode tentar de novo; se passar, o session_id não vale mais.
    await prisma.$transaction([
      prisma.user.update({
        where: { id: user.id },
        data: {
          password: hashedPassword,
          email: finalEmail,
          ...(name ? { name: name.trim() } : {}),
        },
      }),
      prisma.checkoutSetupUse.create({
        data: { sessionId, userId: user.id },
      }),
    ]);

    // Sync email change to Stripe customer
    if (newEmail && newEmail.toLowerCase().trim() !== originalEmail.toLowerCase().trim()) {
      const stripeCustomerId = checkoutSession.customer as string;
      if (stripeCustomerId) {
        await stripe.customers.update(stripeCustomerId, {
          email: finalEmail,
        }).catch(err => {
          console.error("[onboarding/setup] Failed to update Stripe customer email:", err);
        });
      }
    }

    return NextResponse.json({ ok: true, userId: user.id, email: finalEmail });
  } catch (error) {
    console.error("Onboarding setup error:", error);
    return NextResponse.json({ error: "Failed to setup account" }, { status: 500 });
  }
}
