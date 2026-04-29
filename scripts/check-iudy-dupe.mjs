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

// Customer 1 (extra)
const c1 = "cus_UDcHANmzncL583";
console.log("=== Customer 1 (extra) ===");
const subs1 = await stripe.subscriptions.list({ customer: c1, limit: 10, status: "all" });
for (const s of subs1.data) {
  console.log(`Sub: ${s.id} | status: ${s.status} | cancel_at_period_end: ${s.cancel_at_period_end} | trial_end: ${s.trial_end ? new Date(s.trial_end * 1000).toISOString() : null} | created: ${new Date(s.created * 1000).toISOString()}`);
}

// Customer 2 (ativo no DB)
const c2 = "cus_UELSsURDzXpKX1";
console.log("\n=== Customer 2 (ativo no DB) ===");
const subs2 = await stripe.subscriptions.list({ customer: c2, limit: 10, status: "all" });
for (const s of subs2.data) {
  console.log(`Sub: ${s.id} | status: ${s.status} | cancel_at_period_end: ${s.cancel_at_period_end} | trial_end: ${s.trial_end ? new Date(s.trial_end * 1000).toISOString() : null} | created: ${new Date(s.created * 1000).toISOString()}`);
}
