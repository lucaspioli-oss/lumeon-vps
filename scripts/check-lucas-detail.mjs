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

const sub = await stripe.subscriptions.retrieve("sub_1TC2IED7bDdcH1ZJhdCvB3X0", { expand: ["schedule"] });

console.log("Status:", sub.status);
console.log("cancel_at_period_end:", sub.cancel_at_period_end);
console.log("cancel_at:", sub.cancel_at ? new Date(sub.cancel_at * 1000).toISOString() : null);
console.log("canceled_at:", sub.canceled_at ? new Date(sub.canceled_at * 1000).toISOString() : null);
console.log("trial_end:", sub.trial_end ? new Date(sub.trial_end * 1000).toISOString() : null);
console.log("current_period_end:", new Date(sub.current_period_end * 1000).toISOString());
console.log("schedule:", sub.schedule);
console.log("cancellation_details:", JSON.stringify(sub.cancellation_details));

// Check upcoming invoice
try {
  const upcoming = await stripe.invoices.retrieveUpcoming({ subscription: sub.id });
  console.log("\nPróxima fatura:", upcoming.amount_due / 100, "BRL", "em", new Date(upcoming.period_end * 1000).toISOString());
} catch (e) {
  console.log("\nPróxima fatura: NENHUMA -", e.message);
}
