import { test } from "node:test";
import assert from "node:assert/strict";
import {
  decideAlertAction,
  isInQuietHours,
  offsetLabel,
  buildAlertMessage,
} from "./activity-alerts-core";

// 2026-06-02T06:00:00Z == 03:00 BRT (dentro de uma janela noturna 22:00–07:00).
const NIGHT = new Date("2026-06-02T06:00:00Z");
// 2026-06-02T12:00:00Z == 09:00 BRT (fora da janela noturna).
const MORNING = new Date("2026-06-02T12:00:00Z");

test("offsetLabel: mapeia os offsets aceitos e cai no default", () => {
  assert.equal(offsetLabel(60), "1 hora");
  assert.equal(offsetLabel(300), "5 horas");
  assert.equal(offsetLabel(1440), "1 dia");
  assert.equal(offsetLabel(10080), "1 semana");
  assert.equal(offsetLabel(999), "em breve");
});

test("decideAlertAction: sem prazo → suppress (não dispara alerta sem dueDate)", () => {
  assert.equal(
    decideAlertAction({ dueDate: null, now: MORNING, inQuietHours: false }),
    "suppress",
  );
});

test("decideAlertAction: prazo já passado → suppress (não spammar atrasado)", () => {
  const past = new Date(MORNING.getTime() - 60_000);
  assert.equal(
    decideAlertAction({ dueDate: past, now: MORNING, inQuietHours: false }),
    "suppress",
  );
  // limite: dueDate == now também suprime
  assert.equal(
    decideAlertAction({ dueDate: new Date(MORNING), now: MORNING, inQuietHours: false }),
    "suppress",
  );
});

test("decideAlertAction: prazo futuro + quiet hours → defer", () => {
  const future = new Date(MORNING.getTime() + 3_600_000);
  assert.equal(
    decideAlertAction({ dueDate: future, now: MORNING, inQuietHours: true }),
    "defer",
  );
});

test("decideAlertAction: prazo futuro + fora da janela → send", () => {
  const future = new Date(MORNING.getTime() + 3_600_000);
  assert.equal(
    decideAlertAction({ dueDate: future, now: MORNING, inQuietHours: false }),
    "send",
  );
});

test("isInQuietHours: sem configuração → false", () => {
  assert.equal(isInQuietHours(null, null, NIGHT), false);
  assert.equal(isInQuietHours("22:00", null, NIGHT), false);
  assert.equal(isInQuietHours(undefined, "07:00", NIGHT), false);
});

test("isInQuietHours: janela overnight (22:00–07:00)", () => {
  assert.equal(isInQuietHours("22:00", "07:00", NIGHT), true, "03:00 BRT está dentro");
  assert.equal(isInQuietHours("22:00", "07:00", MORNING), false, "09:00 BRT está fora");
});

test("isInQuietHours: janela no mesmo dia (09:00–18:00)", () => {
  assert.equal(isInQuietHours("09:00", "18:00", MORNING), true, "09:00 BRT == início, dentro");
  assert.equal(isInQuietHours("09:00", "18:00", NIGHT), false, "03:00 BRT fora");
});

test("isInQuietHours: horário malformado → false (não bloqueia por engano)", () => {
  assert.equal(isInQuietHours("25:00", "07:00", NIGHT), false);
  assert.equal(isInQuietHours("abc", "07:00", NIGHT), false);
});

test("buildAlertMessage: título = disciplina, corpo com label, data string", () => {
  const msg = buildAlertMessage({
    subject: "CALC-1",
    activityTitle: "Lista 3",
    moodleUrl: "https://moodle.example/mod/assign/view.php?id=42",
    activityId: "act_123",
    offsetMinutes: 1440,
  });
  assert.equal(msg.title, "CALC-1");
  assert.equal(msg.body, "Lista 3 vence em 1 dia");
  assert.equal(msg.data.kind, "moodle_activity_alert");
  assert.equal(msg.data.activityId, "act_123");
  assert.equal(msg.data.url, "https://moodle.example/mod/assign/view.php?id=42");
});

test("buildAlertMessage: moodleUrl null → url vira string vazia (FCM data)", () => {
  const msg = buildAlertMessage({
    subject: "FIS-2",
    activityTitle: "Prova 1",
    moodleUrl: null,
    activityId: "act_9",
    offsetMinutes: 60,
  });
  assert.equal(msg.body, "Prova 1 vence em 1 hora");
  assert.equal(msg.data.url, "");
});

test("buildAlertMessage: eventKind=exam → 'é em' (prova da ementa não 'vence')", () => {
  const msg = buildAlertMessage({
    subject: "PMI3339",
    activityTitle: "Prova oral",
    moodleUrl: null,
    activityId: "sched_42",
    offsetMinutes: 1440,
    eventKind: "exam",
  });
  assert.equal(msg.body, "Prova oral é em 1 dia");
  assert.equal(msg.data.activityId, "sched_42");
});
