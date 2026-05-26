import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();
const userId = "cmoeuxxbb1b2mf3lfpk23hpsr";

async function main() {
  // 1. Logs de uso de IA — voice_transcribe = áudio Whisper
  const usage = await prisma.aiUsageLog.findMany({
    where: { userId, type: "voice_transcribe" },
    orderBy: { createdAt: "desc" },
    take: 20,
    select: { type: true, costCents: true, metadata: true, createdAt: true },
  });
  console.log(`\n=== voice_transcribe (Whisper) usage do Thiago ===`);
  console.log(`Total registros: ${usage.length}`);
  if (usage.length) {
    console.log(`Primeiro: ${usage[usage.length-1].createdAt.toISOString()}`);
    console.log(`Último:   ${usage[0].createdAt.toISOString()}`);
    let totalSec = 0;
    for (const u of usage) {
      const meta = u.metadata as any;
      totalSec += meta?.audioSeconds || 0;
    }
    console.log(`Total segundos transcritos: ${totalSec}s`);
    console.log(`Custo total: $${(usage.reduce((s,u)=>s+u.costCents,0)/100).toFixed(4)}`);
    console.log(`\nÚltimas 5 transcrições:`);
    for (const u of usage.slice(0,5)) {
      const meta = u.metadata as any;
      console.log(`  ${u.createdAt.toISOString().slice(0,16)} — ${meta?.audioSeconds || '?'}s — source=${meta?.source || '?'}`);
    }
  }

  // 2. whatsapp_process logs — total de mensagens processadas via bot
  const wpProcess = await prisma.aiUsageLog.count({
    where: { userId, type: "whatsapp_process" },
  });
  console.log(`\n=== whatsapp_process (classificação GPT) ===`);
  console.log(`Total: ${wpProcess} chamadas`);

  // 3. Voz no browser (se houver)
  const voiceProcess = await prisma.aiUsageLog.count({
    where: { userId, type: "voice_process" },
  });
  console.log(`\n=== voice_process (voz no browser/Lu app) ===`);
  console.log(`Total: ${voiceProcess} chamadas`);
}

main().catch(console.error).finally(()=>prisma.$disconnect());
