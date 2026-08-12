/**
 * Aplica `requireActivePlan()` nos handlers de ESCRITA (POST/PUT/PATCH/DELETE)
 * das rotas de produto — auditoria de 07/08/2026.
 *
 * Motivo: só 12 de 340 rotas tinham gate de plano; as outras dependiam do
 * middleware, que não estava sequer sendo compilado. Um usuário com plano
 * cancelado continuava gravando dados normalmente.
 *
 * Troca o preâmbulo padrão
 *     const session = await auth();
 *     if (!session?.user?.id) return 401;
 * por
 *     const result = await requireActivePlan();
 *     if (result.blocked) return result.response;
 *     const session = result.session;
 *
 * Leitura (GET) fica intocada de propósito: quem perdeu o plano ainda enxerga
 * os próprios dados (e o histórico ao voltar), só não escreve mais.
 *
 * Uso:
 *   node scripts/apply-plan-gate.mjs           # dry-run
 *   node scripts/apply-plan-gate.mjs --apply
 */

import { readFileSync, writeFileSync } from "fs";
import { execSync } from "child_process";

const APPLY = process.argv.includes("--apply");
const BASE = "src/app/api";

/** Rotas do produto pago: escrever aqui exige plano ativo. */
const INCLUIR = [
  "badges/", "categories", "communities/", "dashboard/", "day/", "estudos/",
  "events", "finance/", "focus/", "friends", "gifts/", "google-calendar/",
  "habits", "meals/", "meals", "me/award", "messages", "messages/", "month/",
  "moodle/", "room/", "shop/", "streak-shields/", "tasks", "tasks/",
  "territory/", "timer/", "training/", "transactions", "transactions/",
  "voice/process", "voice/transcribe", "voice/tts",
  "strava/sync", "strava/disconnect",
  // Passada 2 (07/08): escaparam da lista original — Open Finance, recorrentes
  // e lembretes são produto pago e gravam dados.
  "pluggy/", "recurring-transactions", "recurring-transactions/", "reminders", "reminders/",
];

/**
 * Fora do gate de propósito:
 *  - webhooks externos (não têm sessão)
 *  - notificações: quem perdeu o plano ainda precisa receber/parar push de win-back
 *  - tutorial, user/*: onboarding e suporte
 *  - voice/demo: demonstração da landing
 */
const EXCLUIR = [
  "whatsapp/webhook", "strava/webhook", "notifications", "tutorial",
  "user/", "voice/demo", "pluggy/webhook",
];

const rotas = execSync(`find ${BASE} -name route.ts`, { encoding: "utf8" })
  .trim().split("\n")
  .filter((f) => {
    const rel = f.replace(`${BASE}/`, "").replace("/route.ts", "");
    if (EXCLUIR.some((e) => rel.startsWith(e))) return false;
    return INCLUIR.some((i) => rel === i || rel.startsWith(i));
  })
  .sort();

// Preâmbulo de auth: `const session = await auth()` + if que devolve 401.
const AUTH_RE =
  /(\n([ \t]*)const session = await auth\(\);\s*\n[ \t]*if \(!session\?\.user\?\.id\) \{[\s\S]{0,160}?\n[ \t]*\}\n)/;

const HANDLER_RE = /export async function (POST|PUT|PATCH|DELETE)\s*\(/g;

let tocados = 0, handlers = 0;
const naoCasaram = [];

for (const file of rotas) {
  let src = readFileSync(file, "utf8");
  const original = src;

  // Fatia o arquivo por handler para não mexer no GET.
  const marcos = [];
  let m;
  const scan = new RegExp(HANDLER_RE.source, "g");
  while ((m = scan.exec(src)) !== null) marcos.push({ idx: m.index, metodo: m[1] });
  if (!marcos.length) continue;

  const todosExports = [...src.matchAll(/export async function \w+\s*\(/g)].map((x) => x.index);

  let mudouArquivo = false;
  // De trás para frente: os índices anteriores continuam válidos após editar.
  for (let i = marcos.length - 1; i >= 0; i--) {
    const inicio = marcos[i].idx;
    const proximo = todosExports.find((idx) => idx > inicio);
    const fim = proximo ?? src.length;
    const bloco = src.slice(inicio, fim);

    if (bloco.includes("requireActivePlan")) continue;

    const casou = bloco.match(AUTH_RE);
    if (!casou) {
      naoCasaram.push(`${file} [${marcos[i].metodo}]`);
      continue;
    }

    const ind = casou[2];
    const novo = bloco.replace(
      AUTH_RE,
      `\n${ind}const result = await requireActivePlan();\n${ind}if (result.blocked) return result.response;\n${ind}const session = result.session;\n`
    );
    src = src.slice(0, inicio) + novo + src.slice(fim);
    mudouArquivo = true;
    handlers++;
  }

  if (!mudouArquivo) continue;

  if (!/import .*requireActivePlan.* from "@\/lib\/require-plan"/.test(src)) {
    const ultimoImport = [...src.matchAll(/^import .*?;$/gm)].pop();
    if (ultimoImport) {
      const pos = ultimoImport.index + ultimoImport[0].length;
      src = src.slice(0, pos) + `\nimport { requireActivePlan } from "@/lib/require-plan";` + src.slice(pos);
    }
  }

  if (src !== original) {
    tocados++;
    console.log(`${APPLY ? "✅" : "→ "} ${file}`);
    if (APPLY) writeFileSync(file, src);
  }
}

console.log(`\n${APPLY ? "Aplicado" : "Dry-run"}: ${handlers} handlers em ${tocados} arquivos.`);
if (naoCasaram.length) {
  console.log(`\n⚠️  ${naoCasaram.length} handlers com preâmbulo fora do padrão (tratar à mão):`);
  naoCasaram.forEach((x) => console.log(`   - ${x}`));
}
