// Cria (ou recria) um usuário de teste para validar onboarding + tutorial.
// Uso: node scripts/create-test-user-onboarding.mjs
// Saída: email, senha e URL para login.

import { PrismaClient } from '@prisma/client';
import { hash } from 'bcryptjs';

const prisma = new PrismaClient();

const TEST_EMAIL = 'teste-onboarding@lumeonapp.com';
const TEST_PASSWORD = 'Teste@2026';
const TEST_USERNAME = 'teste_onboarding';
const TEST_NAME = 'Teste Onboarding';

async function main() {
  // Apaga usuário anterior se existir (limpa Settings em cascade)
  const existing = await prisma.user.findUnique({ where: { email: TEST_EMAIL } });
  if (existing) {
    await prisma.settings.deleteMany({ where: { userId: existing.id } });
    await prisma.user.delete({ where: { id: existing.id } });
    console.log('[reset] usuário anterior removido');
  }

  // Garante username livre
  const usernameTaken = await prisma.user.findUnique({ where: { username: TEST_USERNAME } });
  if (usernameTaken) {
    await prisma.settings.deleteMany({ where: { userId: usernameTaken.id } });
    await prisma.user.delete({ where: { id: usernameTaken.id } });
  }

  const hashedPassword = await hash(TEST_PASSWORD, 12);

  // Trial de 30 dias para liberar paywall
  const trialEnd = new Date();
  trialEnd.setDate(trialEnd.getDate() + 30);

  const user = await prisma.user.create({
    data: {
      name: TEST_NAME,
      email: TEST_EMAIL,
      username: TEST_USERNAME,
      password: hashedPassword,
      onboardingCompleted: false,
      plan: 'monthly',
      planStatus: 'trialing',
      trialEnd,
      planExpiresAt: trialEnd,
    },
  });

  // NÃO cria Settings — assim onboardingCompleted/tutorialCompleted ficam no default
  // e o fluxo de /bem-vindo + tutorial é executado normalmente.

  console.log('\n========================================');
  console.log('✅ Usuário de teste criado');
  console.log('========================================');
  console.log(`Nome:     ${TEST_NAME}`);
  console.log(`Email:    ${TEST_EMAIL}`);
  console.log(`Username: ${TEST_USERNAME}`);
  console.log(`Senha:    ${TEST_PASSWORD}`);
  console.log(`User ID:  ${user.id}`);
  console.log(`Trial:    até ${trialEnd.toISOString().slice(0, 10)}`);
  console.log('\n🔗 URLs');
  console.log('Login:       https://lumeonapp.com/login');
  console.log('Onboarding:  https://lumeonapp.com/bem-vindo  (após login)');
  console.log('========================================\n');
}

main()
  .catch((err) => {
    console.error('[erro]', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
