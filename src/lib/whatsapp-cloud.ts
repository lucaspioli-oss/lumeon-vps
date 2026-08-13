/**
 * Transporte WhatsApp — Meta Cloud API (oficial). ESTACIONADO (6/ago/2026):
 * a migração para a Cloud API não foi concluída (account review da WABA
 * pendente na Meta) e o transporte ativo voltou a ser o Baileys em
 * `src/lib/whatsapp.ts` (modo replies-only, só comandos). Este módulo é
 * consumido apenas por /api/whatsapp/webhook (inerte até assinar o webhook
 * no painel da Meta). Para migrar de volta: este arquivo vira whatsapp.ts,
 * restaurando também instrumentation.ts e verify-phone (ver
 * .migration-backup-20260731 e docs/whatsapp-cloud-api.md).
 *
 * HISTÓRICO: até jul/2026 este módulo era um cliente Baileys (não-oficial).
 * O número foi banido em 5/jul e 24/jul/2026 — o gatilho não era volume
 * (~100 msgs/dia), era o PADRÃO: notificação em massa unidirecional (92% dos
 * destinatários nunca respondiam) por cliente não-oficial. A migração para a
 * Cloud API elimina a classe inteira de problema: QR/sessão/ban/warm-up/pool
 * deixam de existir; em troca, valem as regras da Meta:
 *
 *   • RESPOSTA (janela de 24h após a última msg do usuário): texto livre, grátis.
 *   • FORA da janela: só template aprovado (erro 131047 se tentar texto livre).
 *
 * A política de outbound (reply/operational/proactive + WHATSAPP_OUTBOUND_MODE)
 * é MANTIDA: ela continua sendo o mapa exato do que a Meta permite — replies
 * sempre passam; proativo só deve ser liberado quando houver templates
 * aprovados (fase 2).
 *
 * A interface exportada é a MESMA do módulo Baileys — os consumidores
 * (notification-engine, bot, rotas admin, user-channels, broadcast) não mudam.
 * O bot continua recebendo mensagens no shape proto.IWebMessageInfo: o webhook
 * (/api/whatsapp/webhook) converte o payload da Cloud API para esse formato
 * via mapCloudMessageToBaileys().
 *
 * Env obrigatórias:
 *   WHATSAPP_CLOUD_TOKEN      — token (temporário em dev; system user em prod)
 *   WHATSAPP_PHONE_NUMBER_ID  — id do número (teste ou produção)
 * Env do webhook:
 *   WHATSAPP_WEBHOOK_VERIFY_TOKEN — string escolhida por nós (handshake GET)
 *   WHATSAPP_APP_SECRET           — App Secret (valida assinatura dos POSTs)
 * Opcionais:
 *   WHATSAPP_GRAPH_VERSION    — default v23.0
 *   WHATSAPP_OUTBOUND_MODE    — all | replies-only (default) | off
 */
import type { proto } from "@whiskeysockets/baileys";
import crypto from "crypto";
import { incrementCounter, recordLatency } from "@/lib/metrics";

const GRAPH_VERSION = process.env.WHATSAPP_GRAPH_VERSION || "v23.0";
const GRAPH_BASE = `https://graph.facebook.com/${GRAPH_VERSION}`;

function cloudToken(): string {
  return (process.env.WHATSAPP_CLOUD_TOKEN || "").trim();
}

function phoneNumberId(): string {
  return (process.env.WHATSAPP_PHONE_NUMBER_ID || "").trim();
}

export function isCloudConfigured(): boolean {
  return cloudToken().length > 0 && phoneNumberId().length > 0;
}

// ── Política de envio ────────────────────────────────────────────────────────
//
//   all          — libera tudo (exige templates aprovados p/ fora da janela 24h)
//   replies-only — só respostas ao usuário + operacional pontual (DEFAULT)
//   off          — silêncio total no WhatsApp
//
// O default é o modo restrito de propósito: se a env não propagar para um slot
// do blue/green, o comportamento seguro é o que prevalece.
export type OutboundMode = "all" | "replies-only" | "off";

/**
 * - `reply`       resposta a uma mensagem que o usuário mandou (bot de comandos)
 * - `operational` disparo pontual pedido pelo próprio usuário (código de
 *                 verificação, resposta de ticket) ou alerta interno ao admin
 * - `proactive`   lembrete/notificação/broadcast que o usuário não pediu agora
 */
export type OutboundKind = "reply" | "operational" | "proactive";

export function getOutboundMode(): OutboundMode {
  const raw = (process.env.WHATSAPP_OUTBOUND_MODE || "").trim().toLowerCase();
  if (raw === "all" || raw === "off") return raw;
  return "replies-only";
}

/** Erro tipado — deixa o call site distinguir política de falha real de envio. */
export class WhatsAppOutboundBlockedError extends Error {
  readonly kind: OutboundKind;
  readonly mode: OutboundMode;
  constructor(kind: OutboundKind, mode: OutboundMode) {
    super(`WhatsApp outbound bloqueado (kind=${kind}, mode=${mode})`);
    this.name = "WhatsAppOutboundBlockedError";
    this.kind = kind;
    this.mode = mode;
  }
}

export function isOutboundAllowed(kind: OutboundKind): boolean {
  const mode = getOutboundMode();
  if (mode === "off") return false;
  if (mode === "all") return true;
  return kind !== "proactive"; // replies-only
}

/** Atalho de leitura para quem só quer saber se pode disparar proativo. */
export function isProactiveOutboundAllowed(): boolean {
  return isOutboundAllowed("proactive");
}

// ── Estado (globalThis: sobrevive a HMR/Turbopack, igual ao módulo antigo) ───
interface WhatsAppCloudGlobal {
  adminDisabled: boolean;
  connectedNumber: string | null;
  connectedName: string | null;
  messageHandler: ((msg: proto.IWebMessageInfo, jid: string) => void) | null;
}

const g = globalThis as typeof globalThis & { __whatsappCloud?: WhatsAppCloudGlobal };
if (!g.__whatsappCloud) {
  g.__whatsappCloud = {
    adminDisabled: false,
    connectedNumber: null,
    connectedName: null,
    messageHandler: null,
  };
}
const wa = g.__whatsappCloud;

export function getConnectionState(): "disconnected" | "connecting" | "open" {
  if (wa.adminDisabled) return "disconnected";
  return isCloudConfigured() ? "open" : "disconnected";
}

/** Cloud API não tem QR — mantido por compatibilidade com o painel admin. */
export function getLatestQR(): string | null {
  return null;
}

export function getConnectedInfo() {
  return { number: wa.connectedNumber, name: wa.connectedName };
}

/**
 * Compat: no transporte Baileys o handler era plugado no socket. Na Cloud API
 * o inbound chega pelo webhook, que chama o bot diretamente. Mantido para não
 * quebrar chamadas antigas.
 */
export function setMessageHandler(handler: (msg: proto.IWebMessageInfo, jid: string) => void) {
  wa.messageHandler = handler;
}

/**
 * "Conectar" na Cloud API = validar env e buscar os metadados do número
 * (nome verificado, display number, quality). Sempre retorna null (não há
 * socket) — assinatura mantida por compatibilidade.
 */
export async function connectWhatsApp(_force = false): Promise<null> {
  wa.adminDisabled = false;
  if (!isCloudConfigured()) {
    console.log(
      "[whatsapp] Cloud API não configurada (defina WHATSAPP_CLOUD_TOKEN e WHATSAPP_PHONE_NUMBER_ID)."
    );
    return null;
  }
  try {
    const info = (await graphRequest(
      `/${phoneNumberId()}?fields=display_phone_number,verified_name,quality_rating`
    )) as { display_phone_number?: string; verified_name?: string; quality_rating?: string };
    wa.connectedNumber = (info.display_phone_number || "").replace(/[^\d+]/g, "") || null;
    wa.connectedName = info.verified_name || null;
    console.log(
      `[whatsapp] Cloud API pronta: ${wa.connectedNumber} (${wa.connectedName ?? "sem nome"}) quality=${info.quality_rating ?? "?"}`
    );
  } catch (err) {
    console.error("[whatsapp] Falha ao consultar o número na Cloud API:", err);
  }
  return null;
}

/** Kill-switch do painel admin: bloqueia envios até connectWhatsApp() religar. */
export async function disconnectWhatsApp() {
  wa.adminDisabled = true;
  wa.connectedNumber = null;
  wa.connectedName = null;
  console.log("[whatsapp] Cloud API desativada pelo admin (kill-switch em memória).");
}

// ── HTTP ─────────────────────────────────────────────────────────────────────

export class CloudApiError extends Error {
  readonly code: number | null;
  readonly subcode: number | null;
  readonly details: string | null;
  readonly httpStatus: number;
  constructor(message: string, httpStatus: number, code: number | null, subcode: number | null, details: string | null) {
    super(message);
    this.name = "CloudApiError";
    this.httpStatus = httpStatus;
    this.code = code;
    this.subcode = subcode;
    this.details = details;
  }
}

async function graphRequest(
  path: string,
  init?: { method?: string; body?: string }
): Promise<unknown> {
  const res = await fetch(`${GRAPH_BASE}${path}`, {
    method: init?.method ?? "GET",
    body: init?.body,
    headers: {
      Authorization: `Bearer ${cloudToken()}`,
      "Content-Type": "application/json",
    },
  });
  if (!res.ok) {
    let code: number | null = null;
    let subcode: number | null = null;
    let details: string | null = null;
    let message = `Cloud API HTTP ${res.status}`;
    try {
      const body = (await res.json()) as {
        error?: { message?: string; code?: number; error_subcode?: number; error_data?: { details?: string } };
      };
      if (body.error) {
        message = body.error.message || message;
        code = body.error.code ?? null;
        subcode = body.error.error_subcode ?? null;
        details = body.error.error_data?.details ?? null;
      }
    } catch {}
    // 131047 = fora da janela de 24h (re-engagement): precisa de template.
    if (code === 131047) {
      message += " — destinatário fora da janela de 24h; use template aprovado (fase 2).";
    }
    throw new CloudApiError(message, res.status, code, subcode, details);
  }
  return res.json();
}

// ── Envio ────────────────────────────────────────────────────────────────────

export interface SendResult {
  key: { id?: string };
  /** wa_id canônico do destinatário (resolve o "9º dígito" BR sozinho). */
  waId?: string;
}

function toDigits(phone: string): string {
  return phone.replace(/[^\d]/g, "");
}

interface CloudSendResponse {
  messages?: Array<{ id?: string }>;
  contacts?: Array<{ input?: string; wa_id?: string }>;
}

async function sendCloudText(
  phone: string,
  text: string,
  kind: OutboundKind,
  sendStart: number
): Promise<SendResult> {
  if (!isOutboundAllowed(kind)) {
    incrementCounter("whatsapp_messages_blocked_total");
    throw new WhatsAppOutboundBlockedError(kind, getOutboundMode());
  }
  if (getConnectionState() !== "open") {
    incrementCounter("whatsapp_messages_failed_total");
    throw new Error("WhatsApp not connected");
  }

  try {
    const res = (await graphRequest(`/${phoneNumberId()}/messages`, {
      method: "POST",
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: toDigits(phone),
        type: "text",
        text: { body: text, preview_url: false },
      }),
    })) as CloudSendResponse;

    incrementCounter("whatsapp_messages_sent_total");
    recordLatency("whatsapp_send_latency_ms", performance.now() - sendStart);
    const id = res.messages?.[0]?.id;
    const waId = res.contacts?.[0]?.wa_id;
    console.log(`[whatsapp] Sent to ${toDigits(phone)} (kind=${kind}) msgId=${id ?? "?"}`);
    return { key: { id }, waId };
  } catch (err) {
    incrementCounter("whatsapp_messages_failed_total");
    throw err;
  }
}

export async function sendTextMessage(
  phone: string,
  text: string,
  opts: { kind?: OutboundKind } = {}
): Promise<SendResult> {
  // Default `proactive`: qualquer call site novo que esqueça de se declarar cai
  // no lado seguro do gate em vez de virar mais uma mensagem não solicitada.
  return sendCloudText(phone, text, opts.kind ?? "proactive", performance.now());
}

/**
 * Compat: no Baileys existia pool de números e este era o bypass "só o número
 * principal". Na Cloud API há um único número — é sempre o principal.
 */
export async function sendTextMessagePrimary(
  phone: string,
  text: string,
  opts: { kind?: OutboundKind; sendStart?: number } = {}
): Promise<SendResult> {
  return sendCloudText(phone, text, opts.kind ?? "proactive", opts.sendStart ?? performance.now());
}

/**
 * Caminho de RESPOSTA do bot (mensagem que o usuário provocou). Continua ativo
 * no modo replies-only — é justamente o uso que queremos preservar. Na Cloud
 * API respostas dentro da janela de 24h são texto livre e gratuitas.
 */
export async function sendMessageToJid(jid: string, text: string): Promise<SendResult> {
  const phone = jid.split("@")[0];
  console.log(`[whatsapp] Sending to ${phone}: "${text.substring(0, 50)}..."`);
  return sendCloudText(phone, text, "reply", performance.now());
}

/**
 * Envio de template (obrigatório fora da janela de 24h). Fase 2: criar os
 * templates no WhatsApp Manager e usar isto no notification-engine/OTP.
 */
export async function sendTemplateMessage(
  phone: string,
  templateName: string,
  opts: { languageCode?: string; bodyParams?: string[]; kind?: OutboundKind } = {}
): Promise<SendResult> {
  const kind = opts.kind ?? "operational";
  if (!isOutboundAllowed(kind)) {
    incrementCounter("whatsapp_messages_blocked_total");
    throw new WhatsAppOutboundBlockedError(kind, getOutboundMode());
  }
  if (getConnectionState() !== "open") {
    incrementCounter("whatsapp_messages_failed_total");
    throw new Error("WhatsApp not connected");
  }
  const sendStart = performance.now();
  const bodyParams = opts.bodyParams ?? [];
  try {
    const res = (await graphRequest(`/${phoneNumberId()}/messages`, {
      method: "POST",
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: toDigits(phone),
        type: "template",
        template: {
          name: templateName,
          language: { code: opts.languageCode ?? "pt_BR" },
          ...(bodyParams.length > 0 && {
            components: [
              {
                type: "body",
                parameters: bodyParams.map((p) => ({ type: "text", text: p })),
              },
            ],
          }),
        },
      }),
    })) as CloudSendResponse;
    incrementCounter("whatsapp_messages_sent_total");
    recordLatency("whatsapp_send_latency_ms", performance.now() - sendStart);
    return { key: { id: res.messages?.[0]?.id }, waId: res.contacts?.[0]?.wa_id };
  } catch (err) {
    incrementCounter("whatsapp_messages_failed_total");
    throw err;
  }
}

// ── Mídia ────────────────────────────────────────────────────────────────────
//
// O webhook guarda o media_id da Cloud API dentro do campo `url` da mensagem
// (formato "cloud:<media_id>") para manter o shape proto.IWebMessageInfo que o
// bot já consome. Download em 2 passos: GET /<media_id> → URL efêmera → GET.

const CLOUD_MEDIA_PREFIX = "cloud:";

export async function downloadMedia(mediaId: string): Promise<Buffer> {
  const meta = (await graphRequest(`/${mediaId}`)) as { url?: string };
  if (!meta.url) throw new Error(`Cloud API não retornou URL para media ${mediaId}`);
  const res = await fetch(meta.url, {
    headers: { Authorization: `Bearer ${cloudToken()}` },
  });
  if (!res.ok) throw new Error(`Falha ao baixar media ${mediaId}: HTTP ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

function mediaIdFromUrl(url: string | null | undefined, kind: string): string {
  if (!url || !url.startsWith(CLOUD_MEDIA_PREFIX)) {
    throw new Error(`Mensagem de ${kind} sem media_id da Cloud API`);
  }
  return url.slice(CLOUD_MEDIA_PREFIX.length);
}

export async function downloadAudio(msg: proto.IWebMessageInfo): Promise<Buffer> {
  return downloadMedia(mediaIdFromUrl(msg.message?.audioMessage?.url, "áudio"));
}

export async function downloadImage(msg: proto.IWebMessageInfo): Promise<Buffer> {
  return downloadMedia(mediaIdFromUrl(msg.message?.imageMessage?.url, "imagem"));
}

// ── Utilidades de telefone ──────────────────────────────────────────────────

export function isValidE164(phone: string): boolean {
  return /^\+[1-9]\d{10,14}$/.test(phone);
}

export function normalizePhone(phone: string): string {
  let cleaned = phone.replace(/[\s\-()]/g, "");
  if (!cleaned.startsWith("+")) cleaned = `+${cleaned}`;
  return cleaned;
}

/**
 * Número do NEGÓCIO (o nosso) em E.164 só-dígitos, para montar links wa.me.
 *
 * Ordem: env `WHATSAPP_BUSINESS_NUMBER` → cache do connectWhatsApp() → Graph
 * API (uma vez, cacheada em memória junto com o resto do estado do módulo).
 * Nunca lança: quem chama quer um link de vínculo, não um 500 por env ausente.
 */
export async function getBusinessNumber(): Promise<string | null> {
  const fromEnv = toDigits(process.env.WHATSAPP_BUSINESS_NUMBER || "");
  if (fromEnv) return fromEnv;

  if (wa.connectedNumber) return toDigits(wa.connectedNumber);
  if (!isCloudConfigured()) return null;

  try {
    const info = (await graphRequest(
      `/${phoneNumberId()}?fields=display_phone_number`
    )) as { display_phone_number?: string };
    const digits = toDigits(info.display_phone_number || "");
    if (!digits) return null;
    wa.connectedNumber = `+${digits}`;
    return digits;
  } catch (err) {
    console.error("[whatsapp] Falha ao descobrir o número do negócio:", err);
    return null;
  }
}

/**
 * Compat: no Baileys era preciso consultar onWhatsApp() para o "9º dígito" BR.
 * A Cloud API resolve sozinha — o wa_id canônico volta na resposta de envio
 * (SendResult.waId). Mantido como passthrough para não quebrar call sites.
 */
export async function resolveBrazilianPhone(
  phone: string
): Promise<{ phoneToSave: string; phonesToSend: string[] }> {
  return { phoneToSave: phone, phonesToSend: [phone] };
}

/**
 * Compat: warm-up era coisa de número não-oficial recém-pareado. Na Cloud API
 * não existe rampa — null = "sem warm-up", que desliga a janela de silêncio do
 * notification-engine e o auto-broadcast de recuperação.
 */
export function getWarmupAgeHours(): number | null {
  return null;
}

// ── Webhook (usado por /api/whatsapp/webhook) ───────────────────────────────

export function getWebhookVerifyToken(): string {
  return (process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN || "").trim();
}

/**
 * Valida a assinatura X-Hub-Signature-256 do POST da Meta (HMAC-SHA256 do body
 * cru com o App Secret). Sem WHATSAPP_APP_SECRET configurado, aceita e avisa.
 */
export function verifyWebhookSignature(rawBody: string, signatureHeader: string | null): boolean {
  const secret = (process.env.WHATSAPP_APP_SECRET || "").trim();
  if (!secret) {
    console.warn("[whatsapp] WHATSAPP_APP_SECRET ausente — webhook SEM validação de assinatura.");
    return true;
  }
  if (!signatureHeader || !signatureHeader.startsWith("sha256=")) return false;
  const expected = crypto.createHmac("sha256", secret).update(rawBody, "utf8").digest("hex");
  const received = signatureHeader.slice("sha256=".length);
  const a = Buffer.from(expected, "hex");
  const b = Buffer.from(received, "hex");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/** Subconjunto do payload de mensagem inbound da Cloud API que consumimos. */
export interface CloudInboundMessage {
  id: string;
  from: string;
  timestamp?: string;
  type: string;
  text?: { body?: string };
  button?: { text?: string; payload?: string };
  interactive?: {
    type?: string;
    button_reply?: { id?: string; title?: string };
    list_reply?: { id?: string; title?: string };
  };
  audio?: { id?: string; mime_type?: string; voice?: boolean };
  image?: { id?: string; mime_type?: string; caption?: string };
  /** Reaction a uma mensagem (emoji vazio = reaction removida). */
  reaction?: { message_id?: string; emoji?: string };
}

/**
 * Converte a mensagem inbound da Cloud API para o shape proto.IWebMessageInfo
 * que o whatsapp-bot já consome (o bot NÃO mudou na migração):
 *   text/button/interactive → conversation
 *   audio                   → audioMessage (media_id em url "cloud:<id>")
 *   image                   → imageMessage (idem + caption)
 *   reaction                → reactionMessage (bot ignora como protocolo)
 *   demais tipos            → message vazio (bot responde fallback "não li")
 */
export function mapCloudMessageToBaileys(
  m: CloudInboundMessage
): { msg: proto.IWebMessageInfo; jid: string } | null {
  if (!m?.id || !m?.from) return null;
  const jid = `${toDigits(m.from)}@s.whatsapp.net`;

  let message: Record<string, unknown> = {};
  switch (m.type) {
    case "text": {
      message = { conversation: m.text?.body || "" };
      break;
    }
    case "button": {
      message = { conversation: m.button?.text || "" };
      break;
    }
    case "interactive": {
      const title = m.interactive?.button_reply?.title || m.interactive?.list_reply?.title || "";
      message = { conversation: title };
      break;
    }
    case "audio": {
      message = { audioMessage: { url: `${CLOUD_MEDIA_PREFIX}${m.audio?.id || ""}` } };
      break;
    }
    case "image": {
      message = {
        imageMessage: {
          url: `${CLOUD_MEDIA_PREFIX}${m.image?.id || ""}`,
          caption: m.image?.caption || null,
        },
      };
      break;
    }
    case "reaction": {
      message = { reactionMessage: {} };
      break;
    }
    default: {
      // document/video/sticker/location/etc → bot manda o fallback padrão
      message = {};
    }
  }

  const msg = {
    key: { id: m.id, remoteJid: jid, fromMe: false },
    message,
    messageTimestamp: m.timestamp ? Number(m.timestamp) : undefined,
  } as unknown as proto.IWebMessageInfo;

  return { msg, jid };
}
