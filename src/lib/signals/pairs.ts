/**
 * Allowlist de pares com hipótese plausível.
 *
 * Não cruzamos tudo com tudo. 14 sinais dois a dois dariam 91 pares; a allowlist
 * corta para ~16. Isso melhora a taxa de acerto mais que qualquer correção
 * estatística sozinha — pergunta boa antes de teste bom.
 *
 * Todo par aqui tem um mecanismo defensável por trás. Se você for adicionar um par
 * novo, escreva a hipótese primeiro; se ela não sair em uma frase, o par não entra.
 */

import type { SignalName } from "./vocabulary";

export interface SignalPair {
  a: SignalName;
  b: SignalName;
  /** Por que este cruzamento faz sentido — documentação, não vai para o prompt. */
  hypothesis: string;
}

export const SIGNAL_PAIRS: SignalPair[] = [
  // Sono → execução
  { a: "sleep_hours", b: "habits_completion", hypothesis: "Noite curta reduz a energia disponível para a rotina do dia seguinte." },
  { a: "sleep_quality", b: "habits_completion", hypothesis: "Sono fragmentado cobra o mesmo preço que sono curto, mesmo com horas na cama." },
  { a: "sleep_hours", b: "focus_minutes", hypothesis: "Privação de sono derruba tempo de atenção sustentada." },
  { a: "sleep_quality", b: "focus_minutes", hypothesis: "Qualidade do sono prevê capacidade de foco melhor que duração isolada." },

  // Recovery → execução
  { a: "recovery", b: "habits_completion", hypothesis: "Recovery baixo antecipa dia de baixa aderência à rotina." },
  { a: "recovery", b: "focus_minutes", hypothesis: "Recovery é o orçamento de esforço do dia; foco é o gasto." },

  // Fisiologia → dinheiro (a tese central: o Whoop não sabe do delivery)
  { a: "sleep_hours", b: "spend_discretionary", hypothesis: "Autocontrole cai com privação de sono, e gasto discricionário é onde isso aparece." },
  { a: "recovery", b: "spend_discretionary", hypothesis: "Dia de recovery baixo tende a virar dia de conveniência paga." },
  { a: "sleep_hours", b: "spend_total", hypothesis: "Versão ampla do par acima, para quem categoriza pouco." },

  // Esforço → nutrição
  { a: "strain", b: "calories_kcal", hypothesis: "Dia de esforço alto costuma puxar ingestão calórica." },
  { a: "strain", b: "protein_g", hypothesis: "Ingestão de proteína acompanhando o esforço é sinal de recomposição adequada." },
  { a: "strain", b: "water_ml", hypothesis: "Hidratação deveria acompanhar carga de treino; quando não acompanha, é acionável." },
  { a: "recovery", b: "strain", hypothesis: "Carga de ontem contra recovery de hoje — o par mais clássico da fisiologia do treino." },
  { a: "sleep_hours", b: "calories_kcal", hypothesis: "Sono curto desregula fome e costuma elevar ingestão." },

  // Marcadores autonômicos → execução
  { a: "hrv_ms", b: "habits_completion", hypothesis: "HRV é proxy de prontidão do sistema nervoso; rotina cumprida é o desfecho." },
  { a: "resting_hr", b: "habits_completion", hypothesis: "FC de repouso elevada indica estresse acumulado, que cobra da rotina." },
];
