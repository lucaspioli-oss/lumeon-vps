/**
 * Cria (ou reseta) o usuário de TESTE pré-criado usado pelo auto-login
 * (/api/test-login). Nasce com planStatus="active" (pula paywall) e
 * onboardingCompleted=false, então passa pelo onboarding + tutorial completos.
 *
 * Lê email/senha de TEST_LOGIN_EMAIL / TEST_LOGIN_PASSWORD (ou argv).
 * Idempotente: rodar de novo RESETA o usuário para o estado de "novo" (refaz
 * onboarding e tutorial do zero).
 *
 * Uso:
 *   npx tsx scripts/create-test-user.ts [email] [senha]
 */

import { PrismaClient } from "@prisma/client";
import { hash } from "bcryptjs";
import { LIFETIME_EXPIRES_AT } from "../src/lib/plan/effective-plan";
import { COURTESY_PLAN } from "../src/lib/plan/courtesy";

const prisma = new PrismaClient();

async function main() {
  const email = (process.env.TEST_LOGIN_EMAIL || process.argv[2] || "teste-tutorial@lumeon.local")
    .toLowerCase()
    .trim();
  const password = process.env.TEST_LOGIN_PASSWORD || process.argv[3] || "TesteTutorial123";

  const hashed = await hash(password, 12);

  // planExpiresAt é obrigatório para o gate liberar (ver getEffectivePlan).
  // LIFETIME_EXPIRES_AT deixa o acesso sem prazo, mas explícito e auditável.
  const user = await prisma.user.upsert({
    where: { email },
    update: {
      password: hashed,
      planStatus: "active",
      plan: COURTESY_PLAN,
      planExpiresAt: LIFETIME_EXPIRES_AT,
      isTestUser: true,
      onboardingCompleted: false,
      selectedFeatures: null,
    },
    create: {
      email,
      name: "Usuário Teste",
      password: hashed,
      planStatus: "active",
      plan: COURTESY_PLAN,
      planExpiresAt: LIFETIME_EXPIRES_AT,
      isTestUser: true,
      onboardingCompleted: false,
    },
  });

  // Reseta flags de Settings (caso o usuário já tenha onboardado antes).
  // updateMany não falha se não existir linha — o tutorial usa default false.
  await prisma.settings.updateMany({
    where: { userId: user.id },
    data: { onboardingCompleted: false, tutorialCompleted: false },
  });

  console.log("\n========================================");
  console.log("USUÁRIO DE TESTE PRONTO (estado: novo)");
  console.log("========================================");
  console.log("id:     " + user.id);
  console.log("email:  " + email);
  console.log("plano:  active (invited) — sem paywall");
  console.log("onboardingCompleted: false  | tutorial: vai disparar");
  console.log("========================================\n");
}

main()
  .catch((e) => {
    console.error("Erro ao criar/resetar usuário de teste:", e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
