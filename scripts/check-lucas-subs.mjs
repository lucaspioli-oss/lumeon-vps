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

const customers = await stripe.customers.list({ email: "lucasdiosousa@gmail.com", limit: 10 });

console.log(`=== Customers para lucasdiosousa@gmail.com ===`);
for (const cust of customers.data) {
  console.log(`\nCustomer: ${cust.id}`);
  const subs = await stripe.subscriptions.list({ customer: cust.id, limit: 10 });
  for (const sub of subs.data) {
    console.log(`  Sub: ${sub.id} | status: ${sub.status} | cancel_at_period_end: ${sub.cancel_at_period_end} | trial_end: ${sub.trial_end ? new Date(sub.trial_end * 1000).toISOString() : "null"}`);
  }
  // Also check canceled subs
  const canceledSubs = await stripe.subscriptions.list({ customer: cust.id, status: "canceled", limit: 10 });
  for (const sub of canceledSubs.data) {
    console.log(`  Sub: ${sub.id} | status: ${sub.status} | cancel_at_period_end: ${sub.cancel_at_period_end} | canceled_at: ${sub.canceled_at ? new Date(sub.canceled_at * 1000).toISOString() : "null"}`);
  }
  if (subs.data.length === 0 && canceledSubs.data.length === 0) console.log("  (nenhuma sub)");
}
