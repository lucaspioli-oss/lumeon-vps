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
  select: { name: true, email: true, planStatus: true, trialEnd: true, canceledRenewal: true },
  orderBy: { trialEnd: "asc" },
});

console.log("Dias | Nome                      | Email                               | Cancelou?");
console.log("-----|---------------------------|-------------------------------------|----------");
for (const u of users) {
  const days = u.trialEnd ? Math.ceil((u.trialEnd.getTime() - now.getTime()) / 86400000) : "?";
  const name = (u.name || "?").padEnd(25);
  const email = u.email.padEnd(37);
  console.log(`  ${String(days).padStart(2)}  | ${name} | ${email} | ${u.canceledRenewal ? "SIM" : "não"}`);
}
console.log(`\nTotal: ${users.length} trials`);

await prisma.$disconnect();
