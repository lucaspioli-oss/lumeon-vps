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

const sub = await stripe.subscriptions.retrieve("sub_1TFJaaD7bDdcH1ZJ08tApedu");
console.log("Sub ID:", sub.id);
console.log("Status:", sub.status);
console.log("Created:", new Date(sub.created * 1000).toISOString());
console.log("Trial end:", sub.trial_end ? new Date(sub.trial_end * 1000).toISOString() : null);
console.log("Current period start:", new Date(sub.current_period_start * 1000).toISOString());
