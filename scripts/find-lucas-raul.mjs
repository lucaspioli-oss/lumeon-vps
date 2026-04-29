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

// Buscar customers com "raul" ou "lucas raul"
const searches = ["raul", "lucas raul"];
for (const q of searches) {
  const customers = await stripe.customers.search({ query: `name~"${q}" OR email~"${q}"`, limit: 10 });
  if (customers.data.length > 0) {
    console.log(`\n=== Busca: "${q}" ===`);
    for (const c of customers.data) {
      console.log(`Customer: ${c.id} | ${c.name} | ${c.email} | created: ${new Date(c.created * 1000).toISOString()}`);
    }
  }
}

// Buscar checkout sessions recentes que falharam ou expiraram (últimas 24h)
console.log("\n=== Checkout sessions com falha/expiradas (últimas 48h) ===");
const since = Math.floor((Date.now() - 48 * 60 * 60 * 1000) / 1000);
const sessions = await stripe.checkout.sessions.list({
  limit: 50,
  created: { gte: since },
});

for (const s of sessions.data) {
  if (s.status === "complete") continue; // pula as que completaram
  const email = s.customer_details?.email || s.customer_email || "?";
  const name = s.customer_details?.name || "?";
  console.log(`Session: ${s.id} | status: ${s.status} | ${name} | ${email} | plan: ${s.metadata?.plan || "?"} | created: ${new Date(s.created * 1000).toISOString()}`);
}

// Buscar payment_intents com falha recentes
console.log("\n=== Payment Intents com falha (últimas 48h) ===");
const pis = await stripe.paymentIntents.list({
  limit: 50,
  created: { gte: since },
});

for (const pi of pis.data) {
  if (pi.status === "succeeded") continue;
  const lastError = pi.last_payment_error;
  console.log(`PI: ${pi.id} | status: ${pi.status} | amount: ${pi.amount / 100} ${pi.currency} | error: ${lastError?.message || lastError?.code || "none"} | created: ${new Date(pi.created * 1000).toISOString()}`);
}
