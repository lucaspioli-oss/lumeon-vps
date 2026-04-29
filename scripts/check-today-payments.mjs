import Stripe from "stripe";
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";

const __dirname = dirname(fileURLToPath(import.meta.url));
readFileSync(join(__dirname, "../.env"), "utf8").split("\n").forEach(line => {
  const [k, ...v] = line.split("=");
  if (k && !k.startsWith("#") && v.length) process.env[k.trim()] = v.join("=").trim().replace(/^["']|["']$/g, "");
});

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

const today = Math.floor(new Date("2026-04-02T00:00:00Z").getTime() / 1000);
const tomorrow = Math.floor(new Date("2026-04-03T00:00:00Z").getTime() / 1000);

console.log("=== Faturas pagas hoje (02/04) ===");
const invoices = await stripe.invoices.list({ created: { gte: today, lt: tomorrow }, limit: 50 });
for (const inv of invoices.data) {
  console.log(`${inv.id} | ${inv.customer_email || "?"} | R$${inv.amount_paid / 100} | status: ${inv.status} | ${new Date(inv.created * 1000).toISOString()}`);
}

console.log("\n=== Charges com sucesso hoje ===");
const charges = await stripe.charges.list({ created: { gte: today, lt: tomorrow }, limit: 50 });
for (const ch of charges.data) {
  if (ch.status !== "succeeded") continue;
  console.log(`${ch.id} | ${ch.billing_details?.email || "?"} | R$${ch.amount / 100} | ${new Date(ch.created * 1000).toISOString()}`);
}
