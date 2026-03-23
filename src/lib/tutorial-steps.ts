export type TutorialStep = {
  id: string;
  feature: string; // "intro" | "outro" | feature key from selectedFeatures
  targetId: string; // DOM element ID to highlight
  title: string;
  description: string;
  position?: "top" | "bottom" | "left" | "right";
};

/**
 * All available tutorial steps, keyed by feature.
 * "intro" and "outro" are always shown.
 * Others are only shown if the user selected that feature during onboarding.
 */
const ALL_STEPS: TutorialStep[] = [
  // --- Intro (always shown) ---
  {
    id: "intro-welcome",
    feature: "intro",
    targetId: "tutorial-header",
    title: "Bem-vindo ao Lumeon!",
    description:
      "Este é seu dashboard. Aqui você acompanha tudo do seu dia — hábitos, tarefas, finanças e mais.",
    position: "bottom",
  },

  // --- Hábitos ---
  {
    id: "habitos-section",
    feature: "habitos",
    targetId: "tutorial-habits",
    title: "Seus Hábitos",
    description:
      "Aqui ficam seus hábitos diários. Toque em um hábito para marcar como feito e ganhar XP.",
    position: "top",
  },
  {
    id: "habitos-streak",
    feature: "habitos",
    targetId: "tutorial-stats",
    title: "Streak e XP",
    description:
      "Cada hábito feito te dá XP. Mantenha sua sequência para ganhar bônus e subir de nível!",
    position: "bottom",
  },

  // --- Nutrição ---
  {
    id: "nutricao-section",
    feature: "nutricao",
    targetId: "tutorial-nav-meals",
    title: "Nutrição",
    description:
      "Registre suas refeições com IA. Foto, texto ou código de barras — a IA calcula as calorias e macros.",
    position: "top",
  },

  // --- Treino ---
  {
    id: "treino-section",
    feature: "treino",
    targetId: "tutorial-nav-training",
    title: "Treino",
    description:
      "Crie fichas de treino personalizadas com inteligência artificial e acompanhe sua evolução.",
    position: "top",
  },

  // --- Finanças ---
  {
    id: "financas-section",
    feature: "financas",
    targetId: "tutorial-nav-finance",
    title: "Finanças",
    description:
      "Controle seus gastos e receitas. Conecte seu banco para importar transações automaticamente.",
    position: "top",
  },

  // --- Agenda ---
  {
    id: "agenda-section",
    feature: "agenda",
    targetId: "tutorial-nav-agenda",
    title: "Agenda",
    description:
      "Seus eventos e compromissos em um só lugar. Conecte o Google Calendar para sincronizar tudo.",
    position: "top",
  },

  // --- Produtividade ---
  {
    id: "produtividade-section",
    feature: "produtividade",
    targetId: "tutorial-nav-tools",
    title: "Produtividade",
    description:
      "Timer Pomodoro e cronômetro de trabalho para manter o foco e registrar seu tempo produtivo.",
    position: "top",
  },

  // --- Remédios ---
  {
    id: "remedios-section",
    feature: "remedios",
    targetId: "tutorial-habits",
    title: "Remédios",
    description:
      "Adicione seus medicamentos como hábitos na categoria remédios. Você receberá lembretes no horário certo.",
    position: "top",
  },

  // --- Outro (always shown) ---
  {
    id: "outro-done",
    feature: "outro",
    targetId: "tutorial-header",
    title: "Tudo pronto!",
    description:
      "Explore cada seção no seu ritmo. Você pode acessar este tutorial novamente nas configurações.",
    position: "bottom",
  },
];

/**
 * Build the tutorial steps for a user, based on their selected features.
 * Intro and outro are always included.
 */
export function buildTutorialSteps(selectedFeatures: string[]): TutorialStep[] {
  const featureSet = new Set(selectedFeatures);

  return ALL_STEPS.filter((step) => {
    if (step.feature === "intro" || step.feature === "outro") return true;
    return featureSet.has(step.feature);
  });
}
