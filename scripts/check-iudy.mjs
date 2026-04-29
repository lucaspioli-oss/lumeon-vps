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

// Buscar todas as sessions e payment intents do customer
const customerId = "cus_UELSsURDzXpKX1";

console.log("=== Checkout Sessions ===");
const sessions = await stripe.checkout.sessions.list({ customer: customerId, limit: 20 });
for (const s of sessions.data) {
  console.log(`${s.id} | status: ${s.status} | plan: ${s.metadata?.plan} | created: ${new Date(s.created * 1000).toISOString()}`);
}

console.log("\n=== Subscriptions ===");
const subs = await stripe.subscriptions.list({ customer: customerId, limit: 10 });
for (const s of subs.data) {
  console.log(`${s.id} | status: ${s.status} | cancel_at_period_end: ${s.cancel_at_period_end} | trial_end: ${s.trial_end ? new Date(s.trial_end * 1000).toISOString() : null}`);
}

console.log("\n=== Payment Intents ===");
const pis = await stripe.paymentIntents.list({ customer: customerId, limit: 20 });
for (const pi of pis.data) {
  const err = pi.last_payment_error;
  console.log(`${pi.id} | status: ${pi.status} | amount: R$${pi.amount / 100} | error: ${err?.message || err?.code || "none"} | created: ${new Date(pi.created * 1000).toISOString()}`);
}

// Buscar tambem por email em sessions abertas/expiradas (caso tenha criado outro customer)
console.log("\n=== Sessions por email (outros customers) ===");
const allCustomers = await stripe.customers.list({ email: "iudyuniverso2020@gmail.com", limit: 10 });
for (const c of allCustomers.data) {
  if (c.id === customerId) continue;
  console.log(`Customer extra: ${c.id}`);
  const extraSessions = await stripe.checkout.sessions.list({ customer: c.id, limit: 10 });
  for (const s of extraSessions.data) {
    console.log(`  ${s.id} | status: ${s.status} | plan: ${s.metadata?.plan}`);
  }
}
