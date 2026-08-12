import { test } from "node:test";
import assert from "node:assert/strict";
import { getEffectivePlan, isPlanActive, LIFETIME_EXPIRES_AT, type EffectivePlanInput } from "./effective-plan";

const NOW = new Date("2026-08-07T12:00:00.000Z");
const FUTURO = new Date("2026-09-03T12:00:00.000Z");
const PASSADO = new Date("2026-07-03T12:00:00.000Z");

function input(over: Partial<EffectivePlanInput> = {}): EffectivePlanInput {
  return {
    plan: null,
    planStatus: null,
    planExpiresAt: null,
    iapPlan: null,
    iapPlanStatus: null,
    iapPlanExpiresAt: null,
    iapGracePeriodExpiresAt: null,
    iapEnvironment: null,
    ...over,
  };
}

// ---------------------------------------------------------------------------
// Regra nova (07/08/2026): sem data de expiração não há acesso.
// ---------------------------------------------------------------------------

test("Stripe active SEM planExpiresAt → NÃO concede acesso", () => {
  const e = getEffectivePlan(input({ plan: "monthly", planStatus: "active" }), NOW);
  assert.equal(isPlanActive(e), false);
  assert.equal(e.status, "expired");
});

test("Stripe trialing SEM planExpiresAt → NÃO concede acesso", () => {
  const e = getEffectivePlan(input({ plan: "monthly", planStatus: "trialing" }), NOW);
  assert.equal(isPlanActive(e), false);
});

test("Stripe active com data futura → concede acesso", () => {
  const e = getEffectivePlan(
    input({ plan: "monthly", planStatus: "active", planExpiresAt: FUTURO }),
    NOW
  );
  assert.equal(isPlanActive(e), true);
  assert.equal(e.source, "stripe");
});

test("Stripe active com data vencida → expired", () => {
  const e = getEffectivePlan(
    input({ plan: "monthly", planStatus: "active", planExpiresAt: PASSADO }),
    NOW
  );
  assert.equal(isPlanActive(e), false);
  assert.equal(e.status, "expired");
});

test("LIFETIME_EXPIRES_AT concede acesso (cortesia sem prazo, mas explícita)", () => {
  const e = getEffectivePlan(
    input({ plan: "courtesy", planStatus: "active", planExpiresAt: LIFETIME_EXPIRES_AT }),
    NOW
  );
  assert.equal(isPlanActive(e), true);
});

test("status terminal real é preservado (past_due não vira expired)", () => {
  const e = getEffectivePlan(
    input({ plan: "monthly", planStatus: "past_due", planExpiresAt: PASSADO }),
    NOW
  );
  assert.equal(e.status, "past_due");
  assert.equal(isPlanActive(e), false);
});

// ---------------------------------------------------------------------------
// Regra nova: recibo Sandbox não vale dinheiro real.
// ---------------------------------------------------------------------------

test("IAP active em Sandbox → NÃO concede acesso em produção", () => {
  const anterior = process.env.APPLE_IAP_ENVIRONMENT;
  process.env.APPLE_IAP_ENVIRONMENT = "production";
  const e = getEffectivePlan(
    input({
      iapPlan: "monthly",
      iapPlanStatus: "active",
      iapPlanExpiresAt: FUTURO,
      iapEnvironment: "Sandbox",
    }),
    NOW
  );
  assert.equal(isPlanActive(e), false);
  process.env.APPLE_IAP_ENVIRONMENT = anterior;
});

test("IAP active em Production → concede acesso", () => {
  const e = getEffectivePlan(
    input({
      iapPlan: "monthly",
      iapPlanStatus: "active",
      iapPlanExpiresAt: FUTURO,
      iapEnvironment: "Production",
    }),
    NOW
  );
  assert.equal(isPlanActive(e), true);
  assert.equal(e.source, "iap");
});

test("IAP Sandbox é aceito quando o servidor está em sandbox (dev/QA)", () => {
  const anterior = process.env.APPLE_IAP_ENVIRONMENT;
  process.env.APPLE_IAP_ENVIRONMENT = "sandbox";
  const e = getEffectivePlan(
    input({
      iapPlan: "monthly",
      iapPlanStatus: "active",
      iapPlanExpiresAt: FUTURO,
      iapEnvironment: "Sandbox",
    }),
    NOW
  );
  assert.equal(isPlanActive(e), true);
  process.env.APPLE_IAP_ENVIRONMENT = anterior;
});

test("iapEnvironment ausente assume Production (chamadores antigos)", () => {
  const e = getEffectivePlan(
    input({ iapPlan: "monthly", iapPlanStatus: "active", iapPlanExpiresAt: FUTURO }),
    NOW
  );
  assert.equal(isPlanActive(e), true);
});

test("IAP in_grace dentro da janela → mantém acesso", () => {
  const e = getEffectivePlan(
    input({
      iapPlan: "monthly",
      iapPlanStatus: "in_grace",
      iapPlanExpiresAt: PASSADO,
      iapGracePeriodExpiresAt: FUTURO,
      iapEnvironment: "Production",
    }),
    NOW
  );
  assert.equal(isPlanActive(e), true);
});

// ---------------------------------------------------------------------------
// Reconciliação Stripe ⊕ IAP (comportamento preservado).
// ---------------------------------------------------------------------------

test("ambos ativos → vence quem expira mais tarde", () => {
  const maisTarde = new Date("2026-12-01T00:00:00.000Z");
  const e = getEffectivePlan(
    input({
      plan: "monthly",
      planStatus: "active",
      planExpiresAt: FUTURO,
      iapPlan: "annual",
      iapPlanStatus: "active",
      iapPlanExpiresAt: maisTarde,
      iapEnvironment: "Production",
    }),
    NOW
  );
  assert.equal(e.source, "iap");
  assert.equal(e.plan, "annual");
});

test("sem nenhum histórico → source none", () => {
  const e = getEffectivePlan(input(), NOW);
  assert.equal(e.source, "none");
  assert.equal(e.status, null);
  assert.equal(isPlanActive(e), false);
});
