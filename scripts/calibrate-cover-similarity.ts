/**
 * Calibração do limiar do degrau 3 (reuso por similaridade).
 *
 *   npx tsx scripts/calibrate-cover-similarity.ts
 *
 * Read-only e barato (~US$0,0000002 por rótulo): chama SÓ o embedding, nunca gera
 * imagem e nunca escreve no banco. Existe porque os pares do §5.3 ("Direito Civil" ×
 * "Engenharia Civil") dependem da semântica REAL do modelo — o unit test exercita a
 * mecânica do limiar com vetores sintéticos, não a semântica.
 *
 * Rode isto antes de mexer em SIMILARITY_THRESHOLD, e de novo depois de algumas
 * centenas de disciplinas reais (os logs `subject_cover.similarity` mostram os casos
 * de campo que valem virar linha aqui).
 */

import { openai } from "../src/lib/openai";
import { canonicalizeSubjectName, cosineSimilarity, SIMILARITY_THRESHOLD } from "../src/server/estudos/cover-core";

/** Pares que DEVEM ficar separados — reuso aqui é bug visível na tela do aluno. */
const DEVEM_SEPARAR: Array<[string, string]> = [
  ["Direito Civil", "Engenharia Civil"],
  ["Cálculo I", "Cálculo Numérico"],
  ["História da Arte", "História do Brasil"],
  ["Anatomia Humana", "Anatomia Patológica"],
  ["Química Orgânica", "Química Analítica"],
];

/** Pares que DEVERIAM reusar — a mesma matéria com nome diferente entre instituições. */
const DEVEM_REUSAR: Array<[string, string]> = [
  ["Cálculo I", "Cálculo Diferencial e Integral"],
  ["Língua Portuguesa", "Português"],
  ["Educação Física", "Ed. Física"],
  ["Introdução à Programação", "Programação de Computadores"],
];

async function embed(text: string): Promise<number[]> {
  const res = await openai.embeddings.create({ model: "text-embedding-3-small", input: text });
  return res.data[0].embedding as number[];
}

async function main() {
  const rotulos = [...new Set([...DEVEM_SEPARAR, ...DEVEM_REUSAR].flat().map(canonicalizeSubjectName))];
  const vetores = new Map<string, number[]>();
  for (const r of rotulos) vetores.set(r, await embed(r));

  console.log(`\nLimiar atual: ${SIMILARITY_THRESHOLD}\n`);
  let falhas = 0;

  const avaliar = (pares: Array<[string, string]>, esperado: "separar" | "reusar") => {
    console.log(`── Devem ${esperado.toUpperCase()} ──`);
    for (const [a, b] of pares) {
      const ca = canonicalizeSubjectName(a);
      const cb = canonicalizeSubjectName(b);
      const sim = cosineSimilarity(vetores.get(ca)!, vetores.get(cb)!);
      const reusaria = sim >= SIMILARITY_THRESHOLD;
      const ok = esperado === "separar" ? !reusaria : reusaria;
      if (!ok) falhas++;
      console.log(`  ${ok ? "OK  " : "FALHA"}  ${sim.toFixed(4)}  ${a}  ×  ${b}`);
    }
    console.log("");
  };

  avaliar(DEVEM_SEPARAR, "separar");
  avaliar(DEVEM_REUSAR, "reusar");

  if (falhas > 0) {
    console.log(`${falhas} par(es) fora do esperado no limiar ${SIMILARITY_THRESHOLD}.`);
    console.log("Suba o limiar se houve reuso indevido; desça se a mesma matéria não reusou.");
    console.log("Na dúvida, SUBA: gerar à toa custa menos de um centavo; reuso errado é bug visível.\n");
  } else {
    console.log(`Todos os pares se comportam como esperado no limiar ${SIMILARITY_THRESHOLD}.\n`);
  }
}

main().catch((err) => {
  console.error("Calibração falhou:", err);
  process.exitCode = 1;
});
