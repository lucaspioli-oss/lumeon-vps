import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { hash } from "bcryptjs";
import { sendWelcomeEmail } from "@/lib/email";
import { COURTESY_PLAN, COURTESY_DAYS_DEFAULT } from "@/lib/plan/courtesy";

export async function POST(request: Request) {
  try {
    const { token, name, email, password } = await request.json();

    if (!token || typeof token !== "string") {
      return NextResponse.json({ error: "Token inválido" }, { status: 400 });
    }
    if (!name || typeof name !== "string" || name.trim().length < 2) {
      return NextResponse.json({ error: "Nome deve ter pelo menos 2 caracteres" }, { status: 400 });
    }
    if (!email || typeof email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: "Email inválido" }, { status: 400 });
    }
    if (!password || typeof password !== "string" || password.length < 8) {
      return NextResponse.json({ error: "Senha deve ter pelo menos 8 caracteres" }, { status: 400 });
    }
    if (!/[A-Z]/.test(password)) {
      return NextResponse.json({ error: "Senha deve ter pelo menos uma letra maiúscula" }, { status: 400 });
    }
    if (!/[0-9]/.test(password)) {
      return NextResponse.json({ error: "Senha deve ter pelo menos um número" }, { status: 400 });
    }

    const normalizedEmail = email.toLowerCase().trim();

    const invite = await prisma.inviteToken.findUnique({ where: { token } });

    if (!invite) return NextResponse.json({ error: "Convite inválido" }, { status: 404 });
    if (invite.used) return NextResponse.json({ error: "Este convite já foi utilizado" }, { status: 409 });
    if (invite.expiresAt < new Date()) return NextResponse.json({ error: "Este convite expirou" }, { status: 410 });

    const existingUser = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true },
    });
    if (existingUser) {
      return NextResponse.json({ error: "Este email já está cadastrado" }, { status: 409 });
    }

    const hashedPassword = await hash(password, 12);

    // Convite = cortesia com prazo. Antes nascia com `planStatus="active"` e
    // sem `planExpiresAt`, o que valia acesso vitalício (e ainda contava como
    // pagante nas métricas, por não ser isTestUser).
    const courtesyExpiresAt = new Date();
    courtesyExpiresAt.setDate(courtesyExpiresAt.getDate() + COURTESY_DAYS_DEFAULT);

    await prisma.$transaction([
      prisma.user.create({
        data: {
          name: name.trim(),
          email: normalizedEmail,
          password: hashedPassword,
          planStatus: "active",
          plan: COURTESY_PLAN,
          planExpiresAt: courtesyExpiresAt,
          isTestUser: true,
          onboardingCompleted: false,
        },
      }),
      prisma.inviteToken.update({
        where: { id: invite.id },
        data: { used: true, usedByEmail: normalizedEmail, usedAt: new Date() },
      }),
    ]);

    sendWelcomeEmail(normalizedEmail).catch((err) => {
      console.error(`[invite/register] sendWelcomeEmail failed for ${normalizedEmail}:`, err);
    });

    return NextResponse.json({ message: "Conta criada com sucesso!" });
  } catch (error) {
    console.error("[invite/register] Error:", error);
    return NextResponse.json({ error: "Erro interno" }, { status: 500 });
  }
}
