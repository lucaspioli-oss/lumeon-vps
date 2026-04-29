import { PrismaClient } from "@prisma/client";
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";

const __dirname = dirname(fileURLToPath(import.meta.url));
readFileSync(join(__dirname, "../.env"), "utf8").split("\n").forEach(line => {
  const [k, ...v] = line.split("=");
  if (k && !k.startsWith("#") && v.length) process.env[k.trim()] = v.join("=").trim().replace(/^["']|["']$/g, "");
});

const prisma = new PrismaClient();
const now = new Date();

const users = await prisma.user.findMany({
  where: { OR: [{ planStatus: "trialing" }, { planStatus: "active", trialEnd: { gt: now } }] },
  select: { name: true, email: true, createdAt: true, trialEnd: true, plan: true },
  orderBy: { createdAt: "asc" },
});

// Agrupar por dia de criação
const groups = new Map();
for (const u of users) {
  const day = u.createdAt.toISOString().slice(0, 10);
  if (!groups.has(day)) groups.set(day, []);
  groups.get(day).push(u);
}

for (const [day, list] of groups) {
  console.log(`\n📅 ${day} (${list.length} trial${list.length > 1 ? "s" : ""})`);
  for (const u of list) {
    const daysLeft = u.trialEnd ? Math.ceil((u.trialEnd.getTime() - now.getTime()) / 86400000) : "?";
    const expira = u.trialEnd ? u.trialEnd.toISOString().slice(0, 10) : "?";
    console.log(`   ${(u.name || "?").padEnd(25)} | ${u.email.padEnd(37)} | plano: ${u.plan || "?"} | expira: ${expira} (${daysLeft}d)`);
  }
}

console.log(`\n── Total: ${users.length} trials ativos`);
await prisma.$disconnect();
