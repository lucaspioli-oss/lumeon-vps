/**
 * Normaliza os acessos gratuitos vitalícios encontrados na auditoria de 07/08/2026.
 *
 * Contexto: `planStatus="active"` com `planExpiresAt=null` valia como acesso
 * eterno. A regra mudou (getEffectivePlan agora exige data), então todo acesso
 * concedido manualmente precisa carregar uma data explícita — senão essas contas
 * perdem o acesso no deploy.
 *
 * NINGUÉM PERDE ACESSO aqui: as contas legítimas recebem data explícita
 * (LIFETIME = 2099-12-31, auditável) e viram isTestUser para sair das métricas
 * de pagante. Só a sobra de teste E2E é revogada.
 *
 * Uso:
 *   node normalize-lifetime-access.mjs           # dry-run (não escreve nada)
 *   node normalize-lifetime-access.mjs --apply   # aplica
 */

import { PrismaClient } from "@prisma/client";
import { readFileSync } from "fs";

readFileSync("/home/ubuntu/lumeon/.env", "utf8").split("\n").forEach((line) => {
  const [k, ...v] = line.split("=");
  if (k && !k.startsWith("#") && v.length) {
    process.env[k.trim()] = v.join("=").trim().replace(/^["']|["']$/g, "");
  }
});

const prisma = new PrismaClient();
const APPLY = process.argv.includes("--apply");
const LIFETIME = new Date("2099-12-31T00:00:00.000Z");

/**
 * `plan` fica como está quando já descreve algo real (o André tem um prazo de
 * cortesia anual acordado); vira "courtesy" quando o valor atual era só ruído
 * herdado de um script ("monthly" para quem nunca teve assinatura).
 */
const PLANO = [
  // Cortesias confirmadas pelo Lucas em 07/08/2026.
  { email: "andrea.b.franco1@gmail.com", plan: "courtesy", expiresAt: LIFETIME, isTestUser: true,
    nota: "cortesia confirmada — era monthly/vitalício sem lastro" },
  { email: "andreribpsi@gmail.com", plan: "courtesy", expiresAt: null, isTestUser: true,
    nota: "cortesia confirmada — mantém o prazo atual (2027-05-29)" },

  // Convite pessoal, mesmo tratamento (sinalizado ao Lucas para revisão).
  { email: "vitoriaqd@gmail.com", plan: "courtesy", expiresAt: LIFETIME, isTestUser: true,
    nota: "convite — revisar se deve ter prazo" },

  // Contas internas: precisam continuar entrando.
  { email: "review@lumeonapp.com", plan: "courtesy", expiresAt: LIFETIME, isTestUser: true,
    nota: "App Store Review — NÃO pode perder acesso" },
  { email: "teste-tutorial@lumeon.local", plan: "courtesy", expiresAt: LIFETIME, isTestUser: true,
    nota: "auto-login de teste (/api/test-login)" },
  { email: "lucasfbpioli@gmail.com", plan: "courtesy", expiresAt: LIFETIME, isTestUser: true,
    nota: "perfil de teste always-wizard" },

  // Já têm prazo; faltava só sair das métricas de pagante.
  { email: "tales.pioli@gmail.com", plan: null, expiresAt: null, isTestUser: true,
    nota: "acesso interno até 2027-03-19" },
  { email: "marcoajpioli@gmail.com", plan: null, expiresAt: null, isTestUser: true,
    nota: "acesso interno até 2027-03-19" },
];

/** Sobra de teste automatizado: revoga o acesso, preserva a linha. */
const REVOGAR = ["import-e2e-1777943325571@test.lumeon.local"];

function fmt(d) {
  return d ? new Date(d).toISOString().slice(0, 10) : "—";
}

async function main() {
  console.log(APPLY ? "\n=== APLICANDO ===\n" : "\n=== DRY-RUN (nada será escrito) ===\n");

  for (const alvo of PLANO) {
    const user = await prisma.user.findUnique({
      where: { email: alvo.email },
      select: { id: true, plan: true, planStatus: true, planExpiresAt: true, isTestUser: true },
    });
    if (!user) {
      console.log(`⚠️  ${alvo.email} — NÃO ENCONTRADO`);
      continue;
    }

    const data = {};
    if (alvo.plan && user.plan !== alvo.plan) data.plan = alvo.plan;
    if (alvo.expiresAt && user.planExpiresAt?.getTime() !== alvo.expiresAt.getTime()) {
      data.planExpiresAt = alvo.expiresAt;
    }
    if (user.planStatus !== "active") data.planStatus = "active";
    if (alvo.isTestUser && !user.isTestUser) data.isTestUser = true;

    if (!Object.keys(data).length) {
      console.log(`✓  ${alvo.email} — já normalizado`);
      continue;
    }

    console.log(`→  ${alvo.email}  (${alvo.nota})`);
    console.log(`     antes: plan=${user.plan} status=${user.planStatus} expira=${fmt(user.planExpiresAt)} teste=${user.isTestUser}`);
    console.log(`     mudar: ${JSON.stringify(data, null, 0)}`);

    if (APPLY) {
      await prisma.user.update({ where: { id: user.id }, data });
      console.log("     ✅ aplicado");
    }
  }

  for (const email of REVOGAR) {
    const user = await prisma.user.findUnique({
      where: { email },
      select: { id: true, plan: true, planStatus: true, planExpiresAt: true },
    });
    if (!user) {
      console.log(`⚠️  ${email} — NÃO ENCONTRADO`);
      continue;
    }
    console.log(`→  ${email}  (sobra de teste E2E — revogar acesso)`);
    console.log(`     antes: plan=${user.plan} status=${user.planStatus} expira=${fmt(user.planExpiresAt)}`);
    if (APPLY) {
      await prisma.user.update({
        where: { id: user.id },
        data: { planStatus: null, planExpiresAt: null, isTestUser: true },
      });
      console.log("     ✅ acesso revogado");
    }
  }

  console.log(APPLY ? "\nConcluído.\n" : "\nDry-run concluído. Rode com --apply para valer.\n");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
