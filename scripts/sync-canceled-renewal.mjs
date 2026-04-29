import Stripe from "stripe";
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import { PrismaClient } from "@prisma/client";

const __dirname = dirname(fileURLToPath(import.meta.url));
readFileSync(join(__dirname, "../.env"), "utf8").split("\n").forEach(line => {
  const [k, ...v] = line.split("=");
  if (k && !k.startsWith("#") && v.length) process.env[k.trim()] = v.join("=").trim().replace(/^["']|["']$/g, "");
});

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
const prisma = new PrismaClient();

const users = await prisma.user.findMany({
  where: { planStatus: "trialing", stripeSubId: { not: null } },
  select: { id: true, name: true, email: true, stripeSubId: true, canceledRenewal: true },
});

for (const u of users) {
  const sub = await stripe.subscriptions.retrieve(u.stripeSubId);
  const shouldBe = sub.cancel_at_period_end === true || sub.cancel_at != null;
  console.log(`${u.name} | cancel_at_period_end: ${sub.cancel_at_period_end} | cancel_at: ${sub.cancel_at ? new Date(sub.cancel_at * 1000).toISOString() : "null"} | shouldBe: ${shouldBe} | DB: ${u.canceledRenewal}`);
  if (shouldBe !== u.canceledRenewal) {
    await prisma.user.update({ where: { id: u.id }, data: { canceledRenewal: shouldBe } });
    console.log(`  → corrigido`);
  }
}

await prisma.$disconnect();
