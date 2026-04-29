// Cancela subscriptions no Stripe mas mantém acesso no app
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

async function cancelAndKeepAccess(email) {
  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, name: true, stripeCustomerId: true, stripeSubId: true, planStatus: true, planExpiresAt: true },
  });

  if (!user) { console.log(`❌ Usuário não encontrado: ${email}`); return; }

  console.log(`\n👤 ${user.name} (${email})`);
  console.log(`   DB: planStatus=${user.planStatus}, stripeSubId=${user.stripeSubId}, expires=${user.planExpiresAt?.toISOString()}`);

  // Cancela sub pelo ID direto se existir
  if (user.stripeSubId) {
    try {
      await stripe.subscriptions.cancel(user.stripeSubId);
      console.log(`   ✅ Stripe sub ${user.stripeSubId} cancelada`);
    } catch (e) {
      console.log(`   ⚠️  Erro ao cancelar sub ${user.stripeSubId}: ${e.message}`);
    }
  }

  // Busca subs extras pelo customer
  if (user.stripeCustomerId) {
    const subs = await stripe.subscriptions.list({ customer: user.stripeCustomerId, limit: 10 });
    for (const sub of subs.data) {
      if (sub.id === user.stripeSubId) continue;
      try {
        await stripe.subscriptions.cancel(sub.id);
        console.log(`   ✅ Stripe sub extra ${sub.id} cancelada`);
      } catch (e) {
        console.log(`   ⚠️  Erro: ${e.message}`);
      }
    }
  }

  // Mantém acesso: seta planStatus=active, planExpiresAt=1 ano, limpa stripeSubId
  await prisma.user.update({
    where: { id: user.id },
    data: {
      planStatus: "active",
      plan: "monthly",
      planExpiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      stripeSubId: null,
      canceledRenewal: false,
    },
  });
  console.log(`   ✅ DB atualizado: acesso garantido por 1 ano, stripeSubId limpo`);
}

await cancelAndKeepAccess("tales.pioli@gmail.com");
await cancelAndKeepAccess("marcoajpioli@gmail.com");

await prisma.$disconnect();
