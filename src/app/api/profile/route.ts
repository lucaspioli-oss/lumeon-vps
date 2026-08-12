import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { compare, hash } from "bcryptjs";
import { checkBadges } from "@/lib/badges";
import { usernameSchema, isUsernameReserved } from "@/lib/validations/social";
import { getEffectivePlan } from "@/lib/plan/effective-plan";

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      name: true, email: true, image: true, username: true, profilePublic: true,
      canceledRenewal: true,
      plan: true, planStatus: true, planExpiresAt: true,
      iapPlan: true, iapPlanStatus: true, iapPlanExpiresAt: true, iapGracePeriodExpiresAt: true, iapEnvironment: true,
    },
  });

  if (!user) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  const effective = getEffectivePlan(user);

  return NextResponse.json({
    name: user.name,
    email: user.email,
    image: user.image,
    username: user.username,
    profilePublic: user.profilePublic,
    canceledRenewal: user.canceledRenewal,
    plan: effective.plan,
    planStatus: effective.status,
    planExpiresAt: effective.expiresAt,
    subscriptionSource: effective.source,
  });
}

export async function PATCH(request: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const { name, image, email, currentPassword, newPassword, username, profilePublic } = body;

  // Validação do nome
  if (name !== undefined) {
    if (typeof name !== "string" || name.trim().length < 2) {
      return NextResponse.json({ error: "Nome deve ter pelo menos 2 caracteres" }, { status: 400 });
    }
  }

  // Validação da imagem (base64 data URL, max ~500KB)
  if (image !== undefined && image !== null) {
    if (typeof image !== "string" || !image.startsWith("data:image/")) {
      return NextResponse.json({ error: "Formato de imagem inválido" }, { status: 400 });
    }
    if (image.length > 500_000) {
      return NextResponse.json({ error: "Imagem muito grande (máx 500KB)" }, { status: 400 });
    }
  }

  // Alterar email — requer senha atual
  if (email !== undefined) {
    if (typeof email !== "string" || !email.includes("@")) {
      return NextResponse.json({ error: "Email inválido" }, { status: 400 });
    }
    if (!currentPassword) {
      return NextResponse.json({ error: "Senha atual é obrigatória para alterar o email" }, { status: 400 });
    }
    const user = await prisma.user.findUnique({ where: { id: session.user.id }, select: { password: true } });
    if (!user || !(await compare(currentPassword, user.password))) {
      return NextResponse.json({ error: "Senha atual incorreta" }, { status: 403 });
    }
    // Verificar unicidade
    const existing = await prisma.user.findUnique({ where: { email: email.toLowerCase().trim() }, select: { id: true } });
    if (existing && existing.id !== session.user.id) {
      return NextResponse.json({ error: "Este email já está em uso" }, { status: 409 });
    }
  }

  // Alterar senha — requer senha atual
  if (newPassword !== undefined) {
    if (!currentPassword) {
      return NextResponse.json({ error: "Senha atual é obrigatória para alterar a senha" }, { status: 400 });
    }
    if (typeof newPassword !== "string" || newPassword.length < 8) {
      return NextResponse.json({ error: "Nova senha deve ter pelo menos 8 caracteres" }, { status: 400 });
    }
    if (!/[A-Z]/.test(newPassword)) {
      return NextResponse.json({ error: "Nova senha deve ter pelo menos uma letra maiúscula" }, { status: 400 });
    }
    if (!/[0-9]/.test(newPassword)) {
      return NextResponse.json({ error: "Nova senha deve ter pelo menos um número" }, { status: 400 });
    }
    const user = await prisma.user.findUnique({ where: { id: session.user.id }, select: { password: true } });
    if (!user || !(await compare(currentPassword, user.password))) {
      return NextResponse.json({ error: "Senha atual incorreta" }, { status: 403 });
    }
  }

  // Alterar username
  if (username !== undefined) {
    const normalized = String(username).toLowerCase().trim();
    const parsed = usernameSchema.safeParse(normalized);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.errors[0]?.message || "Username inválido" }, { status: 400 });
    }
    if (isUsernameReserved(normalized)) {
      return NextResponse.json({ error: "Este username é reservado" }, { status: 400 });
    }
    const existingUsername = await prisma.user.findUnique({ where: { username: normalized }, select: { id: true } });
    if (existingUsername && existingUsername.id !== session.user.id) {
      return NextResponse.json({ error: "Este username já está em uso" }, { status: 409 });
    }
  }

  const updated = await prisma.user.update({
    where: { id: session.user.id },
    data: {
      ...(name !== undefined && { name: name.trim() }),
      ...(image !== undefined && { image }),
      ...(email !== undefined && { email: email.toLowerCase().trim() }),
      ...(newPassword !== undefined && { password: await hash(newPassword, 12) }),
      ...(username !== undefined && { username: String(username).toLowerCase().trim() }),
      ...(profilePublic !== undefined && { profilePublic: !!profilePublic }),
    },
    select: { name: true, email: true, image: true, username: true, profilePublic: true },
  });

  // Check profile badge (non-blocking)
  checkBadges(session.user.id, "profile").catch(() => {});

  return NextResponse.json(updated);
}
