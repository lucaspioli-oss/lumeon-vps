import { prisma } from "@/lib/db";
import { sendPushToUser } from "@/lib/push";
import { sendTextMessage, isOutboundAllowed, type OutboundKind } from "@/lib/whatsapp";

/**
 * Canal unificado de notificação user-facing.
 *
 * Estratégia padrão: push é o canal preferido (apps mobile registram DeviceToken).
 * WhatsApp serve como fallback pra users do webapp (sem app instalado), porque
 * navegador não suporta push do FCM no contexto do Lumeon.
 *
 * Modo 'both' força os dois canais — usado em ações críticas (cobrança/dunning,
 * botão de teste em settings) onde garantir entrega vale o custo de WhatsApp.
 */

type DeliveryMode = "prefer-push" | "both" | "push-only" | "whatsapp-only";

interface SendUserChannelsOpts {
  userId: string;
  title: string;
  body: string;
  /** Texto alternativo pra WhatsApp. Push trunca em ~178 chars no iOS;
   *  WhatsApp aguenta texto longo. Se omitido, usa `body`. */
  whatsappBody?: string;
  /** Payload data do push. `actionUrl` é lido pelo PushHandler do Flutter
   *  pra deep link. Tudo é achatado pra string (FCM data exige). */
  data?: Record<string, unknown>;
  /** Default 'prefer-push' — push se o user tem app instalado, WhatsApp se não. */
  mode?: DeliveryMode;
  /** Se true, exige whatsappOptIn=true (além de Verified+Phone). Default false. */
  requireWhatsAppOptIn?: boolean;
  /**
   * Natureza do disparo, para a política anti-ban do WhatsApp (ver whatsapp.ts).
   * Default 'proactive' — lembrete/aviso que o usuário não pediu agora, que é o
   * que fica bloqueado no modo replies-only. Use 'operational' apenas quando o
   * próprio usuário acabou de provocar a mensagem (resposta de ticket, código).
   * Não afeta o push, que continua saindo normalmente em qualquer modo.
   */
  kind?: OutboundKind;
}

export interface SendUserChannelsResult {
  pushSent: boolean;
  whatsappSent: boolean;
  whatsappMessageId?: string;
  /** Motivo do skip, útil pra debug/log. */
  skipReason?: string;
}

export async function sendUserChannels(
  opts: SendUserChannelsOpts,
): Promise<SendUserChannelsResult> {
  const {
    userId,
    title,
    body,
    whatsappBody,
    data,
    mode = "prefer-push",
    requireWhatsAppOptIn = false,
    kind = "proactive",
  } = opts;

  // Política anti-ban: no modo replies-only o WhatsApp deixa de ser candidato
  // para disparos proativos. Push segue intacto — é o canal primário.
  const whatsappAllowedByPolicy = isOutboundAllowed(kind);

  const settings = await prisma.settings.findUnique({
    where: { userId },
    select: {
      pushEnabled: true,
      whatsappPhone: true,
      whatsappVerified: true,
      whatsappOptIn: true,
    },
  });

  const pushEnabled = !settings || settings.pushEnabled !== false;
  const whatsappReady =
    whatsappAllowedByPolicy &&
    !!settings?.whatsappPhone &&
    settings.whatsappVerified &&
    (!requireWhatsAppOptIn || settings.whatsappOptIn);

  // Conta tokens só se push é candidato — economiza query em 'whatsapp-only'.
  let hasDevice = false;
  if (mode !== "whatsapp-only" && pushEnabled) {
    const count = await prisma.deviceToken.count({ where: { userId } });
    hasDevice = count > 0;
  }

  // Decide o que mandar.
  let shouldPush = false;
  let shouldWhatsApp = false;

  switch (mode) {
    case "prefer-push":
      // Tem app? Manda push. Não tem? Cai pro WhatsApp.
      if (hasDevice && pushEnabled) {
        shouldPush = true;
      } else if (whatsappReady) {
        shouldWhatsApp = true;
      }
      break;
    case "both":
      shouldPush = hasDevice && pushEnabled;
      shouldWhatsApp = whatsappReady;
      break;
    case "push-only":
      shouldPush = hasDevice && pushEnabled;
      break;
    case "whatsapp-only":
      shouldWhatsApp = whatsappReady;
      break;
  }

  const flatData = data
    ? Object.fromEntries(
        Object.entries(data).map(([k, v]) => [k, v == null ? "" : String(v)]),
      )
    : {};

  let pushSent = false;
  let whatsappSent = false;
  let whatsappMessageId: string | undefined;

  if (shouldPush) {
    try {
      await sendPushToUser(userId, { title, body, data: flatData });
      pushSent = true;
    } catch (err) {
      console.error("[user-channels] push failed:", err);
    }
  }

  if (shouldWhatsApp) {
    try {
      const result = await sendTextMessage(
        settings!.whatsappPhone!,
        whatsappBody ?? body,
        { kind },
      );
      whatsappSent = true;
      whatsappMessageId = result?.key?.id;
    } catch (err) {
      console.error("[user-channels] whatsapp failed:", err);
    }
  }

  let skipReason: string | undefined;
  if (!pushSent && !whatsappSent) {
    // Checado antes dos demais: no modo replies-only "não tem WhatsApp" é
    // decisão nossa, não falta de canal do usuário — o log precisa distinguir.
    if (!whatsappAllowedByPolicy && !shouldPush)
      skipReason = "whatsapp_blocked_by_policy";
    else if (!pushEnabled && !whatsappReady) skipReason = "no_channels_available";
    else if (mode === "prefer-push" && !hasDevice && !whatsappReady)
      skipReason = "no_device_and_no_whatsapp";
    else if (mode === "push-only" && !hasDevice) skipReason = "no_device";
    else if (mode === "whatsapp-only" && !whatsappReady)
      skipReason = "whatsapp_not_ready";
    else skipReason = "send_failed_both_channels";
  }

  return { pushSent, whatsappSent, whatsappMessageId, skipReason };
}
