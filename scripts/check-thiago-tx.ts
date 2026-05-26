import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();
async function main() {
  const txs = await prisma.transaction.findMany({
    where: { userId: "cmoeuxxbb1b2mf3lfpk23hpsr" },
    orderBy: { createdAt: "desc" },
    take: 10,
    select: { date: true, amount: true, note: true, type: true, source: true, createdAt: true },
  });
  console.table(txs.map(t => ({...t, createdAt: t.createdAt.toISOString().slice(0,16)})));
}
main().catch(console.error).finally(()=>prisma.$disconnect());
