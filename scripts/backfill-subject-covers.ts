/**
 * Backfill das capas ilustradas de disciplina.
 *
 *   npx tsx scripts/backfill-subject-covers.ts                 # dry-run (default)
 *   npx tsx scripts/backfill-subject-covers.ts --commit
 *   npx tsx scripts/backfill-subject-covers.ts --commit --limit 5
 *
 * O dry-run NÃO chama a OpenAI e NÃO escreve nada: agrupa as matérias sem capa por
 * slug canônico e separa o que resolve de graça (alias/exato) do que é imagem nova de
 * verdade — que é o custo. O degrau 3 (similaridade) exigiria um embedding por slug
 * para simular, então o relatório o conta como "pode gerar": o número mostrado é o
 * TETO do custo, nunca menos do que o real.
 */

import { prisma } from "../src/lib/db";
import { slugify } from "../src/server/estudos/cover-core";
import { resolveSubjectCover } from "../src/server/estudos/cover";
import {
  SUBJECT_COVER_COST_CENTS,
  SUBJECT_COVER_DAILY_GLOBAL_LIMIT,
  SUBJECT_COVER_MONTHLY_LIMIT_PER_USER,
} from "../src/lib/ai-usage";

const args = process.argv.slice(2);
const COMMIT = args.includes("--commit");
const limitIdx = args.indexOf("--limit");
const LIMIT = limitIdx >= 0 ? Number(args[limitIdx + 1]) : Infinity;

const usd = (cents: number) => `US$ ${(cents / 100).toFixed(2)}`;

async function main() {
  const subjects = await prisma.studySubject.findMany({
    where: { coverId: null },
    orderBy: { createdAt: "asc" },
    select: { id: true, name: true, coverStatus: true },
  });

  // Agrupa por slug canônico — é a chave do banco global.
  const bySlug = new Map<string, Array<{ id: string; name: string }>>();
  const semSlug: Array<{ id: string; name: string }> = [];
  for (const s of subjects) {
    const slug = slugify(s.name);
    if (!slug) {
      semSlug.push(s);
      continue;
    }
    const list = bySlug.get(slug);
    if (list) list.push(s);
    else bySlug.set(slug, [s]);
  }

  const slugs = [...bySlug.keys()];
  const [existentes, aliases] = await Promise.all([
    prisma.subjectCover.findMany({ where: { topicSlug: { in: slugs } }, select: { topicSlug: true } }),
    prisma.subjectCoverAlias.findMany({ where: { slug: { in: slugs } }, select: { slug: true } }),
  ]);
  const gratis = new Set([...existentes.map((c) => c.topicSlug), ...aliases.map((a) => a.slug)]);
  const podeGerar = slugs.filter((s) => !gratis.has(s));

  console.log("\n── Backfill de capas de disciplina ──────────────────────────────\n");
  console.log(`Matérias sem capa:            ${subjects.length}`);
  console.log(`Slugs distintos:              ${slugs.length}`);
  console.log(`  já resolvem de graça:       ${slugs.length - podeGerar.length} (alias ou topicSlug exato)`);
  console.log(`  podem gerar imagem nova:    ${podeGerar.length}  ← o custo`);
  if (semSlug.length > 0) {
    console.log(`Sem tema ilustrável (skip):   ${semSlug.length} — ex.: ${semSlug.slice(0, 3).map((s) => JSON.stringify(s.name)).join(", ")}`);
  }
  console.log(`\nCusto MÁXIMO estimado:        ${usd(podeGerar.length * SUBJECT_COVER_COST_CENTS)}`);
  console.log(`  (${SUBJECT_COVER_COST_CENTS} centavo/imagem; o degrau 3 pode reduzir isto reusando tema semelhante)`);
  console.log(`Tetos ativos:                 ${SUBJECT_COVER_DAILY_GLOBAL_LIMIT}/dia global, ${SUBJECT_COVER_MONTHLY_LIMIT_PER_USER}/mês por conta`);

  if (podeGerar.length > SUBJECT_COVER_DAILY_GLOBAL_LIMIT) {
    const dias = Math.ceil(podeGerar.length / SUBJECT_COVER_DAILY_GLOBAL_LIMIT);
    console.log(`\n⚠  ${podeGerar.length} imagens > teto diário de ${SUBJECT_COVER_DAILY_GLOBAL_LIMIT}: vai levar ~${dias} dia(s), ou rode em lotes com --limit.`);
  }

  console.log("\nAmostra do que geraria:");
  for (const slug of podeGerar.slice(0, 10)) {
    const nomes = bySlug.get(slug) ?? [];
    console.log(`  ${slug}  ←  ${nomes.length}× (${JSON.stringify(nomes[0].name)})`);
  }

  if (!COMMIT) {
    console.log("\nDRY-RUN — nada foi gerado nem gravado. Repita com --commit para executar.\n");
    return;
  }

  console.log(`\n── EXECUTANDO (--commit${Number.isFinite(LIMIT) ? `, --limit ${LIMIT}` : ""}) ──\n`);

  // Um representante por slug primeiro: as outras matérias do mesmo slug caem no
  // degrau 1/2 e saem de graça, então processá-las depois é o mais barato possível.
  const ordem = [...bySlug.values()].flatMap((list) => list);
  let feitos = 0;
  const tally = { generated: 0, reused: 0, skipped: 0, failed: 0 };

  for (const s of ordem) {
    if (feitos >= LIMIT) break;
    const out = await resolveSubjectCover(s.id);
    feitos++;

    if (out.resolution === "generated") tally.generated++;
    else if (out.status === "ready") tally.reused++;
    else if (out.status === "skipped") tally.skipped++;
    else tally.failed++;

    console.log(`  [${feitos}] ${s.name.slice(0, 50).padEnd(50)} → ${out.resolution}`);

    if (out.reason === "global_daily_cap") {
      console.log("\n⚠  Teto global diário batido. Rode de novo amanhã (ou suba o teto em src/lib/ai-usage.ts).");
      break;
    }
  }

  console.log(
    `\nResumo: ${tally.generated} geradas (${usd(tally.generated * SUBJECT_COVER_COST_CENTS)}), ` +
      `${tally.reused} reusadas de graça, ${tally.skipped} puladas, ${tally.failed} falharam.\n`,
  );
}

main()
  .catch((err) => {
    console.error("Backfill falhou:", err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
