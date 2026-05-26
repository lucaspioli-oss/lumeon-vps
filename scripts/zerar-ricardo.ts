import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const userId = "cmo0ncopm0o21hni4xpyqru5z"; // Ricardo Silva

const APPLY = process.argv.includes("--apply");

async function main() {
  console.log(`Modo: ${APPLY ? "APPLY" : "DRY-RUN"}`);

  const before = await prisma.transaction.findMany({
    where: { userId },
    select: { id: true, amount: true, type: true, note: true },
  });
  console.log("ANTES:", before);

  if (!APPLY) {
    console.log(">> Para executar: npx tsx scripts/zerar-ricardo.ts --apply");
    return;
  }

  const deleted = await prisma.transaction.deleteMany({ where: { userId } });
  console.log(`Transactions deletadas: ${deleted.count}`);

  const after = await prisma.transaction.count({ where: { userId } });
  console.log(`DEPOIS: ${after} transactions`);
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
