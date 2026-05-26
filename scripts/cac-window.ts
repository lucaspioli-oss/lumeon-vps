import { prisma } from "../src/lib/db";
import { stripe } from "../src/lib/stripe";

const META_TAX_RATE = 0.13;
const START = "2026-04-01";
const END   = "2026-04-16";

async function main() {
  // ── AdSpend no intervalo ──
  const adRows = await prisma.adSpend.findMany({
    where: { date: { gte: new Date(START + "T00:00:00Z"), lte: new Date(END + "T00:00:00Z") } },
    orderBy: { date: "asc" },
  });
  const adSpendRaw = adRows.reduce((s, r) => s + r.amountBrl, 0);
  const adSpendWithTax = adSpendRaw * (1 + META_TAX_RATE);

  console.log(`\n=== AdSpend ${START} → ${END} ===`);
  for (const r of adRows) {
    console.log(`  ${r.date.toISOString().slice(0, 10)}  ${r.platform.padEnd(10)}  R$ ${r.amountBrl.toFixed(2)}`);
  }
  console.log(`  Total bruto:   R$ ${adSpendRaw.toFixed(2)}`);
  console.log(`  + 13% Meta:    R$ ${(adSpendRaw * META_TAX_RATE).toFixed(2)}`);
  console.log(`  Total c/ taxa: R$ ${adSpendWithTax.toFixed(2)}`);

  // ── Pagantes (primeira cobrança no Stripe dentro da janela) ──
  // Busca todos charges do Stripe e filtra por primeira cobrança por customer no intervalo.
  // Replicando exatamente a lógica de admin-revenue.ts (allChargesForChurn + firstCharge).
  const firstChargeByCustomer = new Map<string, number>();
  let starting_after: string | undefined;
  let total = 0;
  while (true) {
    const page: any = await stripe.charges.list({ limit: 100, ...(starting_after ? { starting_after } : {}) });
    for (const ch of page.data) {
      if (ch.status !== "succeeded" || ch.refunded) continue;
      if (!ch.customer) continue;
      const cust = typeof ch.customer === "string" ? ch.customer : ch.customer.id;
      const prev = firstChargeByCustomer.get(cust);
      if (prev == null || ch.created < prev) firstChargeByCustomer.set(cust, ch.created);
      total++;
    }
    if (!page.has_more) break;
    starting_after = page.data[page.data.length - 1].id;
  }

  // BRT timezone — replicar toBRT (UTC-3)
  const toBRT = (d: Date) => {
    const t = new Date(d.getTime() - 3 * 3600 * 1000);
    return t.toISOString().slice(0, 10);
  };

  const startKey = START;
  const endKey = END;
  let newPayers = 0;
  const payersDates: string[] = [];
  for (const [cust, ts] of firstChargeByCustomer.entries()) {
    const key = toBRT(new Date(ts * 1000));
    if (key >= startKey && key <= endKey) {
      newPayers++;
      payersDates.push(key);
    }
  }
  payersDates.sort();

  console.log(`\n=== Pagantes novos ${START} → ${END} (BRT) ===`);
  console.log(`  Total charges Stripe processados: ${total}`);
  console.log(`  Pagantes únicos (primeira cobrança no intervalo): ${newPayers}`);
  if (payersDates.length) {
    const byDay = payersDates.reduce<Record<string, number>>((acc, d) => { acc[d] = (acc[d] || 0) + 1; return acc; }, {});
    for (const [d, n] of Object.entries(byDay).sort()) console.log(`    ${d}: ${n}`);
  }

  // ── CAC ──
  console.log(`\n=== CAC do período ${START} → ${END} ===`);
  if (newPayers === 0) {
    console.log("  Sem pagantes no intervalo — CAC indefinido (divisão por zero).");
  } else {
    const cac = adSpendWithTax / newPayers;
    console.log(`  Ad spend (c/ taxa Meta): R$ ${adSpendWithTax.toFixed(2)}`);
    console.log(`  Pagantes novos:          ${newPayers}`);
    console.log(`  CAC do período:          R$ ${cac.toFixed(2)}`);
  }
  await prisma.$disconnect();
}
main().catch(e => { console.error(e); process.exit(1); });
