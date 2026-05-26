import type { ModuleId } from "@/lib/modules";

export type TutorialStep = {
  id: string;
  /** "intro" | "outro" | "core" (sempre exibido) | ModuleId */
  feature: "intro" | "outro" | "core" | ModuleId;
  /** ID do elemento no DOM que deve ser destacado. */
  targetId: string;
  title: string;
  description: string;
  position?: "top" | "bottom" | "left" | "right";
};

const ALL_STEPS: TutorialStep[] = [
  {
    id: "intro-welcome",
    feature: "intro",
    targetId: "tutorial-header",
    title: "Bem-vindo ao Lumeon!",
    description:
      "Aqui você acompanha tudo do seu dia em um só lugar — hábitos, agenda, refeições, finanças e mais. Bora dar uma volta rápida?",
    position: "bottom",
  },

  {
    id: "habitos-section",
    feature: "habitos",
    targetId: "tutorial-habits",
    title: "Seus Hábitos",
    description:
      "Toque em um hábito para marcar como feito e ganhar XP. Manter a sequência te dá bônus e sobe seu nível.",
    position: "top",
  },
  {
    id: "habitos-streak",
    feature: "habitos",
    targetId: "tutorial-stats",
    title: "Streak, XP e Nível",
    description:
      "Cada hábito, tarefa ou refeição registrados rendem XP e moedas. Use as moedas no Quarto para personalizar seu espaço.",
    position: "bottom",
  },

  {
    id: "refeicao-section",
    feature: "refeicao",
    targetId: "tutorial-nav-meals",
    title: "Refeições com IA",
    description:
      "Registre o que comeu por foto, texto ou código de barras — a IA calcula calorias e macros automaticamente.",
    position: "top",
  },

  {
    id: "treino-section",
    feature: "treino",
    targetId: "tutorial-nav-training",
    title: "Treino",
    description:
      "Monte fichas personalizadas, acompanhe seus PRs e veja sua evolução por exercício ao longo do tempo.",
    position: "top",
  },

  {
    id: "financeiro-section",
    feature: "financeiro",
    targetId: "tutorial-nav-finance",
    title: "Finanças",
    description:
      "Controle gastos e receitas. Conecte seu banco pelo Open Finance e as transações vêm sozinhas.",
    position: "top",
  },

  {
    id: "agenda-section",
    feature: "agenda",
    targetId: "tutorial-nav-agenda",
    title: "Agenda",
    description:
      "Seus eventos em um lugar só. Conecte o Google Calendar para sincronizar tudo automaticamente.",
    position: "top",
  },

  {
    id: "ferramentas-section",
    feature: "ferramentas",
    targetId: "tutorial-nav-tools",
    title: "Ferramentas de Foco",
    description:
      "Pomodoro, cronômetro de trabalho e mais — registre tempo focado e veja onde sua energia foi.",
    position: "top",
  },

  {
    id: "quarto-section",
    feature: "quarto",
    targetId: "tutorial-nav-room",
    title: "Seu Quarto",
    description:
      "Cada moeda que você ganha pode virar itens novos no seu quarto 3D. É o seu cantinho dentro do app.",
    position: "top",
  },

  {
    id: "core-add-module",
    feature: "core",
    targetId: "tutorial-add-module",
    title: "Quer mais funcionalidades?",
    description:
      "Toque no \"+\" para ativar qualquer módulo que você não escolheu — finanças, treino, agenda, o que faltar. Pode ligar e desligar quando quiser, seus dados nunca somem.",
    position: "top",
  },

  {
    id: "core-community-intro",
    feature: "core",
    targetId: "tutorial-nav-communities",
    title: "Comunidade",
    description:
      "Aqui você encontra suas Comunidades — Físico, Dinheiro, Disciplina, Saúde, Produtividade e mais. Pessoas que querem evoluir junto com você. Compartilhe progressos e tire dúvidas.",
    position: "top",
  },
  {
    id: "core-community-ranks",
    feature: "core",
    targetId: "tutorial-nav-communities",
    title: "Ranks e títulos exclusivos",
    description:
      "Cada Comunidade tem 5 ranks com nomes próprios. Receba likes e endossos de outros membros pra subir. Rank 5 vem com animação holográfica — e admins podem te dar títulos especiais quando você se destaca.",
    position: "top",
  },

  {
    id: "outro-done",
    feature: "outro",
    targetId: "tutorial-header",
    title: "Tudo pronto!",
    description:
      "Explore no seu ritmo. Em Configurações → Meus Módulos você ajusta o app a qualquer momento — e pode rever este tour por lá também.",
    position: "bottom",
  },
];

/**
 * Monta os passos do tutorial conforme os módulos ativos do usuário.
 * "intro" e "outro" são sempre incluídos. Steps "core" só aparecem
 * quando faz sentido (ex.: o step de "adicionar módulo" some se o
 * usuário já tem todos os 7 módulos ativos).
 */
export function buildTutorialSteps(
  selectedFeatures: string[],
): TutorialStep[] {
  const featureSet = new Set(selectedFeatures);
  const allModulesActive = featureSet.size >= 7;

  return ALL_STEPS.filter((step) => {
    if (step.feature === "intro" || step.feature === "outro") return true;
    if (step.feature === "core") {
      // O step de adicionar módulo só faz sentido se ainda houver algo pra ativar.
      if (step.id === "core-add-module" && allModulesActive) return false;
      return true;
    }
    return featureSet.has(step.feature);
  });
}
