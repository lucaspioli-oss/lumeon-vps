/**
 * Vínculo de WhatsApp por mensagem do usuário (click-to-WhatsApp).
 *
 * POR QUE ISTO EXISTE: o OTP outbound (verify-phone/confirm-phone) morreu na
 * migração para a Cloud API. Texto livre só sai dentro da janela de 24h; para
 * quem nunca falou com a Lumeon — exatamente quem está se cadastrando — a Meta
 * rejeita com 131047 e o código nunca chega.
 *
 * Aqui o sentido é invertido: o usuário manda `LUM-XXXX` para a gente. Isso
 *   • prova a posse do número (a mensagem veio comprovadamente daquele wa_id);
 *   • abre a janela de 24h, então a boas-vindas sai como `reply` e passa no
 *     modo replies-only sem exceção;
 *   • entrega o telefone em formato canônico pela própria Meta — o que ELIMINA
 *     a gambiarra dos dois códigos (com9/sem9) do fluxo antigo;
 *   • não custa template nem depende de aprovação da Meta.
 *
 * O telefone é SEMPRE saída do webhook, nunca entrada digitada pelo usuário.
 */
import crypto from "crypto";
import { prisma } from "@/lib/db";
import { incrementCounter } from "@/lib/metrics";
import {
  sendTextMessage,
  isProactiveOutboundAllowed,
  getBusinessNumber,
  type CloudInboundMessage,
} from "@/lib/whatsapp";

export const LINK_CODE_PREFIX = "LUM-";
export const LINK_CODE_TTL_MS = 30 * 60 * 1000; // 30 min

// Sem I, O, 0 e 1: o `?text=` do wa.me é só sugestão — se o usuário apagar,
// ele digita o código à mão e não pode tropeçar em caractere ambíguo.
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** Match do código no corpo da mensagem (o resto do texto é livre). */
const LINK_CODE_REGEX = /\bLUM-[A-Z0-9]{4}\b/i;

export interface LinkCodeResult {
  code: string;
  deepLink: string;
  expiresAt: Date;
}

function randomCode(): string {
  let out = LINK_CODE_PREFIX;
  for (let i = 0; i < 4; i++) {
    out += ALPHABET[crypto.randomInt(0, ALPHABET.length)];
  }
  return out;
}

function isLinkCode(value: string | null | undefined): value is string {
  return typeof value === "string" && value.startsWith(LINK_CODE_PREFIX);
}

/** Código pendente = formato novo E ainda dentro da validade. */
export function isPendingLinkCode(
  code: string | null | undefined,
  exp: Date | null | undefined
): boolean {
  return isLinkCode(code) && !!exp && exp.getTime() > Date.now();
}

/**
 * Gera um código sem colisão com outro vínculo pendente.
 *
 * A unicidade é REQUISITO de segurança, não otimização: o webhook casa o código
 * sozinho (`findFirst`), então dois pendentes iguais poderiam vincular o número
 * na conta errada. O comprimento é fixo em 4 — o regex do webhook exige isso —,
 * então na (praticamente impossível) exaustão de tentativas devolvemos null e o
 * caller recusa, em vez de emitir um código ambíguo.
 */
async function generateUniqueCode(): Promise<string | null> {
  for (let attempt = 0; attempt < 10; attempt++) {
    const code = randomCode();
    const clash = await prisma.settings.findFirst({
      where: { whatsappVerifyCode: code, whatsappVerifyExp: { gt: new Date() } },
      select: { userId: true },
    });
    if (!clash) return code;
  }
  // 32^4 ≈ 1,05M combinações contra um punhado de códigos vivos (TTL de 30min).
  console.error("[wa-link] 10 colisões seguidas ao gerar código — investigar.");
  return null;
}

export function buildDeepLink(businessNumber: string, code: string): string {
  const text = `Vincular Lumeon ${code}`;
  return `https://wa.me/${businessNumber}?text=${encodeURIComponent(text)}`;
}

/**
 * Cria — ou reaproveita, enquanto válido — o código de vínculo do usuário.
 * Idempotente de propósito: o app chama isto ao abrir a tela E no botão
 * "Abrir de novo"; gerar código novo a cada toque invalidaria o que o usuário
 * talvez já tenha colado no WhatsApp.
 *
 * NÃO grava `whatsappPhone` — no fluxo novo o telefone só existe depois que a
 * mensagem chega.
 */
export async function createOrReuseLinkCode(userId: string): Promise<LinkCodeResult | null> {
  const businessNumber = await getBusinessNumber();
  if (!businessNumber) return null;

  const settings = await prisma.settings.findUnique({
    where: { userId },
    select: { whatsappVerifyCode: true, whatsappVerifyExp: true },
  });

  if (
    settings &&
    isPendingLinkCode(settings.whatsappVerifyCode, settings.whatsappVerifyExp)
  ) {
    return {
      code: settings.whatsappVerifyCode!,
      deepLink: buildDeepLink(businessNumber, settings.whatsappVerifyCode!),
      expiresAt: settings.whatsappVerifyExp!,
    };
  }

  const code = await generateUniqueCode();
  if (!code) return null;
  const expiresAt = new Date(Date.now() + LINK_CODE_TTL_MS);

  await prisma.settings.upsert({
    where: { userId },
    create: { userId, whatsappVerifyCode: code, whatsappVerifyExp: expiresAt },
    update: { whatsappVerifyCode: code, whatsappVerifyExp: expiresAt },
  });

  return { code, deepLink: buildDeepLink(businessNumber, code), expiresAt };
}

// A Meta reentrega o mesmo evento quando demoramos a responder 200. Sem isto o
// retry cairia no bot como texto solto ("Vincular Lumeon LUM-8F3K") logo depois
// do vínculo — o código já foi consumido e não casaria mais. TTL curto: o
// retry da Meta acontece em minutos.
const CONSUMED_TTL_MS = 10 * 60 * 1000;
const g = globalThis as typeof globalThis & { __waLinkConsumed?: Map<string, number> };
if (!g.__waLinkConsumed) g.__waLinkConsumed = new Map();
const consumed = g.__waLinkConsumed;

function markConsumed(messageId: string): void {
  const now = Date.now();
  for (const [id, ts] of consumed) {
    if (now - ts > CONSUMED_TTL_MS) consumed.delete(id);
  }
  consumed.set(messageId, now);
}

function boasVindas(firstName: string): string {
  // No modo replies-only o WhatsApp não manda lembrete — a boas-vindas não
  // pode prometer o que o canal não vai entregar.
  return isProactiveOutboundAllowed()
    ? `${firstName}, seu WhatsApp foi conectado ao Lumeon com sucesso! A partir de agora você receberá notificações por aqui. Configure seus lembretes em Configurações > Notificações.`
    : `${firstName}, seu WhatsApp foi conectado ao Lumeon com sucesso! Agora é só me mandar mensagem por aqui para registrar gastos, hábitos e refeições. Seus lembretes chegam pelo app.`;
}

/**
 * Tenta consumir um código de vínculo numa mensagem inbound.
 *
 * Retorna `true` quando a mensagem ERA um vínculo (o webhook não a repassa ao
 * bot). Código inexistente ou expirado retorna `false` de propósito: segue para
 * o bot como texto qualquer, que responde o que responderia a qualquer frase.
 */
export async function tryConsumeLinkCode(m: CloudInboundMessage): Promise<boolean> {
  const body = m.text?.body;
  if (!body) return false;

  const match = body.match(LINK_CODE_REGEX);
  if (!match) return false;

  if (m.id && consumed.has(m.id)) return true; // reentrega da Meta

  const code = match[0].toUpperCase();
  const settings = await prisma.settings.findFirst({
    where: { whatsappVerifyCode: code, whatsappVerifyExp: { gt: new Date() } },
    select: { userId: true },
  });
  if (!settings) return false;

  const phone = `+${(m.from || "").replace(/[^\d]/g, "")}`;

  // Um número pertence a UMA conta. Trocar de conta é legítimo (mudou de
  // e-mail, refez cadastro), então a conta antiga perde o vínculo em vez de
  // barrarmos a nova — o que deixaria o usuário preso sem saber por quê.
  await prisma.settings.updateMany({
    where: {
      whatsappPhone: phone,
      whatsappVerified: true,
      NOT: { userId: settings.userId },
    },
    data: { whatsappVerified: false, whatsappOptIn: false, whatsappPhone: null },
  });

  await prisma.settings.update({
    where: { userId: settings.userId },
    data: {
      whatsappPhone: phone,
      whatsappVerified: true,
      whatsappOptIn: true,
      whatsappVerifyCode: null,
      whatsappVerifyExp: null,
    },
  });

  if (m.id) markConsumed(m.id);
  incrementCounter("whatsapp_link_verified_total");
  console.log(`[wa-link] Vinculado ${phone} → user ${settings.userId} (código ${code})`);

  // Fire-and-forget: a Meta espera o 200 do webhook em segundos.
  (async () => {
    const user = await prisma.user.findUnique({
      where: { id: settings.userId },
      select: { name: true },
    });
    const firstName = user?.name?.split(" ")[0] || "Usuário";
    // `reply`: a mensagem do usuário acabou de abrir a janela de 24h.
    await sendTextMessage(phone, boasVindas(firstName), { kind: "reply" });
  })().catch((err) => console.error("[wa-link] Falha na boas-vindas:", err));

  return true;
}
