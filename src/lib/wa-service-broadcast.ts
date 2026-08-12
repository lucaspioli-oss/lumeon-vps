import { prisma } from "@/lib/db";
import {
  getConnectionState,
  sendTextMessagePrimary,
  getWarmupAgeHours,
  isProactiveOutboundAllowed,
} from "@/lib/whatsapp";

// ─── Broadcast de aviso de serviço (drip humano anti-spam) ───────────────
// Envia o comunicado de recuperação do WhatsApp para usuários com número
// verificado e plano ativo. Regras anti-ban:
//   • gaps LONGOS e aleatórios (2-4 min) — cadência humana, sem padrão de bot;
//   • conteúdo variado (5 pt + 3 en/es) + nome → quase nenhuma msg sai igual;
//   • só o número principal (o que o usuário conhece), nunca pool;
//   • idempotente via NotificationLog.dedupeKey (re-disparo só pega pendentes);
//   • enquanto roda, o notification-engine SEGURA todo WhatsApp (push segue),
//     garantindo que o aviso seja a 1ª mensagem que cada usuário recebe.

const BROADCAST_ID = "wa_recovery_jul2026";
const CATEGORY = "service_notice";
// Cadência humana: 2 a 4 min entre destinatários (24 users ≈ 70-90 min).
// Teto propositalmente < 2h para o guard de validade do engine não expirar
// os lembretes que ficam represados durante o broadcast.
const GAP_MIN_MS = 2 * 60_000;
const GAP_MAX_MS = 4 * 60_000;
// Se a conexão cair no meio, espera até 10 min pela reconexão antes de parar.
const RECONNECT_WAIT_MS = 10 * 60_000;
const RECONNECT_POLL_MS = 30_000;
// Auto-disparo: só logo após reconectar (warm-up recente). Depois disso não
// dispara sozinho — evita enviar o aviso a usuários novos semanas depois.
const AUTO_BROADCAST_MAX_AGE_H = 48;
// "Respiro" após conectar antes do 1º aviso (número assenta; lembretes já ficam
// retidos porque state.running vira true imediatamente).
const SETTLE_MIN_MS = 3 * 60_000;
const SETTLE_MAX_MS = 8 * 60_000;

// Compositor de mensagens: cada texto é montado de 4 blocos (abertura → o que
// houve → resolução → desculpa), cada um com várias opções. Isso gera centenas
// de combinações → somado ao nome, cada usuário recebe um texto DIFERENTE, e o
// WhatsApp não casa hash de conteúdo repetido (principal sinal de spam).
type MessageParts = { open: string[]; what: string[]; fix: string[]; sorry: string[] };
const PARTS: Record<string, MessageParts> = {
  pt: {
    open: [
      "Oi{name}! Aqui é a equipe do Lumeon 💜",
      "Olá{name}, tudo bem? É o time do Lumeon.",
      "Oi{name}! Passando rápido, é o pessoal do Lumeon.",
      "E aí{name}? Aqui é a equipe do Lumeon.",
      "Fala{name}! Time do Lumeon por aqui.",
    ],
    what: [
      "Nosso WhatsApp passou por uma instabilidade nos últimos dias e alguns lembretes podem não ter chegado até você.",
      "Nos últimos dias nosso WhatsApp ficou instável e talvez alguns dos seus lembretes não tenham sido entregues.",
      "Tivemos uma instabilidade no WhatsApp por alguns dias e é possível que você tenha deixado de receber alguns avisos.",
      "Nosso WhatsApp ficou fora do ar por alguns dias e alguns lembretes seus podem ter falhado nesse período.",
    ],
    fix: [
      "Já está tudo normalizado e seus lembretes voltaram a funcionar por aqui.",
      "Já corrigimos e está tudo de volta ao normal.",
      "Isso já foi resolvido e tudo voltou a funcionar normalmente.",
      "Agora está tudo certo de novo e os lembretes seguem chegando.",
    ],
    sorry: [
      "Desculpa pelo transtorno! 💜",
      "Foi mal por qualquer transtorno! 🙏",
      "Nos desculpe pela inconveniência 💜",
      "Obrigado pela paciência! 🙏",
    ],
  },
  en: {
    open: [
      "Hi{name}! This is the Lumeon team 💜",
      "Hello{name}, hope you're well — it's the Lumeon team.",
      "Hey{name}! Quick note from the Lumeon team.",
      "Hi{name}! The Lumeon team here.",
    ],
    what: [
      "Our WhatsApp went through some instability over the past few days and some reminders may not have reached you.",
      "Over the past few days our WhatsApp was unstable and some of your reminders may not have been delivered.",
      "We had a WhatsApp outage for a few days and you may have missed some notifications.",
    ],
    fix: [
      "Everything is back to normal now and your reminders are up and running again.",
      "It's fixed and fully back to normal now.",
      "It's all sorted now and reminders are coming through again.",
    ],
    sorry: [
      "Sorry for the trouble! 💜",
      "Apologies for any inconvenience 🙏",
      "Thanks for your patience! 🙏",
    ],
  },
  es: {
    open: [
      "¡Hola{name}! Somos el equipo de Lumeon 💜",
      "Hola{name}, ¿todo bien? Somos el equipo de Lumeon.",
      "¡Hola{name}! Un aviso rápido del equipo de Lumeon.",
      "¡Hola{name}! El equipo de Lumeon por aquí.",
    ],
    what: [
      "Nuestro WhatsApp tuvo una inestabilidad en los últimos días y es posible que algunos recordatorios no te hayan llegado.",
      "En los últimos días nuestro WhatsApp estuvo inestable y quizás algunos de tus recordatorios no se entregaron.",
      "Tuvimos una falla en WhatsApp por unos días y puede que no hayas recibido algunos avisos.",
    ],
    fix: [
      "Ya está todo normalizado y tus recordatorios volvieron a funcionar.",
      "Ya lo corregimos y todo volvió a la normalidad.",
      "Ya está resuelto y los recordatorios vuelven a llegar con normalidad.",
    ],
    sorry: [
      "¡Disculpa las molestias! 💜",
      "Perdón por la inconveniencia 🙏",
      "¡Gracias por tu paciencia! 🙏",
    ],
  },
};

// FNV-1a: cada byte é misturado em TODOS os bits (via multiply), então o salt
// (sufixo) muda de fato o resultado do módulo — dá variação independente por
// bloco. O djb2 anterior punha o salt no prefixo e mal afetava os bits baixos,
// fazendo blocos diferentes caírem no mesmo índice (Ana e Bruno idênticos).
function userHash(userId: string, salt = ""): number {
  let hash = 2166136261;
  const key = userId + salt;
  for (let i = 0; i < key.length; i++) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function buildMessage(userId: string, name: string | null, locale: string | null): string {
  const lang = locale?.startsWith("en") ? "en" : locale?.startsWith("es") ? "es" : "pt";
  const p = PARTS[lang];
  // Cada bloco escolhido com um salt diferente → variação independente e
  // determinística por usuário (re-runs geram o MESMO texto = idempotente).
  const open = p.open[userHash(userId, "o") % p.open.length];
  const what = p.what[userHash(userId, "w") % p.what.length];
  const fix = p.fix[userHash(userId, "f") % p.fix.length];
  const sorry = p.sorry[userHash(userId, "s") % p.sorry.length];
  const firstName = name?.trim().split(/\s+/)[0];
  return `${open} ${what} ${fix} ${sorry}`.replace("{name}", firstName ? `, ${firstName}` : "");
}

interface BroadcastState {
  running: boolean;
  abort: boolean;
  startedAt: number | null;
  finishedAt: number | null;
  total: number;
  sent: number;
  failed: number;
  lastError: string | null;
  stopReason: string | null;
}

const g = globalThis as typeof globalThis & { __waServiceBroadcast?: BroadcastState };
if (!g.__waServiceBroadcast) {
  g.__waServiceBroadcast = {
    running: false,
    abort: false,
    startedAt: null,
    finishedAt: null,
    total: 0,
    sent: 0,
    failed: 0,
    lastError: null,
    stopReason: null,
  };
}
const state = g.__waServiceBroadcast;

/** True enquanto o aviso está sendo distribuído — o engine segura o WhatsApp. */
export function isServiceBroadcastRunning(): boolean {
  return state.running;
}

export function getServiceBroadcastState(): BroadcastState & { broadcastId: string } {
  return { broadcastId: BROADCAST_ID, ...state };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function getEligibleRecipients() {
  const settings = await prisma.settings.findMany({
    where: {
      whatsappOptIn: true,
      whatsappVerified: true,
      whatsappPhone: { not: null },
      user: { planStatus: { in: ["active", "trialing"] } },
    },
    select: {
      userId: true,
      whatsappPhone: true,
      user: { select: { name: true, locale: true } },
    },
  });

  // Remove quem já recebeu (idempotência entre re-runs/restarts)
  const dedupeKeys = settings.map((s) => `${CATEGORY}:${BROADCAST_ID}:${s.userId}`);
  const alreadySent = await prisma.notificationLog.findMany({
    where: { dedupeKey: { in: dedupeKeys }, status: "sent" },
    select: { dedupeKey: true },
  });
  const sentSet = new Set(alreadySent.map((l) => l.dedupeKey));
  const pending = settings.filter(
    (s) => !sentSet.has(`${CATEGORY}:${BROADCAST_ID}:${s.userId}`),
  );

  // Ordem embaralhada de forma determinística — evita padrão sequencial por id.
  return pending.sort((a, b) => userHash(a.userId) - userHash(b.userId));
}

export async function getPendingCount(): Promise<number> {
  return (await getEligibleRecipients()).length;
}

async function waitForConnection(): Promise<boolean> {
  const deadline = Date.now() + RECONNECT_WAIT_MS;
  while (Date.now() < deadline) {
    if (state.abort) return false;
    if (getConnectionState() === "open") return true;
    await sleep(RECONNECT_POLL_MS);
  }
  return false;
}

async function runBroadcast(settle: boolean) {
  const recipients = await getEligibleRecipients();
  state.total = recipients.length;
  console.log(`[wa-broadcast] Starting "${BROADCAST_ID}": ${recipients.length} recipient(s)`);

  // Respiro inicial: número recém-reconectado fica quieto alguns minutos antes
  // do 1º aviso. Os lembretes já estão retidos (running=true), então nada mais
  // sai pelo WhatsApp nesse intervalo.
  if (settle && recipients.length > 0) {
    const settleMs = SETTLE_MIN_MS + Math.random() * (SETTLE_MAX_MS - SETTLE_MIN_MS);
    console.log(`[wa-broadcast] Settle ${Math.round(settleMs / 60_000)}min before first send.`);
    await sleep(settleMs);
    if (state.abort) {
      state.running = false;
      state.finishedAt = Date.now();
      state.stopReason = "aborted_manually";
      return;
    }
  }

  for (const recipient of recipients) {
    if (state.abort) {
      state.stopReason = "aborted_manually";
      break;
    }
    if (getConnectionState() !== "open") {
      console.log("[wa-broadcast] Connection lost. Waiting for reconnect...");
      const reconnected = await waitForConnection();
      if (!reconnected) {
        state.stopReason = state.abort ? "aborted_manually" : "connection_lost";
        console.log(`[wa-broadcast] Stopping (${state.stopReason}). Re-trigger to resume pending.`);
        break;
      }
    }

    const dedupeKey = `${CATEGORY}:${BROADCAST_ID}:${recipient.userId}`;
    const body = buildMessage(
      recipient.userId,
      recipient.user?.name ?? null,
      recipient.user?.locale ?? null,
    );

    try {
      const result = await sendTextMessagePrimary(recipient.whatsappPhone!, body);
      await prisma.notificationLog.upsert({
        where: { dedupeKey },
        create: {
          userId: recipient.userId,
          category: CATEGORY,
          title: "Aviso de serviço — WhatsApp restabelecido",
          body,
          dedupeKey,
          waMessageId: result.key?.id,
          status: "sent",
          sentAt: new Date(),
        },
        update: { status: "sent", waMessageId: result.key?.id, sentAt: new Date(), errorMessage: null },
      });
      state.sent++;
      console.log(`[wa-broadcast] Sent ${state.sent}/${state.total}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      state.failed++;
      state.lastError = msg;
      console.error(`[wa-broadcast] Failed for user ${recipient.userId}:`, msg);
      try {
        await prisma.notificationLog.upsert({
          where: { dedupeKey },
          create: {
            userId: recipient.userId,
            category: CATEGORY,
            title: "Aviso de serviço — WhatsApp restabelecido",
            body,
            dedupeKey,
            status: "failed",
            errorMessage: msg,
          },
          update: { status: "failed", errorMessage: msg },
        });
      } catch {}
    }

    // Drip: gap longo e aleatório (2-4 min) — cadência humana, nunca rajada.
    const gap = GAP_MIN_MS + Math.random() * (GAP_MAX_MS - GAP_MIN_MS);
    await sleep(gap);
  }

  state.running = false;
  state.finishedAt = Date.now();
  if (!state.stopReason) state.stopReason = "completed";
  console.log(
    `[wa-broadcast] Finished (${state.stopReason}): sent=${state.sent} failed=${state.failed} of ${state.total}`,
  );
}

/** Inicia o broadcast em background. Retorna erro se já rodando ou WA offline. */
export function startServiceBroadcast(opts: { settle?: boolean } = {}): { started: boolean; error?: string } {
  if (state.running) return { started: false, error: "already_running" };
  if (getConnectionState() !== "open") return { started: false, error: "whatsapp_not_connected" };
  // Falha cedo e explícito: sem isso o broadcast "rodaria" gastando minutos de
  // drip só para tomar bloqueio mensagem a mensagem no gate de envio.
  if (!isProactiveOutboundAllowed())
    return { started: false, error: "outbound_blocked_by_policy" };

  state.running = true;
  state.abort = false;
  state.startedAt = Date.now();
  state.finishedAt = null;
  state.total = 0;
  state.sent = 0;
  state.failed = 0;
  state.lastError = null;
  state.stopReason = null;

  // Fire-and-forget: o drip roda em background no processo do servidor.
  runBroadcast(opts.settle === true).catch((err) => {
    state.running = false;
    state.stopReason = "crashed";
    state.lastError = err instanceof Error ? err.message : String(err);
    console.error("[wa-broadcast] Crashed:", err);
  });

  return { started: true };
}

/**
 * Auto-dispara o aviso de recuperação logo após uma reconexão (com respiro
 * inicial). Idempotente: só roda se o warm-up é recente, se há pendentes e se
 * não está rodando. Chamado pelo handler de "connection open" do WhatsApp.
 */
export function maybeAutoStartRecoveryBroadcast(): void {
  const age = getWarmupAgeHours();
  if (age === null || age > AUTO_BROADCAST_MAX_AGE_H) return;
  if (state.running) return;
  getPendingCount()
    .then((pending) => {
      if (pending > 0 && !state.running) {
        const r = startServiceBroadcast({ settle: true });
        console.log(`[wa-broadcast] Auto-start on connect: ${JSON.stringify(r)} (${pending} pending)`);
      }
    })
    .catch((err) => console.error("[wa-broadcast] Auto-start check failed:", err));
}

export function stopServiceBroadcast(): void {
  state.abort = true;
}
