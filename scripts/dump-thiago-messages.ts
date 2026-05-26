import { PrismaClient } from "@prisma/client";
import { writeFileSync } from "fs";

const prisma = new PrismaClient();
const userId = "cmoeuxxbb1b2mf3lfpk23hpsr";

async function main() {
  const messages = await prisma.luMessage.findMany({
    where: { userId, channel: "whatsapp" },
    orderBy: { createdAt: "asc" },
    select: { id: true, role: true, content: true, actions: true, createdAt: true },
  });
  console.log(`Total mensagens whatsapp: ${messages.length}`);
  
  const byRole = messages.reduce((acc: any, m) => { acc[m.role] = (acc[m.role] || 0) + 1; return acc; }, {});
  console.log("Por role:", byRole);

  writeFileSync("/tmp/thiago-messages.json", JSON.stringify(messages, null, 2));
  console.log("Salvo em /tmp/thiago-messages.json");

  // Print first 5 e last 5 to inspect format
  console.log("\n=== PRIMEIRAS 3 ===");
  for (const m of messages.slice(0, 3)) {
    console.log(`[${m.createdAt.toISOString()}] ${m.role}: ${m.content.slice(0, 150)}`);
    if (m.actions) console.log("  actions:", JSON.stringify(m.actions).slice(0, 200));
  }
}

main().catch(console.error).finally(() => prisma.$disconnect());
