/**
 * Script: Render Omni Man + Sala Zen
 * Dispara o render faltante e para o pod ao finalizar.
 */

import { PrismaClient } from "@prisma/client";
import { triggerCharacterRender } from "../src/lib/render-pipeline";

const prisma = new PrismaClient();

const TEMPLATE_ID = "room_template_v7"; // Sala Zen
const CHARACTER_ID = "char_omniman";    // Omni Man

async function main() {
  console.log("▶ Iniciando render: Omni Man + Sala Zen");

  const character = await prisma.characterTemplate.findUnique({ where: { id: CHARACTER_ID } });
  if (!character) throw new Error("Personagem não encontrado");

  const TARGET_FPS = 12;
  const SECS_PER_FRAME = 6;
  const remapFrames = TARGET_FPS < character.fps
    ? Math.ceil(character.frames * TARGET_FPS / character.fps)
    : character.frames;
  const estimatedDurationSec = remapFrames * SECS_PER_FRAME;

  // Reset para pending (era failed)
  const renderCache = await prisma.roomCharacterRender.upsert({
    where: { templateId_characterId: { templateId: TEMPLATE_ID, characterId: CHARACTER_ID } },
    create: {
      templateId: TEMPLATE_ID,
      characterId: CHARACTER_ID,
      status: "pending",
      totalFrames: remapFrames,
      estimatedDurationSec,
      currentFrame: 0,
    },
    update: {
      status: "pending",
      errorMessage: null,
      totalFrames: remapFrames,
      estimatedDurationSec,
      currentFrame: 0,
    },
  });

  console.log(`▶ renderCacheId: ${renderCache.id}`);
  console.log(`▶ Frames estimados: ${remapFrames} (~${Math.round(estimatedDurationSec / 60)} min)`);
  console.log("▶ Disparando triggerCharacterRender...\n");

  const result = await triggerCharacterRender(TEMPLATE_ID, CHARACTER_ID, renderCache.id);

  // Verifica resultado final
  const final = await prisma.roomCharacterRender.findUnique({
    where: { id: renderCache.id },
  });

  if (final?.status === "completed") {
    console.log(`\n✅ Render concluído! URL: ${final.outputUrl}`);
  } else {
    console.error(`\n❌ Render falhou: ${final?.errorMessage}`);
    process.exit(1);
  }

  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
