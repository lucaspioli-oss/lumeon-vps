/**
 * Regressão do casamento de alimentos — roda SEM banco e SEM IA.
 *
 * Uso: node --import tsx src/server/meals/__tests__/resolve-match.ts
 *
 * Guarda o bug de 13/ago/2026: o score exigia que TODOS os tokens da frase
 * casassem, então uma palavra sobrando ("medalhões", "cru", "faixa azul", ou
 * até o "de" de "torrada de bauducco") zerava um alimento que o usuário tinha
 * na biblioteca — e a refeição inteira virava estimativa da IA. O sintoma
 * aparecia "quando eram vários alimentos de uma vez", porque é aí que cada item
 * vem descrito com corte, preparo e marca.
 *
 * A checagem "a palavra que sobrou é outro ALIMENTO?" (`missingIsHarmless`)
 * consulta o catálogo e por isso não entra aqui — o caso "leite de coco" é
 * verificado com o banco, pelo harness manual.
 */

import { matchTokens, scoreFoodsDetailed } from "../foodLibrary";
import { expandCompositeInputs } from "../resolveMealItems";

type TestFood = { name: string; namePt: string | null; nameEn: null; nameEs: null; brand: string | null };
const food = (name: string, brand: string | null = null): TestFood => ({ name, namePt: name, nameEn: null, nameEs: null, brand });

const FOODS = {
  fileSwift: food("File mignon suíno", "Swift"),
  parmesao: food("Queijo, parmesão"),
  arrozCozido: food("Arroz, tipo 1, cozido"),
  arrozCru: food("Arroz, tipo 1, cru"),
  cremeDeLeite: food("Creme de Leite"),
  torrada: food("Torrada bauducco", "Bauducco"),
  cenoura: food("Cenoura, crua"),
  frangoCru: food("Frango, peito, cru"),
};

const CASES: Array<{ query: string; food: keyof typeof FOODS; expect: "match" | "miss"; why: string }> = [
  { query: "medalhões de filé mignon suíno cru", food: "fileSwift", expect: "match", why: "formato e preparo não podem zerar o alimento" },
  { query: "parmesão faixa azul", food: "parmesao", expect: "match", why: "marca que o alimento não tem é penalidade, não veto" },
  { query: "arroz parboilizado", food: "arrozCozido", expect: "match", why: "qualificador ausente do catálogo não veta" },
  { query: "torrada de bauducco", food: "torrada", expect: "match", why: "conectivo nunca deve entrar no match" },
  { query: "creme de leite", food: "cremeDeLeite", expect: "match", why: "nome exato" },
  { query: "filé mignon suíno", food: "fileSwift", expect: "match", why: "caso simples segue valendo" },
  { query: "arroz", food: "arrozCozido", expect: "match", why: "genérico da TACO é o arroz de quem só diz 'arroz'" },
  { query: "bolo de cenoura", food: "cenoura", expect: "miss", why: "o núcleo ('bolo') tem de casar" },
  { query: "arroz cozido", food: "arrozCru", expect: "miss", why: "preparo conflitante (128 kcal × 358 kcal)" },
  { query: "arroz cru", food: "arrozCozido", expect: "miss", why: "idem, ao contrário" },
  { query: "frango grelhado", food: "frangoCru", expect: "miss", why: "idem" },
  { query: "suco de laranja", food: "cremeDeLeite", expect: "miss", why: "nada em comum" },
];

/** Reproduz a decisão do resolvedor menos a consulta ao catálogo. */
function accepts(query: string, f: TestFood): { ok: boolean; detail: string } {
  const [r] = scoreFoodsDetailed([f], query, true);
  const core = matchTokens(query).core;
  const ok =
    r.score > 0 && !r.stateConflict && r.missing.length <= 2 && !(r.missing.length > 0 && r.missing.includes(core[0]));
  return { ok, detail: `score ${Math.round(r.score)}${r.missing.length ? `, faltou [${r.missing.join(",")}]` : ""}${r.stateConflict ? ", preparo conflita" : ""}` };
}

const SPLITS: Array<{ text: string; parts: number; why: string }> = [
  { text: "arroz, feijão e frango", parts: 3, why: "lista dita de uma vez vira um item por alimento" },
  { text: "5 medalhões de filé mignon, 30g de creme de leite", parts: 2, why: "cada pedaço leva a própria quantidade" },
  { text: "Frango, peito, cru", parts: 1, why: "nome no estilo TACO NÃO é lista (termina em preparo)" },
  { text: "hydro protein de 20g de proteína", parts: 1, why: "âncora de nutriente é um item só" },
  { text: "requeijão cremoso", parts: 1, why: "sem separador, sem quebra" },
];

function main() {
  let fails = 0;
  console.log("\n🍽️  Casamento de alimentos — regressão\n");
  for (const c of CASES) {
    const { ok, detail } = accepts(c.query, FOODS[c.food]);
    const got = ok ? "match" : "miss";
    if (got !== c.expect) fails++;
    console.log(`${got === c.expect ? "  ok  " : "  FALHOU"} "${c.query}" × "${FOODS[c.food].name}" → ${got} (${detail}) — ${c.why}`);
  }

  console.log("\n✂️  Desmembramento\n");
  for (const s of SPLITS) {
    const out = expandCompositeInputs([{ name: s.text }]);
    if (out.length !== s.parts) fails++;
    console.log(`${out.length === s.parts ? "  ok  " : "  FALHOU"} "${s.text}" → ${out.length} (esperado ${s.parts}) — ${s.why}`);
  }

  console.log(fails === 0 ? "\n✅ tudo passou\n" : `\n❌ ${fails} falha(s)\n`);
  process.exit(fails === 0 ? 0 : 1);
}

main();
