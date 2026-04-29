import Stripe from "stripe";
import * as fs from "fs";

// Carrega .env manualmente (sem depender de dotenv)
const envText = fs.readFileSync("/home/ubuntu/lumeon/.env", "utf8");
const env: Record<string, string> = {};
for (const line of envText.split("\n")) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
  if (m) env[m[1]] = m[2].replace(/^['"]|['"]$/g, "");
}

const stripe = new Stripe(env.STRIPE_SECRET_KEY!, { apiVersion: "2024-12-18.acacia" as any });

async function main() {
  // Lista TODOS os charges sucedidos (all-time) com paginação
  const all: Stripe.Charge[] = [];
  let startingAfter: string | undefined;
  let hasMore = true;
  while (hasMore) {
    const batch: Stripe.ApiList<Stripe.Charge> = await stripe.charges.list({
      limit: 100,
      ...(startingAfter ? { starting_after: startingAfter } : {}),
    });
    all.push(...batch.data);
    hasMore = batch.has_more;
    if (batch.data.length > 0) startingAfter = batch.data[batch.data.length - 1].id;
  }

  const succeeded = all.filter(c => c.status === "succeeded");
  const totalBrl = succeeded.reduce((a, c) => a + c.amount / 100, 0);
  const totalRefundedEmbutido = succeeded.reduce((a, c) => a + (c.amount_refunded || 0) / 100, 0);
  const nonRefunded = succeeded.filter(c => c.amount_refunded === 0);

  console.log("===== STRIPE — charges (all-time, paginado) =====");
  console.log("Total charges:", all.length);
  console.log("Succeeded:", succeeded.length);
  console.log("Não reembolsados:", nonRefunded.length);
  console.log("BRUTO (soma todos succeeded):  R$", totalBrl.toFixed(2));
  console.log("Refund embutido nos charges:   R$", totalRefundedEmbutido.toFixed(2));
  console.log("BRUTO - refunds embutidos:     R$", (totalBrl - totalRefundedEmbutido).toFixed(2));

  // O que a rota ATUAL calcula (SEM paginação, limit=100)
  const route = await stripe.charges.list({ limit: 100 });
  const routeSucceeded = route.data.filter(c => c.status === "succeeded");
  const routeBruto = routeSucceeded.reduce((a, c) => a + c.amount / 100, 0);

  console.log("\n===== ROTA ATUAL (limit=100, sem paginação) =====");
  console.log("Charges retornados:", route.data.length, "| has_more:", route.has_more);
  console.log("Succeeded:", routeSucceeded.length);
  console.log("BRUTO calculado:               R$", routeBruto.toFixed(2));

  console.log("\n===== DIFERENÇA =====");
  console.log("Real - rota (all-time):        R$", (totalBrl - routeBruto).toFixed(2));
  console.log("Charges perdidos:              ", succeeded.length - routeSucceeded.length);

  // Distribuição por mês
  const byMonth: Record<string, { count: number; brl: number }> = {};
  for (const c of succeeded) {
    const key = new Date(c.created * 1000).toISOString().slice(0, 7);
    if (!byMonth[key]) byMonth[key] = { count: 0, brl: 0 };
    byMonth[key].count++;
    byMonth[key].brl += c.amount / 100;
  }
  console.log("\n===== Charges succeeded por mês =====");
  for (const [k, v] of Object.entries(byMonth).sort()) {
    console.log(`  ${k}: ${v.count} charges — R$ ${v.brl.toFixed(2)}`);
  }

  // Refunds all-time
  const allR: Stripe.Refund[] = [];
  let sa: string | undefined;
  let hm = true;
  while (hm) {
    const b = await stripe.refunds.list({ limit: 100, ...(sa ? { starting_after: sa } : {}) });
    allR.push(...b.data);
    hm = b.has_more;
    if (b.data.length > 0) sa = b.data[b.data.length - 1].id;
  }
  const succR = allR.filter(r => r.status === "succeeded");
  const totalRefundBrl = succR.reduce((a, r) => a + r.amount / 100, 0);
  console.log("\n===== STRIPE — refunds (all-time) =====");
  console.log("Total refunds:", allR.length, "| Succeeded:", succR.length);
  console.log("Total reembolsado:             R$", totalRefundBrl.toFixed(2));
}
main().catch(e => { console.error(e); process.exit(1); });
