import type { ExpectedAction } from "./types";

/**
 * Verifica se a lista de ações retornada pelo classificador bate com o esperado.
 *
 * - `strict`: exige tipo + todos os campos `must` exatamente iguais.
 * - `loose`: exige só o tipo das ações (em qualquer ordem) — útil pra detectar quase-acerto.
 */
export function compareActions(
  expected: ExpectedAction[],
  actual: Record<string, unknown>[],
): { strict: boolean; loose: boolean; failures: string[] } {
  const failures: string[] = [];

  // Tolerância: chat extra ao final (feedback) é aceitável — filtra antes de comparar.
  // Só remove `chat` extra do actual se NÃO foi explicitamente esperado.
  const expectedHasChat = expected.some((e) => e.type === "chat");
  const expectedTypes = expected.map((e) => e.type).sort();
  let actualFiltered = actual;
  if (!expectedHasChat) {
    actualFiltered = actual.filter((a) => a.type !== "chat");
  }
  const actualTypes = actualFiltered.map((a) => String(a.type)).sort();
  const looseMatch =
    expectedTypes.length === actualTypes.length &&
    expectedTypes.every((t, i) => t === actualTypes[i]);

  if (!looseMatch) {
    failures.push(
      `tipos divergem — esperado [${expectedTypes.join(", ")}], recebido [${actualTypes.join(", ")}]`,
    );
    return { strict: false, loose: false, failures };
  }

  // Strict: para cada expected, achar um actual com tipo igual e validar must
  // Estratégia: greedy match por ordem. Usa actualFiltered (descarta chat extra).
  const usedActualIdx = new Set<number>();
  for (const exp of expected) {
    let matchedIdx = -1;
    for (let i = 0; i < actualFiltered.length; i++) {
      if (usedActualIdx.has(i)) continue;
      if (actualFiltered[i].type !== exp.type) continue;

      const candidateIssues: string[] = [];

      // Validar must
      if (exp.must) {
        for (const [k, v] of Object.entries(exp.must)) {
          const av = actualFiltered[i][k];
          if (av !== v) {
            // Comparação tolerante para number-like
            if (typeof v === "number" && Number(av) === v) continue;
            candidateIssues.push(`${exp.type}.${k}: esperado ${JSON.stringify(v)}, recebido ${JSON.stringify(av)}`);
          }
        }
      }

      // Validar shouldHave (campos que devem existir e ter valor truthy/defined)
      if (exp.shouldHave) {
        for (const k of exp.shouldHave) {
          if (actualFiltered[i][k] === undefined || actualFiltered[i][k] === null || actualFiltered[i][k] === "") {
            candidateIssues.push(`${exp.type}.${k}: esperado ter valor, mas está ausente`);
          }
        }
      }

      // Validar mustNotHave (campos que NÃO devem aparecer ou devem ser null)
      if (exp.mustNotHave) {
        for (const k of exp.mustNotHave) {
          const av = actualFiltered[i][k];
          if (av !== undefined && av !== null) {
            candidateIssues.push(`${exp.type}.${k}: NÃO deveria existir, mas está com ${JSON.stringify(av)}`);
          }
        }
      }

      // Validar responseMatches (para chat)
      if (exp.responseMatches && exp.type === "chat") {
        const resp = String(actualFiltered[i].response || "");
        if (!exp.responseMatches.test(resp)) {
          candidateIssues.push(`chat.response não bate com regex ${exp.responseMatches}: "${resp.slice(0, 100)}"`);
        }
      }

      if (candidateIssues.length === 0) {
        matchedIdx = i;
        break;
      } else {
        // Marca como melhor candidato pra mensagem de erro
        if (matchedIdx < 0) {
          failures.push(...candidateIssues);
          matchedIdx = i;
        }
      }
    }

    if (matchedIdx < 0) {
      failures.push(`não encontrou ${exp.type} match em actual`);
    } else {
      usedActualIdx.add(matchedIdx);
    }
  }

  const strictMatch = failures.length === 0;
  return { strict: strictMatch, loose: looseMatch, failures };
}
