/**
 * Seed ADITIVO das traduções (en/es) dos RoomTemplate oficiais.
 *
 * - NÃO cria nem recria templates: só preenche o campo `translations` por slug.
 * - pt continua canônico em name/description. UGC/templates sem entrada aqui
 *   ficam no fallback pt.
 * - Idempotente: roda múltiplas vezes sem efeito colateral.
 *
 * Executar:
 *   npx tsx prisma/seed-room-translations.ts
 */

import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

interface LocaleOverride {
  name: string;
  description: string;
}

type RoomTranslations = Record<string, { en: LocaleOverride; es: LocaleOverride }>;

// Chaveado por slug do RoomTemplate.
const TRANSLATIONS: RoomTranslations = {
  room_template_v1: {
    en: {
      name: "Teen Room",
      description:
        "A cozy room with a gamer setup, comfy bed and ambient lighting. The perfect place to start your Lumeon journey.",
    },
    es: {
      name: "Cuarto Adolescente",
      description:
        "Un cuarto acogedor con setup gamer, cama cómoda e iluminación ambiental. El lugar perfecto para comenzar tu viaje en Lumeon.",
    },
  },
  room_template_v2: {
    en: {
      name: "DJ Studio",
      description:
        "A professional studio with a DJ deck, vibrant neon lighting and modern decor. For those who take productivity and style seriously.",
    },
    es: {
      name: "Studio DJ",
      description:
        "Un estudio profesional con mesa de DJ, iluminación neón vibrante y decoración moderna. Para quienes se toman en serio la productividad y el estilo.",
    },
  },
  room_template_v4: {
    en: {
      name: "Retro Lounge",
      description: "A retro lounge with a pink couch, neon lights and nostalgic vibes.",
    },
    es: {
      name: "Lounge Retro",
      description: "Un lounge retro con sofá rosa, luces de neón y vibras nostálgicas.",
    },
  },
  room_template_v5: {
    en: {
      name: "The Simpsons Living Room",
      description:
        "The iconic Simpsons living room in isometric style. Orange couch, pink lamp and all the nostalgia of Springfield.",
    },
    es: {
      name: "Sala de los Simpson",
      description:
        "La icónica sala de los Simpson en estilo isométrico. Sofá naranja, lámpara rosa y toda la nostalgia de Springfield.",
    },
  },
  room_template_v6: {
    en: {
      name: "Gamer Room",
      description:
        "A complete gamer room with an ultrawide setup, gaming chair, a TV with Netflix and neon lighting.",
    },
    es: {
      name: "Cuarto Gamer",
      description:
        "Un cuarto gamer completo con setup ultrawide, silla gaming, TV con Netflix e iluminación neón.",
    },
  },
  room_template_v7: {
    en: {
      name: "Zen Room",
      description:
        "A meditation and relaxation space with a rug, colorful cushions, string lights and a bookshelf.",
    },
    es: {
      name: "Sala Zen",
      description:
        "Un espacio de meditación y relajación con alfombra, cojines de colores, luces y estantería de libros.",
    },
  },
};

async function main() {
  console.log("🌐 Seeding traduções dos RoomTemplate...");
  let updated = 0;
  let missing = 0;

  for (const [slug, translations] of Object.entries(TRANSLATIONS)) {
    const existing = await prisma.roomTemplate.findUnique({
      where: { slug },
      select: { id: true, name: true },
    });

    if (!existing) {
      missing++;
      console.log(`  ⚠️  slug "${slug}" não encontrado — pulando`);
      continue;
    }

    await prisma.roomTemplate.update({
      where: { slug },
      data: { translations: translations as unknown as object },
    });
    updated++;
    console.log(`  ↻  ${existing.name} (${slug}) — traduções aplicadas`);
  }

  console.log(`\n🎉 Done! ${updated} atualizados, ${missing} não encontrados.`);
}

main()
  .catch((e) => {
    console.error("❌ Seed falhou:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
