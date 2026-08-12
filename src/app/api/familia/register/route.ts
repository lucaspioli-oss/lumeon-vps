import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { hash } from "bcryptjs";
import { notifyAdminNewFamilyRequest } from "@/lib/family-invite";

// POST /api/familia/register
// Cria um usuário de TESTE da família em estado "pending" (sem acesso ainda).
// O acesso só é liberado quando o admin aprova via /familia-admin/{adminToken}.
export async function POST(request: Request) {
  try {
    const { token, name, email, password } = await request.json();

    if (!token || typeof token !== "string") {
      return NextResponse.json({ error: "Link inválido" }, { status: 400 });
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

    const invite = await prisma.familyInvite.findUnique({ where: { token } });
    if (!invite) return NextResponse.json({ error: "Link inválido" }, { status: 404 });
    if (!invite.active) return NextResponse.json({ error: "Este link foi desativado" }, { status: 410 });

    const existingUser = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true },
    });
    if (existingUser) {
      return NextResponse.json({ error: "Este email já está cadastrado" }, { status: 409 });
    }

    const hashedPassword = await hash(password, 12);

    // Entra como teste, pendente e SEM acesso (planStatus null → gate barra).
    // O onboarding/tutorial só acontece após a aprovação.
    await prisma.user.create({
      data: {
        name: name.trim(),
        email: normalizedEmail,
        password: hashedPassword,
        isTestUser: true,
        familyApprovalStatus: "pending",
        plan: "invited",
        planStatus: null,
        onboardingCompleted: false,
      },
    });

    // Aviso ao admin (best-effort, não bloqueia o cadastro).
    notifyAdminNewFamilyRequest({
      name: name.trim(),
      email: normalizedEmail,
      adminToken: invite.adminToken,
    }).catch(() => {});

    return NextResponse.json({ message: "Pedido enviado!" });
  } catch (error) {
    console.error("[familia/register] Error:", error);
    return NextResponse.json({ error: "Erro interno" }, { status: 500 });
  }
}
