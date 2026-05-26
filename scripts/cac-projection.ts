import { prisma } from "../src/lib/db";
import { stripe } from "../src/lib/stripe";

// Replica EXATAMENTE a lógica de computeGlobal() em src/lib/admin-revenue.ts
const META_TAX_RATE = 0.13;
const TARGET_CAC = 90;

const toBRT = (d: Date) => new Date(d.getTime() - 3 * 60 * 60 * 1000).toISOString().slice(0, 10);

async function paginate<T extends { id: string }>(fetcher: (p: any) => Promise<{ data: T[]; has_more: boolean }>): Promise<T[]> {
  const out: T[] = [];
  let starting_after: string | undefined;
  for (let i = 0; i < 30; i++) {
    const batch = await fetcher({ limit: 100, ...(starting_after ? { starting_after } : {}) });
    out.push(...batch.data);
    if (!batch.has_more || batch.data.length === 0) break;
    starting_after = batch.data[batch.data.length - 1].id;
  }
  return out;
}

async function main() {
  const adminEmails = (process.env.ADMIN_EMAILS || "").split(",").map(e => e.trim().toLowerCase()).filter(Boolean);
  const EXCL_ADMIN = adminEmails.length > 0 ? { NOT: { email: { in: adminEmails } } } : {};
  const PAID_EVER_FILTER_BASE = {
    stripeCustomerId: { not: null as any },
    ...EXCL_ADMIN,
    OR: [
      { planStatus: "active" },
      { planStatus: { in: ["canceled", "refunded", "disputed"] }, trialEnd: null },
    ],
  };

  console.log(`ADMIN_EMAILS excluídos: ${adminEmails.join(", ") || "(nenhum)"}`);

  // Mesma chamada do dashboard
  const [allTimeAdSpendAgg, allAdSpendAgg, allPaidUsersForHistory] = await Promise.all([
    prisma.adSpend.aggregate({ _sum: { amountBrl: true } }),
    prisma.adSpend.groupBy({ by: ["date"], _sum: { amountBrl: true } }),
    prisma.user.findMany({ where: PAID_EVER_FILTER_BASE, select: { stripeCustomerId: true, email: true, planStatus: true, trialEnd: true } }),
  ]);

  // Charges all-time (mesma lógica do dash)
  const allCharges = (await paginate(p => stripe.charges.list(p)))
    .filter((c: any) => c.status === "succeeded")
    .map((c: any) => ({ customer: c.customer as string | null, created: c.created, refunded: c.amount_refunded > 0 }));

  const firstChargeByCustomer = new Map<string, number>();
  for (const ch of allCharges) {
    if (!ch.customer) continue;
    const prev = firstChargeByCustomer.get(ch.customer);
    if (prev == null || ch.created < prev) firstChargeByCustomer.set(ch.customer, ch.created);
  }

  // cumAds (idêntico ao dash)
  const allTimeAdSpendBrl = allTimeAdSpendAgg._sum.amountBrl || 0;
  const cumAds = allTimeAdSpendBrl * (1 + META_TAX_RATE);
  const adsByDay = allAdSpendAgg.map(r => ({ date: r.date.toISOString().slice(0, 10), brl: r._sum.amountBrl || 0 })).sort((a, b) => a.date.localeCompare(b.date));

  // cumSubs (idêntico ao dash) — só usuários que passam o filtro E têm charge
  let cumSubs = 0;
  const matched: { email: string; status: string; firstChargeDate: string }[] = [];
  const noChargeButFiltered: { email: string; status: string }[] = [];
  for (const u of allPaidUsersForHistory) {
    if (!u.stripeCustomerId) continue;
    const ts = firstChargeByCustomer.get(u.stripeCustomerId);
    if (ts == null) {
      noChargeButFiltered.push({ email: u.email, status: u.planStatus || "?" });
      continue;
    }
    cumSubs++;
    matched.push({ email: u.email, status: u.planStatus || "?", firstChargeDate: toBRT(new Date(ts * 1000)) });
  }
  const cacAtual = cumSubs > 0 ? cumAds / cumSubs : null;

  // Comparação: pagantes que existem nos charges Stripe MAS são descartados pelo filtro
  const filteredCustomerIds = new Set(allPaidUsersForHistory.map(u => u.stripeCustomerId).filter(Boolean) as string[]);
  const stripeOnlyCustomers = [...firstChargeByCustomer.keys()].filter(id => !filteredCustomerIds.has(id));

  console.log("\n=== Estado atual all-time (REPLICA EXATA do dashboard) ===");
  console.log(`  AdSpend dias registrados: ${adsByDay.length} (último: ${adsByDay.at(-1)?.date})`);
  console.log(`  Ads bruto:            R$ ${allTimeAdSpendBrl.toFixed(2)}`);
  console.log(`  Ads c/ taxa Meta 13%: R$ ${cumAds.toFixed(2)}`);
  console.log(`  Pagantes contados:    ${cumSubs}`);
  console.log(`  CAC acumulado:        R$ ${cacAtual?.toFixed(2)}`);

  console.log("\n=== Diagnóstico das divergências ===");
  console.log(`  Charges no Stripe (customers únicos): ${firstChargeByCustomer.size}`);
  console.log(`  Customers ignorados pelo filtro PAID_EVER_FILTER_BASE: ${stripeOnlyCustomers.length}`);
  if (stripeOnlyCustomers.length > 0) {
    // Buscar esses no DB pra entender por que foram excluídos
    const ignoredUsers = await prisma.user.findMany({
      where: { stripeCustomerId: { in: stripeOnlyCustomers } },
      select: { email: true, planStatus: true, trialEnd: true, stripeCustomerId: true },
    });
    for (const u of ignoredUsers) {
      const reason = adminEmails.includes(u.email.toLowerCase())
        ? "ADMIN"
        : u.planStatus === "trialing" ? "trialing"
        : u.planStatus === "past_due" ? "past_due"
        : u.trialEnd != null && u.planStatus !== "active" ? `${u.planStatus} c/ trialEnd preenchido`
        : `status=${u.planStatus}`;
      console.log(`    - ${u.email.padEnd(35)} status=${(u.planStatus || "?").padEnd(10)} trialEnd=${u.trialEnd ? "set" : "null"} → ${reason}`);
    }
    const orphan = stripeOnlyCustomers.length - ignoredUsers.length;
    if (orphan > 0) console.log(`    + ${orphan} customer(s) sem User correspondente no DB`);
  }

  // Premissas (atualizadas com pagantes contados pelo dash, não pelo Stripe direto)
  const DAILY_AD_SPEND = 1164.00 / 16;
  const DAILY_NEW_PAYERS = 22 / 16;

  console.log("\n=== Premissas (ritmo de 01-16/abr) ===");
  console.log(`  Ads/dia (c/ taxa):    R$ ${DAILY_AD_SPEND.toFixed(2)}`);
  console.log(`  Pagantes/dia:         ${DAILY_NEW_PAYERS.toFixed(3)}`);

  const numer = cumAds - TARGET_CAC * cumSubs;
  const denom = TARGET_CAC * DAILY_NEW_PAYERS - DAILY_AD_SPEND;
  console.log(`\n=== Projeção até CAC = R$ ${TARGET_CAC} ===`);
  if (denom <= 0) console.log("  Inatingível (CAC marginal >= alvo).");
  else if (numer <= 0) console.log("  Já abaixo do alvo.");
  else {
    const days = numer / denom;
    console.log(`  Déficit: R$ ${numer.toFixed(2)} | Queima/dia: R$ ${denom.toFixed(2)} | Dias: ${days.toFixed(1)} (${Math.ceil(days)} corridos)`);
    console.log(`  Data estimada: ${toBRT(new Date(Date.now() + days * 86400 * 1000))}`);
  }

  await prisma.$disconnect();
}
main().catch(e => { console.error(e); process.exit(1); });
