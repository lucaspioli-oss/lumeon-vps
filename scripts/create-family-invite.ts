/**
 * Gera um convite de TESTE da FAMÍLIA: um link de cadastro (multi-uso) e um
 * link secreto de aprovação.
 *
 *  - Cadastro (envie no grupo da família):  /familia/{token}
 *      Cada pessoa cria sua conta e entra como teste "pendente" (sem acesso).
 *  - Aprovação (só para você):               /familia-admin/{adminToken}
 *      Você libera/recusa cada pedido. Ao liberar, o acesso vale `trialDays`.
 *
 * Os usuários criados NÃO contam como pagantes ativos nem entram no CAC.
 *
 * Uso:
 *   npx tsx scripts/create-family-invite.ts ["Label opcional"] [diasDeTeste]
 *   (default: label "Família", 60 dias)
 *
 * Reaproveitar o mesmo link depois: rode de novo só se quiser rotacionar os
 * tokens (cada execução cria um novo convite; os antigos continuam válidos
 * enquanto active=true).
 */

import { PrismaClient } from "@prisma/client";
import { randomBytes } from "crypto";

const prisma = new PrismaClient();

async function main() {
  const label = process.argv[2] || "Família";
  const trialDays = Number(process.argv[3] || 60);

  const token = randomBytes(24).toString("hex"); // link de cadastro
  const adminToken = randomBytes(32).toString("hex"); // link de aprovação (secreto)

  const invite = await prisma.familyInvite.create({
    data: { token, adminToken, label, trialDays, active: true },
  });

  const base = (process.env.NEXTAUTH_URL || "https://lumeonapp.com").replace(/\/$/, "");

  console.log("\n========================================");
  console.log("CONVITE DE TESTE — FAMÍLIA");
  console.log("========================================");
  console.log("Label:          " + label);
  console.log("Dias de teste:  " + trialDays);
  console.log("");
  console.log("👉 ENVIE NO GRUPO (cadastro):");
  console.log("   " + base + "/familia/" + token);
  console.log("");
  console.log("🔒 SÓ PARA VOCÊ (aprovar acessos):");
  console.log("   " + base + "/familia-admin/" + adminToken);
  console.log("");
  console.log("Invite id:      " + invite.id);
  console.log("========================================\n");
}

main()
  .catch((e) => {
    console.error("Erro ao criar convite de família:", e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
