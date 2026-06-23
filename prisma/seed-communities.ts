/**
 * Seed das 8 Comunidades oficiais do Lumeon.
 *
 * Idempotente: roda múltiplas vezes sem duplicar.
 * Atualiza name/description/cores/rankConfig se já existir, mas preserva
 * id, createdAt, memberCount, postCount.
 *
 * Executar:
 *   npx tsx prisma/seed-communities.ts
 *
 * Spec: docs/COMUNIDADE-FEATURE.md
 */

import { PrismaClient, type CommunityModule } from "@prisma/client";
import type { RankConfigEntry } from "../src/lib/community";

const prisma = new PrismaClient();

interface LocaleOverride {
  name: string;
  description: string;
}

interface OfficialTribe {
  slug: string;
  name: string;
  description: string;
  iconEmoji: string;
  themeColor: string;
  glowColor: string;
  moduleType: CommunityModule;
  rankNames: [string, string, string, string, string];
  // i18n: override de name/description. pt é canônico nos campos acima.
  translations: { en: LocaleOverride; es: LocaleOverride };
}

const TRIBES: OfficialTribe[] = [
  {
    slug: "fisico",
    name: "Físico",
    description:
      "Tudo sobre treino, hipertrofia, performance e a jornada de transformar o corpo. Compartilhe progressos, dicas, séries e PRs.",
    iconEmoji: "🏋️",
    themeColor: "#FF2E9F",
    glowColor: "#FF2E9F",
    moduleType: "TREINO",
    rankNames: ["Iniciante", "Disciplinado", "Atleta", "Bestial", "Lendário"],
    translations: {
      en: {
        name: "Physical",
        description:
          "Everything about training, hypertrophy, performance and the journey of transforming your body. Share progress, tips, sets and PRs.",
      },
      es: {
        name: "Físico",
        description:
          "Todo sobre entrenamiento, hipertrofia, rendimiento y el camino de transformar el cuerpo. Comparte avances, consejos, series y PRs.",
      },
    },
  },
  {
    slug: "dinheiro",
    name: "Dinheiro",
    description:
      "Investimentos, FIRE, renda extra, hábitos financeiros e estratégias pra construir patrimônio. Aprenda com quem já trilhou esse caminho.",
    iconEmoji: "💰",
    themeColor: "#00E5FF",
    glowColor: "#00E5FF",
    moduleType: "FINANCEIRO",
    rankNames: ["Aprendiz", "Poupador", "Investidor", "FIRE", "Magnata"],
    translations: {
      en: {
        name: "Money",
        description:
          "Investments, FIRE, side income, financial habits and strategies to build wealth. Learn from people who've already walked this path.",
      },
      es: {
        name: "Dinero",
        description:
          "Inversiones, FIRE, ingresos extra, hábitos financieros y estrategias para construir patrimonio. Aprende de quienes ya recorrieron ese camino.",
      },
    },
  },
  {
    slug: "disciplina",
    name: "Disciplina",
    description:
      "Hábitos, foco, anti-procrastinação e a arte de fazer o que precisa ser feito. Pra quem quer parar de depender de motivação.",
    iconEmoji: "🧠",
    themeColor: "#8B5CF6",
    glowColor: "#8B5CF6",
    moduleType: "HABITOS",
    rankNames: ["Caótico", "Consistente", "Focado", "Imparável", "Monge"],
    translations: {
      en: {
        name: "Discipline",
        description:
          "Habits, focus, anti-procrastination and the art of doing what needs to be done. For those who want to stop relying on motivation.",
      },
      es: {
        name: "Disciplina",
        description:
          "Hábitos, enfoque, anti-procrastinación y el arte de hacer lo que hay que hacer. Para quienes quieren dejar de depender de la motivación.",
      },
    },
  },
  {
    slug: "saude",
    name: "Saúde & Nutrição",
    description:
      "Alimentação, dietas, biohacking, suplementação e tudo sobre cuidar do corpo de dentro pra fora. Receitas, planos, experiências.",
    iconEmoji: "🥗",
    themeColor: "#10B981",
    glowColor: "#10B981",
    moduleType: "REFEICAO",
    rankNames: ["Curioso", "Equilibrado", "Saudável", "Vitalista", "Longevo"],
    translations: {
      en: {
        name: "Health & Nutrition",
        description:
          "Food, diets, biohacking, supplementation and everything about caring for your body from the inside out. Recipes, plans, experiences.",
      },
      es: {
        name: "Salud y Nutrición",
        description:
          "Alimentación, dietas, biohacking, suplementación y todo sobre cuidar el cuerpo de adentro hacia afuera. Recetas, planes, experiencias.",
      },
    },
  },
  {
    slug: "produtividade",
    name: "Produtividade",
    description:
      "Deep work, sistemas, GTD, ferramentas e workflows pra produzir mais com menos esforço. Pro produtor moderno.",
    iconEmoji: "🎯",
    themeColor: "#F59E0B",
    glowColor: "#F59E0B",
    moduleType: "FERRAMENTAS",
    rankNames: ["Disperso", "Organizado", "Eficiente", "Mestre GTD", "Imbatível"],
    translations: {
      en: {
        name: "Productivity",
        description:
          "Deep work, systems, GTD, tools and workflows to produce more with less effort. For the modern maker.",
      },
      es: {
        name: "Productividad",
        description:
          "Deep work, sistemas, GTD, herramientas y flujos de trabajo para producir más con menos esfuerzo. Para el productor moderno.",
      },
    },
  },
  {
    slug: "aprendizado",
    name: "Aprendizado",
    description:
      "Estudos, idiomas, skills novas, livros, cursos. Compartilhe roteiros, dicas de memorização e celebre conquistas.",
    iconEmoji: "📚",
    themeColor: "#EC4899",
    glowColor: "#EC4899",
    moduleType: "HABITOS",
    rankNames: ["Aprendiz", "Estudante", "Praticante", "Especialista", "Sábio"],
    translations: {
      en: {
        name: "Learning",
        description:
          "Studies, languages, new skills, books, courses. Share roadmaps, memorization tips and celebrate wins.",
      },
      es: {
        name: "Aprendizaje",
        description:
          "Estudios, idiomas, nuevas habilidades, libros, cursos. Comparte rutas de estudio, consejos de memorización y celebra logros.",
      },
    },
  },
  {
    slug: "mente",
    name: "Mente & Bem-estar",
    description:
      "Meditação, sono, ansiedade, journaling, terapia. Espaço pra falar sobre saúde mental e práticas que trazem clareza.",
    iconEmoji: "🧘",
    themeColor: "#A78BFA",
    glowColor: "#A78BFA",
    moduleType: "HABITOS",
    rankNames: ["Inquieto", "Centrado", "Tranquilo", "Iluminado", "Zen"],
    translations: {
      en: {
        name: "Mind & Well-being",
        description:
          "Meditation, sleep, anxiety, journaling, therapy. A space to talk about mental health and practices that bring clarity.",
      },
      es: {
        name: "Mente y Bienestar",
        description:
          "Meditación, sueño, ansiedad, journaling, terapia. Un espacio para hablar de salud mental y prácticas que dan claridad.",
      },
    },
  },
  {
    slug: "empreendedorismo",
    name: "Empreendedorismo",
    description:
      "Side projects, negócios, criadores, freelance, vendas. Pra quem está construindo algo do zero ou escalando.",
    iconEmoji: "🚀",
    themeColor: "#FF4FD8",
    glowColor: "#FF4FD8",
    moduleType: "FINANCEIRO",
    rankNames: ["Sonhador", "Side-hustler", "Founder", "Operador", "Visionário"],
    translations: {
      en: {
        name: "Entrepreneurship",
        description:
          "Side projects, businesses, creators, freelancing, sales. For those building something from scratch or scaling up.",
      },
      es: {
        name: "Emprendimiento",
        description:
          "Side projects, negocios, creadores, freelance, ventas. Para quienes construyen algo desde cero o están escalando.",
      },
    },
  },
];

/**
 * Mapeia rank names para o JSON config completo (com cores/glow gradativos).
 */
function buildRankConfig(
  themeColor: string,
  rankNames: [string, string, string, string, string],
): RankConfigEntry[] {
  // Gradiente de glow por rank (sutil → intenso)
  const glows: Array<RankConfigEntry["glow"]> = [
    "subtle",
    "soft",
    "medium",
    "strong",
    "intense",
  ];
  // Cores por rank: vão de cinza neutro (R1) até a cor da comunidade + dourado (R5)
  const colors = [
    "#94a3b8", // slate-400 — anonymous
    "#cbd5e1", // slate-300 — slight presence
    themeColor, // comunidade color
    themeColor, // comunidade color (mais saturado via glow strong)
    "#FBBF24", // gold — Rank 5 lendário
  ];
  return rankNames.map((name, i) => ({
    level: i + 1,
    name,
    color: colors[i],
    glow: glows[i],
    animated: i === 4, // só Rank 5 tem animação especial
  }));
}

async function main() {
  console.log("🌐 Seeding Comunidades oficiais...");
  let created = 0;
  let updated = 0;

  for (const tribe of TRIBES) {
    const rankConfig = buildRankConfig(tribe.themeColor, tribe.rankNames);

    const existing = await prisma.community.findUnique({
      where: { slug: tribe.slug },
      select: { id: true },
    });

    if (existing) {
      await prisma.community.update({
        where: { slug: tribe.slug },
        data: {
          name: tribe.name,
          description: tribe.description,
          iconEmoji: tribe.iconEmoji,
          themeColor: tribe.themeColor,
          glowColor: tribe.glowColor,
          moduleType: tribe.moduleType,
          type: "OFFICIAL",
          status: "APPROVED",
          rankConfig: rankConfig as unknown as object,
          translations: tribe.translations as unknown as object,
        },
      });
      updated++;
      console.log(`  ↻  ${tribe.iconEmoji} ${tribe.name} (atualizado)`);
    } else {
      await prisma.community.create({
        data: {
          slug: tribe.slug,
          name: tribe.name,
          description: tribe.description,
          iconEmoji: tribe.iconEmoji,
          themeColor: tribe.themeColor,
          glowColor: tribe.glowColor,
          moduleType: tribe.moduleType,
          type: "OFFICIAL",
          status: "APPROVED",
          approvedAt: new Date(),
          rankConfig: rankConfig as unknown as object,
          translations: tribe.translations as unknown as object,
        },
      });
      created++;
      console.log(`  ✓  ${tribe.iconEmoji} ${tribe.name} (criado)`);
    }
  }

  console.log(`\n🎉 Done! ${created} criados, ${updated} atualizados.`);
}

main()
  .catch((e) => {
    console.error("❌ Seed falhou:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
