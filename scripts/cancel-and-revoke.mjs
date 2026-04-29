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

const email = "hudscs@gmail.com";
const user = await prisma.user.findUnique({ where: { email }, select: { id: true, name: true, stripeSubId: true } });

// Cancela no Stripe
if (user.stripeSubId) {
  await stripe.subscriptions.cancel(user.stripeSubId);
  console.log(`✅ Stripe sub ${user.stripeSubId} cancelada`);
}

// Bloqueia acesso e limpa dados Stripe
await prisma.user.update({
  where: { id: user.id },
  data: {
    planStatus: "canceled",
    planExpiresAt: new Date(),
    stripeSubId: null,
    trialEnd: null,
  },
});

console.log(`✅ Acesso bloqueado para ${user.name} (${email})`);
await prisma.$disconnect();
