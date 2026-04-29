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

// Cancelar as 2 duplicatas do dia 19
const toCancel = [
  "sub_1TCklED7bDdcH1ZJoilhDUXr", // 19/03 17:53
  "sub_1TCkgUD7bDdcH1ZJNUYSsAmf", // 19/03 17:48
];

for (const subId of toCancel) {
  await stripe.subscriptions.cancel(subId);
  console.log(`✅ Cancelada: ${subId}`);
}

// Manter a do dia 17 e atualizar DB
const keepSubId = "sub_1TC0PHD7bDdcH1ZJBCVeJ906";
const keepCustomerId = "cus_UAL540rC5fZn3k";
const trialEnd = new Date("2026-03-24T16:23:45.000Z");

await prisma.user.update({
  where: { email: "emanoeljorge01@gmail.com" },
  data: {
    stripeSubId: keepSubId,
    stripeCustomerId: keepCustomerId,
    trialEnd,
    planExpiresAt: trialEnd,
  },
});

console.log(`✅ DB atualizado: sub=${keepSubId}, customer=${keepCustomerId}, trialEnd=${trialEnd.toISOString()}`);
await prisma.$disconnect();
