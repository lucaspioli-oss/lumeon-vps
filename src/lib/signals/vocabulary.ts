/**
 * Vocabulário da camada de sinais.
 *
 * Toda métrica, de qualquer fonte, aterrissa em `DailySignal` como
 * `(userId, date, signal, value, source)`. Este arquivo é a lista FECHADA de
 * `signal` — writer novo (Garmin, Oura, o que vier) não inventa nome, escolhe
 * daqui. É isso que faz cada integração nova custar quase nada.
 *
 * ⚠️ `date` é SEMPRE o dia no fuso do usuário, nunca UTC.
 *  - Sinais de wearable: o dia sai do offset do próprio payload (Whoop manda
 *    `timezone_offset`; o Polar já entrega a data local). Convenção: sono e
 *    recovery pertencem ao dia em que o usuário ACORDOU — é o dia que ele vai
 *    viver com aquilo. Um sono que termina 06h de Brasília é do dia 2, não do 1.
 *  - Sinais do Lumeon: herdam a string `date` que as tabelas já gravam em
 *    horário local (Completion.date, Transaction.date, Meal.date, …). Não
 *    reinterpretar em UTC — `getTodayString()` de src/lib/utils.ts devolve UTC
 *    e NÃO serve aqui.
 */

export const WEARABLE_SIGNALS = {
  /** Horas de sono efetivamente dormidas (tempo na cama menos tempo acordado). */
  sleep_hours: { unit: "h", label: "horas de sono" },
  /** Qualidade/performance do sono, 0–100. */
  sleep_quality: { unit: "%", label: "qualidade do sono" },
  /** Variabilidade da frequência cardíaca (RMSSD), em milissegundos. */
  hrv_ms: { unit: "ms", label: "HRV" },
  /** Frequência cardíaca de repouso, em bpm. */
  resting_hr: { unit: "bpm", label: "frequência cardíaca de repouso" },
  /** Recovery 0–100. Exclusivo do Whoop — ver SIGNAL_OWNERS. */
  recovery: { unit: "%", label: "recovery" },
  /** Strain do dia, 0–21 (escala Whoop). Exclusivo do Whoop. */
  strain: { unit: "", label: "strain" },
} as const;

export const LUMEON_SIGNALS = {
  /** Razão de conclusão de hábitos do dia, 0–1 (hábitos feitos / hábitos devidos). */
  habits_completion: { unit: "ratio", label: "conclusão de hábitos" },
  /** Minutos de foco: Modo Foco (FocusSession) + cronômetro de trabalho (WorkSession). */
  focus_minutes: { unit: "min", label: "minutos de foco" },
  /** Total de despesas do dia, na moeda do usuário. */
  spend_total: { unit: "money", label: "gasto total" },
  /**
   * Gasto discricionário: despesas nas categorias Lazer e Compras.
   * Nome honesto — o app não tem como saber que uma compra foi por impulso; o que
   * ele sabe é que ela foi discricionária. É o proxy determinístico acordado.
   */
  spend_discretionary: { unit: "money", label: "gasto discricionário" },
  /** Calorias INGERIDAS no dia (refeições), não gastas. */
  calories_kcal: { unit: "kcal", label: "calorias" },
  /** Proteína ingerida no dia, em gramas. */
  protein_g: { unit: "g", label: "proteína" },
  /** Água ingerida no dia, em mililitros. */
  water_ml: { unit: "ml", label: "água" },
  /**
   * Humor do check-in, 1–5. RESERVADO: não existe captura de humor no produto
   * ainda, então não há writer e nenhum par da allowlist usa este sinal. Quando a
   * captura existir, vira só mais um writer — nada muda no motor.
   */
  mood: { unit: "1-5", label: "humor" },
} as const;

export const SIGNALS = { ...WEARABLE_SIGNALS, ...LUMEON_SIGNALS } as const;

export type SignalName = keyof typeof SIGNALS;

export type SignalSource = "whoop" | "polar" | "lumeon";

/**
 * Precedência de fonte quando duas marcas escrevem o MESMO sinal no mesmo dia.
 * Sem isso o sinal fica alternando a cada sync e a série vira ruído.
 * Um writer só sobrescreve valor de fonte com prioridade MAIOR se for igual ou maior.
 */
export const SOURCE_PRIORITY: Record<SignalSource, number> = {
  whoop: 3,
  polar: 2,
  lumeon: 1,
};

/**
 * Sinais que só uma marca pode escrever. `recovery` e `strain` são escalas
 * proprietárias do Whoop — o Nightly Recharge do Polar mede outra coisa, em outra
 * régua, e misturar os dois criaria uma série que muda de unidade no meio (o tipo
 * de defeito que produz correlação plausível e errada).
 */
export const SIGNAL_OWNERS: Partial<Record<SignalName, SignalSource[]>> = {
  recovery: ["whoop"],
  strain: ["whoop"],
};

export function isSignalAllowedFromSource(signal: SignalName, source: SignalSource): boolean {
  const owners = SIGNAL_OWNERS[signal];
  return !owners || owners.includes(source);
}

/** Rótulo em pt-BR do sinal, para montar texto legível fora do LLM. */
export function signalLabel(signal: SignalName): string {
  return SIGNALS[signal]?.label ?? signal;
}
