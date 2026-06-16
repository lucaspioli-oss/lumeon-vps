/**
 * Gera um convite (InviteToken) descartável para testar o fluxo completo de
 * novo usuário: cadastro via /convite/[token] -> onboarding (/bem-vindo) -> tutorial.
 *
 * O usuário criado pelo convite nasce com planStatus="active" (pula o paywall)
 * e onboardingCompleted=false, então passa por TODO o onboarding e tutorial.
 *
 * Uso:
 *   npx tsx scripts/create-test-invite.ts ["Label opcional"] [diasParaExpirar]
 *
 * Limpeza depois: ver scripts/delete-test-user.ts (apaga user + token).
 */

import { PrismaClient } from "@prisma/client";
import { randomBytes } from "crypto";

const prisma = new PrismaClient();

async function main() {
  const label = process.argv[2] || "TESTE TUTORIAL (temporário)";
  const expiresInDays = Number(process.argv[3] || 7);

  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000);

  const invite = await prisma.inviteToken.create({
    data: { token, label, expiresAt },
  });

  const base = (process.env.NEXTAUTH_URL || "https://lumeonapp.com").replace(/\/$/, "");

  console.log("\n========================================");
  console.log("CONVITE DE TESTE CRIADO");
  console.log("========================================");
  console.log("URL:        " + base + "/convite/" + invite.token);
  console.log("Label:      " + label);
  console.log("Expira em:  " + expiresAt.toISOString() + "  (" + expiresInDays + " dias)");
  console.log("Token id:   " + invite.id);
  console.log("========================================\n");
}

main()
  .catch((e) => {
    console.error("Erro ao criar convite:", e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
