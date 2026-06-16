/**
 * SOMENTE LEITURA: inspeciona o estado de onboarding/tutorial dos usuários
 * mais recentes, pra diagnosticar por que o tutorial não dispara.
 */
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const users = await prisma.user.findMany({
    orderBy: { createdAt: "desc" },
    take: 12,
    select: {
      email: true,
      createdAt: true,
      onboardingCompleted: true,
      selectedFeatures: true,
      plan: true,
      planStatus: true,
      settings: { select: { tutorialCompleted: true, onboardingCompleted: true } },
    },
  });

  for (const u of users) {
    const shouldStart = u.onboardingCompleted && !(u.settings?.tutorialCompleted ?? false);
    console.log(
      [
        u.createdAt.toISOString().slice(0, 16),
        u.email.padEnd(34),
        "onbU=" + String(u.onboardingCompleted).padEnd(5),
        "tut=" + String(u.settings?.tutorialCompleted ?? "—").padEnd(5),
        "feat=" + (u.selectedFeatures ? String(u.selectedFeatures).slice(0, 40) : "null").padEnd(42),
        shouldStart ? "→ TUTORIAL DEVERIA DISPARAR" : "→ não dispara",
      ].join("  "),
    );
  }
}

main()
  .catch((e) => { console.error(e); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
