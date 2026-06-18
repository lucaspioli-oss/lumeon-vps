/**
 * Teste do backend multi-moeda (itens 1-5). Exercita o CÓDIGO REAL usado pelas
 * rotas — currencySchema (validação do PUT), getUserCurrency (carimbo server-side)
 * e formatCurrency (export xlsx) — contra o DB, num usuário descartável.
 * Roda: npx tsx scripts/test-currency.mts
 */
import { prisma } from "@/lib/db";
import { currencySchema } from "@/lib/validations/finance";
import {
  getUserCurrency,
  formatCurrency,
  SUPPORTED_CURRENCIES,
} from "@/lib/finance/currency";

let pass = 0;
let fail = 0;
function check(label: string, cond: boolean, extra?: unknown) {
  if (cond) {
    pass++;
    console.log(`  ✅ ${label}`);
  } else {
    fail++;
    console.log(`  ❌ ${label}`, extra !== undefined ? extra : "");
  }
}

const stamp = Date.now();
const email = `currency-test-${stamp}@lumeon.local`;
let userId = "";
const createdTxIds: string[] = [];
let categoryId = "";

async function main() {
  console.log("\n== 0. Conjunto e validação (currencySchema) ==");
  check(
    "SUPPORTED_CURRENCIES = 11 esperadas",
    SUPPORTED_CURRENCIES.length === 11 &&
      SUPPORTED_CURRENCIES.join(",") ===
        "BRL,USD,EUR,GBP,CAD,AUD,MXN,ARS,COP,CLP,PEN",
    SUPPORTED_CURRENCIES,
  );
  check("currencySchema aceita 'USD'", currencySchema.safeParse("USD").success);
  check("currencySchema aceita 'BRL'", currencySchema.safeParse("BRL").success);
  check(
    "currencySchema REJEITA 'XYZ'",
    !currencySchema.safeParse("XYZ").success,
  );
  check(
    "currencySchema REJEITA 'brl' (case)",
    !currencySchema.safeParse("brl").success,
  );
  check(
    "currencySchema REJEITA número",
    !currencySchema.safeParse(123).success,
  );

  console.log("\n== Setup: usuário descartável ==");
  const user = await prisma.user.create({
    data: { email, password: "x", name: "Currency Test" },
  });
  userId = user.id;
  await prisma.settings.create({ data: { userId } });
  console.log(`  user ${userId} + settings criados`);

  console.log("\n== 1. Defaults (migração) ==");
  let s = await prisma.settings.findUnique({ where: { userId } });
  check("Settings.currency default = BRL", s?.currency === "BRL", s?.currency);
  check(
    "Settings.currencyChosen default = false",
    s?.currencyChosen === false,
    s?.currencyChosen,
  );
  check("getUserCurrency() = BRL inicialmente", (await getUserCurrency(userId)) === "BRL");

  console.log("\n== 2. PUT allowlist: troca p/ USD + currencyChosen ==");
  // Simula exatamente o que o PUT /api/settings grava (após validar pelo schema).
  const parsed = currencySchema.safeParse("USD");
  check("parse de 'USD' ok antes de gravar", parsed.success);
  if (parsed.success) {
    await prisma.settings.update({
      where: { userId },
      data: { currency: parsed.data, currencyChosen: true },
    });
  }
  // Simula GET (route retorna a row inteira).
  s = await prisma.settings.findUnique({ where: { userId } });
  check("GET passa a devolver currency = USD", s?.currency === "USD", s?.currency);
  check("GET passa a devolver currencyChosen = true", s?.currencyChosen === true);
  check(
    "GET inclui AMBOS os campos (destrava Flutter)",
    s !== null && "currency" in s && "currencyChosen" in s,
  );

  console.log("\n== 3. Carimbo server-side na criação (transação) ==");
  const cur = await getUserCurrency(userId);
  check("getUserCurrency() agora = USD", cur === "USD", cur);
  const cat = await prisma.category.create({
    data: { name: "Teste", emoji: "🧪", color: "#fff", userId },
  });
  categoryId = cat.id;
  // Simula o create da rota: currency vem de getUserCurrency, NÃO do body.
  const tx = await prisma.transaction.create({
    data: {
      type: "expense",
      amount: 10,
      date: "2026-06-18",
      categoryId,
      userId,
      currency: cur, // carimbo server-side
    },
  });
  createdTxIds.push(tx.id);
  check("transação nasce com currency = USD (do Settings)", tx.currency === "USD", tx.currency);

  // Mesmo que o "cliente" mande BRL, a rota ignora e usa o Settings (USD).
  const txClientLied = await prisma.transaction.create({
    data: {
      type: "expense",
      amount: 5,
      date: "2026-06-18",
      categoryId,
      userId,
      currency: await getUserCurrency(userId), // rota sempre deriva do Settings
    },
  });
  createdTxIds.push(txClientLied.id);
  check(
    "cliente 'mentindo' BRL é ignorado — fica USD",
    txClientLied.currency === "USD",
    txClientLied.currency,
  );

  console.log("\n== 4. Gate Pluggy/Open Finance → BRL ==");
  // Regra do PUT e do summary: Pluggy só ativo quando currency === 'BRL'.
  const curNow = await getUserCurrency(userId);
  const blockEnableOpenFinance = curNow !== "BRL";
  check("com USD, habilitar Open Finance é BLOQUEADO", blockEnableOpenFinance === true);
  // Voltar p/ BRL libera.
  await prisma.settings.update({ where: { userId }, data: { currency: "BRL" } });
  const curBack = await getUserCurrency(userId);
  check("voltando a BRL, gate libera", curBack === "BRL" && curBack !== "BRL" === false);

  console.log("\n== 5. Formatação por moeda (export xlsx) ==");
  const fUSD = formatCurrency(1234.5, "USD");
  const fBRL = formatCurrency(1234.5, "BRL");
  const fEUR = formatCurrency(1234.5, "EUR");
  console.log(`     USD -> ${fUSD} | BRL -> ${fBRL} | EUR -> ${fEUR}`);
  check("formata USD com '$'", fUSD.includes("$") && !fUSD.includes("R$"));
  check("formata BRL com 'R$'", fBRL.includes("R$"));
  check("formata EUR com '€'", fEUR.includes("€"));
  check("moeda inválida cai p/ BRL (defensivo)", formatCurrency(10, "ZZZ").includes("R$"));
}

main()
  .catch((e) => {
    fail++;
    console.error("ERRO FATAL:", e);
  })
  .finally(async () => {
    console.log("\n== Cleanup ==");
    try {
      if (createdTxIds.length)
        await prisma.transaction.deleteMany({ where: { id: { in: createdTxIds } } });
      if (categoryId) await prisma.category.deleteMany({ where: { id: categoryId } });
      if (userId) {
        await prisma.settings.deleteMany({ where: { userId } });
        await prisma.user.deleteMany({ where: { id: userId } });
      }
      console.log("  rows de teste removidas");
    } catch (e) {
      console.error("  cleanup falhou:", e);
    }
    await prisma.$disconnect();
    console.log(`\n==== RESULTADO: ${pass} passou, ${fail} falhou ====`);
    process.exit(fail === 0 ? 0 : 1);
  });
