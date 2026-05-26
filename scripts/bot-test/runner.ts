/**
 * Bot Test Runner — focado em finanças.
 *
 * Roda cada caso de teste contra o classifier real (mesmo system prompt e modelo do bot)
 * e mede acerto vs expected. Cada run gera um JSON em scripts/bot-test/runs/.
 *
 * Usage:
 *   npx tsx scripts/bot-test/runner.ts                       # todos os cases finance
 *   npx tsx scripts/bot-test/runner.ts --filter expense-mais # só categoria
 *   npx tsx scripts/bot-test/runner.ts --concurrency 5       # paralelismo
 *   npx tsx scripts/bot-test/runner.ts --label baseline      # nomeia o run
 */

import { writeFileSync, mkdirSync } from "fs";
import { resolve } from "path";
import { openai } from "../../src/lib/openai";
import { getUserContext, getSystemPrompt, resolveWeekdayInActions, resolveRelativeDateInActions } from "../../src/lib/user-context";
import { getServerDate } from "../../src/lib/server-date";
import { financeCases } from "./cases/finance";
import { financeExtraCases } from "./cases/finance-extra";
import { transferCases } from "./cases/transfers";
import { compareActions } from "./compare";
import type { TestCase, RunResult, RunSummary } from "./types";

const TEST_USER_ID = "cmoeuxxbb1b2mf3lfpk23hpsr"; // Thiago Victor — real user with real data

const args = process.argv.slice(2);
function getArg(flag: string, fallback?: string): string | undefined {
  const i = args.indexOf(flag);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
}
const FILTER = getArg("--filter");
const CONCURRENCY = parseInt(getArg("--concurrency", "3") || "3");
const LABEL = getArg("--label", "run");
const SAMPLE = getArg("--sample"); // "10" → roda só 10 cases aleatórios
const ONLY_ID = getArg("--id"); // roda apenas 1 caso

interface CachedContext {
  userContext: string;
  systemPrompt: string;
  today: string;
}

let cachedCtx: CachedContext | null = null;

async function getCachedContext(): Promise<CachedContext> {
  if (cachedCtx) return cachedCtx;
  const today = getServerDate();
  const userContext = await getUserContext(TEST_USER_ID, true);
  const systemPrompt = getSystemPrompt(today, userContext);
  cachedCtx = { userContext, systemPrompt, today };
  return cachedCtx;
}

async function classify(text: string, history?: { role: "user" | "assistant"; content: string }[]): Promise<{
  actions: Record<string, unknown>[];
  promptTokens: number;
  completionTokens: number;
  raw: string;
}> {
  const ctx = await getCachedContext();
  const messages: { role: "system" | "user" | "assistant"; content: string }[] = [
    { role: "system", content: ctx.systemPrompt },
  ];
  if (history) {
    for (const m of history) messages.push({ role: m.role, content: m.content });
  }
  messages.push({ role: "user", content: text });

  let completion;
  let attempt = 0;
  while (true) {
    try {
      completion = await openai.chat.completions.create({
        model: "gpt-4.1-nano",
        messages,
        response_format: { type: "json_object" },
        temperature: 0.3,
        max_tokens: 2000,
      });
      break;
    } catch (err: unknown) {
      const e = err as { status?: number; message?: string };
      const isRateLimit = e?.status === 429 || /rate limit|429/i.test(e?.message || "");
      attempt++;
      if (!isRateLimit || attempt > 6) throw err;
      const waitMs = Math.min(20000, 1500 * Math.pow(2, attempt - 1)) + Math.random() * 500;
      await new Promise((r) => setTimeout(r, waitMs));
    }
  }

  const raw = completion.choices[0]?.message?.content || "";
  let actions: Record<string, unknown>[] = [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed.actions)) actions = parsed.actions;
    else if (parsed.type) actions = [parsed];
    else if (parsed.response) actions = [{ type: "chat", response: parsed.response }];
  } catch {
    actions = [{ type: "chat", response: raw }];
  }

  // Apply same post-processing as the real bot
  resolveWeekdayInActions(actions, text);
  resolveRelativeDateInActions(actions, text, ctx.today);

  return {
    actions,
    promptTokens: completion.usage?.prompt_tokens ?? 0,
    completionTokens: completion.usage?.completion_tokens ?? 0,
    raw,
  };
}

async function runCase(tc: TestCase): Promise<RunResult> {
  const start = Date.now();
  let actual: Record<string, unknown>[] = [];
  let promptTokens = 0;
  let completionTokens = 0;
  let failures: string[] = [];
  try {
    const r = await classify(tc.input, tc.history);
    actual = r.actions;
    promptTokens = r.promptTokens;
    completionTokens = r.completionTokens;
  } catch (err) {
    failures.push(`Classifier threw: ${err instanceof Error ? err.message : String(err)}`);
  }
  const latencyMs = Date.now() - start;
  const cmp = compareActions(tc.expected, actual);
  failures.push(...cmp.failures);
  return {
    caseId: tc.id,
    category: tc.category,
    input: tc.input,
    expected: tc.expected,
    actual,
    passStrict: cmp.strict,
    passLoose: cmp.loose,
    failures,
    latencyMs,
    promptTokens,
    completionTokens,
  };
}

// GPT-4.1-nano pricing (cents per 1k tokens)
const NANO_INPUT_PER_1K = 0.01;
const NANO_OUTPUT_PER_1K = 0.04;

async function main() {
  const allCases: TestCase[] = [...financeCases, ...financeExtraCases, ...transferCases];

  let cases = allCases;
  if (FILTER) cases = cases.filter((c) => c.category === FILTER || c.tags?.includes(FILTER));
  if (ONLY_ID) cases = cases.filter((c) => c.id === ONLY_ID);
  if (SAMPLE) cases = cases.sort(() => Math.random() - 0.5).slice(0, parseInt(SAMPLE));

  console.log(`\n🤖 Bot Test Runner — Finanças`);
  console.log(`   User: Thiago (${TEST_USER_ID})`);
  console.log(`   Cases: ${cases.length}`);
  console.log(`   Concurrency: ${CONCURRENCY}`);
  console.log(`   Label: ${LABEL}\n`);

  // Warm up context
  console.log("🔥 Loading context...");
  await getCachedContext();
  console.log("✅ Context loaded.\n");

  const startedAt = new Date().toISOString();
  const results: RunResult[] = [];

  // Run with concurrency control
  let idx = 0;
  let done = 0;
  const total = cases.length;

  async function worker() {
    while (true) {
      const i = idx++;
      if (i >= cases.length) return;
      const tc = cases[i];
      const r = await runCase(tc);
      results[i] = r;
      done++;
      const tag = r.passStrict ? "✅" : r.passLoose ? "🟡" : "❌";
      const dur = `${r.latencyMs}ms`;
      console.log(`${tag} [${done}/${total}] ${tc.id} (${tc.category}) ${dur}: "${tc.input.slice(0, 50)}"`);
      if (!r.passStrict && r.failures.length > 0) {
        console.log(`   ↳ ${r.failures.slice(0, 2).join(" | ")}`);
      }
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));

  const endedAt = new Date().toISOString();

  // Summary
  const passStrict = results.filter((r) => r.passStrict).length;
  const passLoose = results.filter((r) => r.passLoose).length;

  const byCategory: RunSummary["byCategory"] = {};
  for (const r of results) {
    byCategory[r.category] = byCategory[r.category] || { total: 0, passStrict: 0, passLoose: 0 };
    byCategory[r.category].total++;
    if (r.passStrict) byCategory[r.category].passStrict++;
    if (r.passLoose) byCategory[r.category].passLoose++;
  }

  const byIntent: RunSummary["byIntent"] = {};
  for (const r of results) {
    for (const e of r.expected) {
      byIntent[e.type] = byIntent[e.type] || { expected: 0, matched: 0 };
      byIntent[e.type].expected++;
    }
    if (r.passLoose) {
      for (const e of r.expected) byIntent[e.type].matched++;
    }
  }

  const totalCostCents =
    results.reduce(
      (s, r) => s + (r.promptTokens / 1000) * NANO_INPUT_PER_1K + (r.completionTokens / 1000) * NANO_OUTPUT_PER_1K,
      0,
    );

  const sortedLatencies = results.map((r) => r.latencyMs).sort((a, b) => a - b);
  const p50Ms = sortedLatencies[Math.floor(sortedLatencies.length * 0.5)] || 0;
  const p95Ms = sortedLatencies[Math.floor(sortedLatencies.length * 0.95)] || 0;

  const summary: RunSummary = {
    startedAt,
    endedAt,
    totalCases: results.length,
    passStrict,
    passLoose,
    byCategory,
    byIntent,
    failures: results.filter((r) => !r.passStrict),
    totalCostCents,
    p50Ms,
    p95Ms,
  };

  console.log("\n──────────── RESULTADO ────────────");
  console.log(`Total:        ${results.length}`);
  console.log(`✅ Strict:    ${passStrict}/${results.length} (${((passStrict / results.length) * 100).toFixed(1)}%)`);
  console.log(`🟡 Loose:     ${passLoose}/${results.length} (${((passLoose / results.length) * 100).toFixed(1)}%)`);
  console.log(`💵 Cost:      $${(totalCostCents / 100).toFixed(4)}`);
  console.log(`⏱  p50/p95:   ${p50Ms}ms / ${p95Ms}ms`);
  console.log(`\n──────── POR CATEGORIA ────────`);
  const sortedCats = Object.entries(byCategory).sort((a, b) => a[1].passStrict / a[1].total - b[1].passStrict / b[1].total);
  for (const [cat, s] of sortedCats) {
    const pct = ((s.passStrict / s.total) * 100).toFixed(0);
    const bar = "█".repeat(Math.floor((s.passStrict / s.total) * 20)) + "░".repeat(20 - Math.floor((s.passStrict / s.total) * 20));
    console.log(`${cat.padEnd(28)} ${bar} ${pct}% (${s.passStrict}/${s.total})`);
  }

  // Save full report
  mkdirSync(resolve(__dirname, "runs"), { recursive: true });
  const ts = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const out = resolve(__dirname, "runs", `${LABEL}-${ts}.json`);
  writeFileSync(out, JSON.stringify(summary, null, 2));
  console.log(`\n📁 Full report: ${out}`);

  // Exit code: 0 only if 100% strict
  process.exit(passStrict === results.length ? 0 : 1);
}

main().catch((err) => {
  console.error("\n❌ Runner failed:", err);
  process.exit(2);
});
