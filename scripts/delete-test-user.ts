/**
 * Remove uma conta de teste criada via convite (e o token usado por ela).
 * Todas as relações do User têm onDelete: Cascade, então a remoção é limpa.
 *
 * Uso:
 *   npx tsx scripts/delete-test-user.ts email-de-teste@exemplo.com
 *
 * Segurança: recusa apagar qualquer email presente em ADMIN_EMAILS.
 */

import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const email = (process.argv[2] || "").toLowerCase().trim();
  if (!email) {
    console.error("Uso: npx tsx scripts/delete-test-user.ts <email>");
    process.exitCode = 1;
    return;
  }

  const admins = (process.env.ADMIN_EMAILS || "")
    .split(",")
    .map((e) => e.toLowerCase().trim())
    .filter(Boolean);
  if (admins.includes(email)) {
    console.error(`RECUSADO: ${email} é admin (ADMIN_EMAILS). Não vou apagar.`);
    process.exitCode = 1;
    return;
  }

  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, email: true, name: true, createdAt: true, planStatus: true, plan: true },
  });

  if (!user) {
    console.log(`Nenhum usuário encontrado com email ${email}. Nada a fazer.`);
    return;
  }

  console.log("Apagando usuário:", user);

  await prisma.user.delete({ where: { id: user.id } });
  const tokens = await prisma.inviteToken.deleteMany({ where: { usedByEmail: email } });

  console.log(`OK. Usuário removido (cascade). Tokens de convite limpos: ${tokens.count}.`);
}

main()
  .catch((e) => {
    console.error("Erro ao apagar usuário de teste:", e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
