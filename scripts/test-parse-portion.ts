/* eslint-disable no-console */
type PortionUnit = "g" | "ml";

function parsePortion(portion: string): { value: number; unit: PortionUnit } | null {
  if (!portion) return null;
  const matches = [...portion.matchAll(/(\d+(?:[.,]\d+)?)\s*(ml|g)\b/gi)];
  const last = matches[matches.length - 1];
  if (last) {
    const value = parseFloat(last[1].replace(",", "."));
    if (!Number.isFinite(value)) return null;
    return { value, unit: last[2].toLowerCase() as PortionUnit };
  }
  const bare = portion.match(/(\d+(?:[.,]\d+)?)/);
  if (!bare) return null;
  const value = parseFloat(bare[1].replace(",", "."));
  if (!Number.isFinite(value)) return null;
  return { value, unit: "g" };
}

const cases: [string, { value: number; unit: PortionUnit } | null][] = [
  ["100g", { value: 100, unit: "g" }],
  ["100 g", { value: 100, unit: "g" }],
  ["350ml", { value: 350, unit: "ml" }],
  ["350 ml", { value: 350, unit: "ml" }],
  ["1 concha (~80g)", { value: 80, unit: "g" }],
  ["2 fatias (60g)", { value: 60, unit: "g" }],
  ["1 lata (350ml)", { value: 350, unit: "ml" }],
  ["1 ovo (aprox. 50g)", { value: 50, unit: "g" }],
  ["150,5g", { value: 150.5, unit: "g" }],
  ["1 unidade", { value: 1, unit: "g" }], // fallback
  ["", null],
  ["sem números", null],
];

let pass = 0;
let fail = 0;
for (const [input, expected] of cases) {
  const got = parsePortion(input);
  const ok = JSON.stringify(got) === JSON.stringify(expected);
  if (ok) {
    pass++;
    console.log(`  ✓ "${input}" → ${JSON.stringify(got)}`);
  } else {
    fail++;
    console.log(`  ✗ "${input}" → got ${JSON.stringify(got)}, expected ${JSON.stringify(expected)}`);
  }
}
console.log(`\n${pass} pass, ${fail} fail`);
process.exit(fail > 0 ? 1 : 0);
