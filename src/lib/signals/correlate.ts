/**
 * Estatística da camada de sinais — matemática pura, sem Prisma, sem rede.
 *
 * INVARIANTE DO PRODUTO: o número sai DAQUI, de código determinístico. O LLM só
 * narra o que este arquivo achou, nunca o contrário. Jogar a série crua num prompt
 * e pedir "ache padrões" produz padrão em ruído — o modelo afirma com confiança que
 * o usuário gasta mais quando dorme mal, o usuário testa contra a própria memória,
 * vê que é mentira, e acabou. Credibilidade de coach é binária.
 *
 * Correlação de RANK (Spearman), não Pearson: os sinais não são normais e o rank
 * aguenta outlier — um único dia de gasto absurdo não domina o resultado.
 *
 * Sem dependência nova de propósito: o p-valor sai de t de Student + beta incompleta
 * implementadas aqui (o build é o gate desta base; não vale mexer no package.json
 * por 80 linhas de numérico).
 */

// ─── Ranks com empate ────────────────────────────────────────

/**
 * Rank médio (o tratamento correto de empates). Obrigatório aqui:
 * `spend_discretionary` tem muitos dias zerados, e rank ordinal ingênuo inventaria
 * uma ordem entre eles.
 */
export function rankAverage(values: number[]): number[] {
  const idx = values.map((v, i) => ({ v, i })).sort((a, b) => a.v - b.v);
  const ranks = new Array<number>(values.length);

  let i = 0;
  while (i < idx.length) {
    let j = i;
    while (j + 1 < idx.length && idx[j + 1].v === idx[i].v) j++;
    // ranks 1-based: média do bloco de empate
    const avg = (i + j) / 2 + 1;
    for (let k = i; k <= j; k++) ranks[idx[k].i] = avg;
    i = j + 1;
  }

  return ranks;
}

// ─── Pearson (aplicado sobre ranks = Spearman) ───────────────

function pearson(a: number[], b: number[]): number {
  const n = a.length;
  if (n < 3) return 0;

  const meanA = a.reduce((s, v) => s + v, 0) / n;
  const meanB = b.reduce((s, v) => s + v, 0) / n;

  let num = 0;
  let devA = 0;
  let devB = 0;
  for (let i = 0; i < n; i++) {
    const da = a[i] - meanA;
    const db = b[i] - meanB;
    num += da * db;
    devA += da * da;
    devB += db * db;
  }

  const den = Math.sqrt(devA * devB);
  if (den === 0) return 0; // série constante — sem correlação definível
  return num / den;
}

/** Correlação de Spearman com correção de empates (Pearson sobre os ranks médios). */
export function spearman(a: number[], b: number[]): number {
  if (a.length !== b.length) throw new Error("[signals] séries de tamanhos diferentes");
  return pearson(rankAverage(a), rankAverage(b));
}

// ─── p-valor bicaudal ────────────────────────────────────────

const LANCZOS = [
  76.18009172947146, -86.50532032941678, 24.01409824083091, -1.231739572450155,
  0.1208650973866179e-2, -0.5395239384953e-5,
];

function logGamma(x: number): number {
  let y = x;
  let tmp = x + 5.5;
  tmp -= (x + 0.5) * Math.log(tmp);
  let ser = 1.000000000190015;
  for (let j = 0; j < 6; j++) ser += LANCZOS[j] / ++y;
  return -tmp + Math.log((2.5066282746310005 * ser) / x);
}

/** Fração contínua da beta incompleta (Lentz). */
function betacf(a: number, b: number, x: number): number {
  const FPMIN = 1e-300;
  const EPS = 3e-12;
  const qab = a + b;
  const qap = a + 1;
  const qam = a - 1;

  let c = 1;
  let d = 1 - (qab * x) / qap;
  if (Math.abs(d) < FPMIN) d = FPMIN;
  d = 1 / d;
  let h = d;

  for (let m = 1; m <= 300; m++) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c;
    if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    h *= d * c;

    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c;
    if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    const del = d * c;
    h *= del;

    if (Math.abs(del - 1) < EPS) break;
  }

  return h;
}

/** Beta incompleta regularizada I_x(a, b). */
export function regularizedIncompleteBeta(a: number, b: number, x: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;

  const front = Math.exp(
    logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x)
  );

  return x < (a + 1) / (a + b + 2)
    ? (front * betacf(a, b, x)) / a
    : 1 - (front * betacf(b, a, 1 - x)) / b;
}

/**
 * p-valor bicaudal de uma correlação, via t de Student com n-2 graus de liberdade:
 *   t = rho · √((n−2)/(1−rho²))  →  P(|T| > t) = I_{df/(df+t²)}(df/2, 1/2)
 */
export function pValueTwoSided(rho: number, n: number): number {
  const df = n - 2;
  if (df <= 0) return 1;
  const r = Math.min(Math.abs(rho), 0.9999999);
  if (r === 0) return 1;

  const t2 = (r * r * df) / (1 - r * r);
  const x = df / (df + t2);
  return regularizedIncompleteBeta(df / 2, 0.5, x);
}

// ─── Benjamini-Hochberg ──────────────────────────────────────

/**
 * p-valores ajustados por Benjamini-Hochberg (FDR), monotônicos e na ordem de
 * entrada. Cruzar 14 sinais dois a dois daria 91 pares; a p < 0,05 isso gera ~4
 * falsos positivos por usuário todo mês — exatamente o que esta camada existe para
 * impedir. A allowlist corta o espaço de busca; o BH corrige o que sobra.
 */
export function benjaminiHochberg(pvalues: number[]): number[] {
  const m = pvalues.length;
  if (m === 0) return [];

  const order = pvalues.map((p, i) => ({ p, i })).sort((a, b) => a.p - b.p);
  const adjusted = new Array<number>(m);

  let previous = 1;
  for (let rank = m; rank >= 1; rank--) {
    const { p, i } = order[rank - 1];
    previous = Math.min(previous, (p * m) / rank);
    adjusted[i] = Math.min(1, previous);
  }

  return adjusted;
}

// ─── Guarda de variação ──────────────────────────────────────

/**
 * Série "quase constante" não tem correlação a descobrir — tem um valor repetido e
 * um punhado de exceções que o rank transforma em coeficiente alto. Exige pelo
 * menos 3 valores distintos e que o valor mais comum não ocupe mais de 80% da série.
 */
export function hasVariation(values: number[]): boolean {
  if (values.length === 0) return false;

  const counts = new Map<number, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  if (counts.size < 3) return false;

  const mode = Math.max(...counts.values());
  return mode / values.length <= 0.8;
}
