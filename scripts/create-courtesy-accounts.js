#!/usr/bin/env node
/**
 * Cria (ou renova) contas de acesso de cortesia.
 *
 *   node scripts/create-courtesy-accounts.js email1 email2 ...
 *   node scripts/create-courtesy-accounts.js --days 30 --expired email@x.com   # canário de teste
 *
 * Estado gravado (ver src/lib/plan/courtesy.ts):
 *   plan="courtesy", planStatus="active", planExpiresAt=+N dias, isTestUser=true.
 * Passada a data, getEffectivePlan devolve "expired" → paywall entra sozinho
 * (middleware no web, /api/me/access no app). Se a pessoa assinar, o webhook
 * da Stripe sobrescreve o plano e zera isTestUser.
 *
 * Idempotente: e-mail já existente é ATUALIZADO (mantém dados) e ganha senha nova
 * só se não tiver senha ou se --reset-password for passado.
 */

const { PrismaClient } = require("@prisma/client");
const { hash } = require("bcryptjs");
const { randomInt } = require("crypto");

const COURTESY_PLAN = "courtesy";

// Senha legível ao telefone: sem caracteres ambíguos (0/O, 1/l/I), com maiúscula
// e número — atende as regras de senha do app (>=8, 1 maiúscula, 1 número).
const WORDS = ["Foco", "Rotina", "Habito", "Meta", "Ritmo", "Energia", "Clareza", "Avanco"];
const CHARS = "abcdefghjkmnpqrstuvwxyz";

function generatePassword() {
  const word = WORDS[randomInt(WORDS.length)];
  let tail = "";
  for (let i = 0; i < 4; i++) tail += CHARS[randomInt(CHARS.length)];
  return `${word}${tail}${randomInt(10, 100)}`;
}

function nameFromEmail(email) {
  const local = email.split("@")[0];
  return local
    .split(/[.\-_+]/)
    .filter(Boolean)
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase())
    .join(" ");
}

async function main() {
  const argv = process.argv.slice(2);
  let days = 30;
  let expired = false;
  let resetPassword = false;
  const emails = [];

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--days") { days = Number(argv[++i]); continue; }
    if (arg === "--expired") { expired = true; continue; }
    if (arg === "--reset-password") { resetPassword = true; continue; }
    emails.push(arg.toLowerCase().trim());
  }

  if (!emails.length) {
    console.error("Uso: node scripts/create-courtesy-accounts.js [--days 30] [--expired] [--reset-password] email...");
    process.exit(1);
  }
  if (!Number.isFinite(days) || days <= 0) {
    console.error(`--days inválido: ${days}`);
    process.exit(1);
  }

  const prisma = new PrismaClient();
  const results = [];

  try {
    for (const email of emails) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        console.error(`E-mail inválido, pulando: ${email}`);
        continue;
      }

      // --expired retrocede a data (canário para testar o bloqueio/paywall).
      const planExpiresAt = new Date(Date.now() + (expired ? -1 : 1) * days * 24 * 60 * 60 * 1000);

      const existing = await prisma.user.findUnique({
        where: { email },
        select: { id: true, password: true, stripeSubId: true, iapPlanStatus: true, planStatus: true },
      });

      // Nunca sobrescrever quem tem assinatura real — cortesia rebaixaria um pagante.
      if (existing && (existing.stripeSubId || existing.iapPlanStatus)) {
        console.error(`PULADO ${email}: já tem assinatura real (stripeSubId/iap). Nada alterado.`);
        continue;
      }

      const plainPassword = !existing || !existing.password || resetPassword ? generatePassword() : null;
      const passwordHash = plainPassword ? await hash(plainPassword, 12) : undefined;

      const courtesyData = {
        plan: COURTESY_PLAN,
        planStatus: "active",
        planExpiresAt,
        trialEnd: null,
        isTestUser: true,
        // Cortesia não passa pelo fluxo de aprovação da família.
        familyApprovalStatus: null,
        canceledRenewal: false,
        ...(passwordHash ? { password: passwordHash } : {}),
      };

      if (existing) {
        await prisma.user.update({ where: { email }, data: courtesyData });
      } else {
        await prisma.user.create({
          data: {
            email,
            name: nameFromEmail(email),
            locale: "pt-BR",
            onboardingCompleted: false,
            ...courtesyData,
          },
        });
      }

      results.push({
        email,
        password: plainPassword || "(senha existente mantida)",
        expiresAt: planExpiresAt.toISOString(),
        action: existing ? "atualizado" : "criado",
      });
    }
  } finally {
    await prisma.$disconnect();
  }

  console.log(JSON.stringify(results, null, 2));
}

main().catch((err) => {
  console.error("Falhou:", err);
  process.exit(1);
});
