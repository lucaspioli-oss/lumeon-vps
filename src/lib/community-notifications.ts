/**
 * Community Notifications — orquestra in-app + WhatsApp pras coisas que
 * acontecem dentro da feature de Comunidade.
 *
 * Fail-safe: NUNCA throw. Se WhatsApp não estiver conectado ou settings
 * não permitirem, silenciosamente cai no in-app só.
 */

import { prisma } from "@/lib/db";
import { sendTextMessage } from "@/lib/whatsapp";
import { createNotification } from "@/lib/in-app-notifications";

interface BaseTarget {
  userId: string;
}

async function getUserPhoneIfOptedIn(userId: string): Promise<string | null> {
  try {
    const settings = await prisma.settings.findUnique({
      where: { userId },
      select: {
        whatsappPhone: true,
        whatsappVerified: true,
        whatsappOptIn: true,
      },
    });
    if (!settings) return null;
    if (!settings.whatsappOptIn || !settings.whatsappVerified) return null;
    return settings.whatsappPhone ?? null;
  } catch {
    return null;
  }
}

async function safeSendWhatsApp(phone: string, text: string): Promise<void> {
  try {
    await sendTextMessage(phone, text);
  } catch (err) {
    console.warn("[community-notifications] WhatsApp send failed:", err);
  }
}

/**
 * Sobe de rank dentro de uma comunidade.
 */
export async function notifyRankUp(params: BaseTarget & {
  communityName: string;
  communitySlug: string;
  newRank: number;
  rankName: string;
  themeColor?: string;
}) {
  const { userId, communityName, communitySlug, newRank, rankName } = params;

  await createNotification({
    userId,
    type: "community_rank_up",
    title: `🏆 Novo rank em ${communityName}!`,
    body: `Você agora é ${rankName} (rank ${newRank}/5)`,
    icon: "trophy",
    actionUrl: `/communities/${communitySlug}`,
    metadata: { communitySlug, newRank, rankName },
  }).catch((e) => console.warn("[notifyRankUp] in-app failed:", e));

  const phone = await getUserPhoneIfOptedIn(userId);
  if (phone) {
    const emoji = newRank === 5 ? "👑" : newRank >= 4 ? "🌟" : "✨";
    await safeSendWhatsApp(
      phone,
      `${emoji} *Novo rank em ${communityName}!*\n\n` +
        `Você acabou de subir pra *${rankName}* (rank ${newRank}/5)!\n\n` +
        `Continue interagindo na comunidade pra subir ainda mais. 🚀`,
    );
  }
}

/**
 * Recebeu um título especial (atribuído por admin).
 */
export async function notifySpecialTitle(params: BaseTarget & {
  titleName: string;
  rarity: string;
  communityName: string | null;
  communitySlug: string | null;
}) {
  const { userId, titleName, rarity, communityName, communitySlug } = params;
  const ctx = communityName ? ` em ${communityName}` : "";

  await createNotification({
    userId,
    type: "community_special_title",
    title: `👑 Título exclusivo${ctx}!`,
    body: `Você recebeu o título "${titleName}" (${rarity})`,
    icon: "crown",
    actionUrl: communitySlug ? `/comunidade/${communitySlug}` : "/comunidade",
    metadata: { titleName, rarity, communitySlug },
  }).catch((e) => console.warn("[notifySpecialTitle] in-app failed:", e));

  const phone = await getUserPhoneIfOptedIn(userId);
  if (phone) {
    await safeSendWhatsApp(
      phone,
      `👑 *Título exclusivo desbloqueado!*\n\n` +
        `Você recebeu *${titleName}*${ctx}.\n` +
        `Raridade: ${rarity}\n\n` +
        `Esse título aparece destacado quando você posta. ✨`,
    );
  }
}

/**
 * Recebeu um endorsement.
 */
export async function notifyEndorsementReceived(params: BaseTarget & {
  fromUserId: string;
  fromName: string;
  communityName: string;
  communitySlug: string;
  message: string | null;
}) {
  const { userId, fromUserId, fromName, communityName, communitySlug, message } = params;

  await createNotification({
    userId,
    actorId: fromUserId,
    type: "community_endorsement",
    title: `${fromName} te endossou em ${communityName}`,
    body: message ? `"${message}"` : `+10 pontos de reputação 🚀`,
    icon: "thumbs-up",
    actionUrl: `/communities/${communitySlug}/ranking`,
    metadata: { fromUserId, communitySlug, message },
  }).catch((e) => console.warn("[notifyEndorsementReceived] in-app failed:", e));

  const phone = await getUserPhoneIfOptedIn(userId);
  if (phone) {
    const msgPart = message ? `\n\n💬 _"${message}"_` : "";
    await safeSendWhatsApp(
      phone,
      `🙌 *Você foi endossado!*\n\n` +
        `*${fromName}* te endossou na comunidade *${communityName}*.${msgPart}\n\n` +
        `+10 pontos de reputação adicionados.`,
    );
  }
}

/**
 * Comentário no seu post.
 */
export async function notifyCommentOnPost(params: BaseTarget & {
  fromUserId: string;
  fromName: string;
  communitySlug: string;
  postPreview: string;
}) {
  const { userId, fromUserId, fromName, communitySlug, postPreview } = params;
  if (userId === fromUserId) return; // não notifica self

  await createNotification({
    userId,
    actorId: fromUserId,
    type: "community_comment",
    title: `${fromName} comentou no seu post`,
    body: postPreview.slice(0, 100),
    icon: "message-circle",
    actionUrl: `/communities/${communitySlug}`,
    metadata: { fromUserId, communitySlug },
  }).catch((e) => console.warn("[notifyCommentOnPost] in-app failed:", e));

  // WhatsApp: comentários geram volume — só envia se tiver opt-in
  // (sem necessidade de spam)
}

/**
 * Resposta a um comentário seu.
 */
export async function notifyCommentReply(params: BaseTarget & {
  fromUserId: string;
  fromName: string;
  communitySlug: string;
  postId: string;
  replyPreview: string;
}) {
  const { userId, fromUserId, fromName, communitySlug, postId, replyPreview } = params;
  if (userId === fromUserId) return; // não notifica self

  await createNotification({
    userId,
    actorId: fromUserId,
    type: "community_reply",
    title: `${fromName} respondeu seu comentário`,
    body: replyPreview.slice(0, 100),
    icon: "message-circle",
    actionUrl: `/comunidade/${communitySlug}/post/${postId}`,
    metadata: { fromUserId, communitySlug, postId },
  }).catch((e) => console.warn("[notifyCommentReply] in-app failed:", e));
}

/**
 * Você foi mencionado (@) num post, comentário ou chat.
 * `postId` opcional: quando vazio (ex: chat), usa `actionUrl` direto.
 */
export async function notifyMention(params: BaseTarget & {
  fromUserId: string;
  fromName: string;
  communitySlug: string;
  postId?: string;
  preview: string;
  actionUrl?: string;
}) {
  const { userId, fromUserId, fromName, communitySlug, postId, preview, actionUrl } = params;
  if (userId === fromUserId) return; // não notifica self

  const url =
    actionUrl ??
    (postId
      ? `/comunidade/${communitySlug}/post/${postId}`
      : `/comunidade/${communitySlug}`);

  await createNotification({
    userId,
    actorId: fromUserId,
    type: "community_mention",
    title: `${fromName} mencionou você`,
    body: preview.slice(0, 100),
    icon: "at-sign",
    actionUrl: url,
    metadata: { fromUserId, communitySlug, postId },
  }).catch((e) => console.warn("[notifyMention] in-app failed:", e));
}

/**
 * Subcomunidade aprovada.
 */
export async function notifySubTribeApproved(params: BaseTarget & {
  communityName: string;
  communitySlug: string;
}) {
  const { userId, communityName, communitySlug } = params;

  await createNotification({
    userId,
    type: "community_proposal_approved",
    title: `✅ Sua comunidade foi aprovada!`,
    body: `${communityName} agora está ativa. Você é o owner.`,
    icon: "check-circle",
    actionUrl: `/communities/${communitySlug}`,
    metadata: { communitySlug },
  }).catch((e) => console.warn("[notifySubTribeApproved] in-app failed:", e));

  const phone = await getUserPhoneIfOptedIn(userId);
  if (phone) {
    await safeSendWhatsApp(
      phone,
      `🎉 *Sua subcomunidade foi aprovada!*\n\n` +
        `*${communityName}* agora está ativa. Você é o owner. 👑\n\n` +
        `Vai lá compartilhar com seus amigos! 🚀`,
    );
  }
}

/**
 * Subcomunidade rejeitada.
 */
export async function notifySubTribeRejected(params: BaseTarget & {
  communityName: string;
  reason: string | null;
}) {
  const { userId, communityName, reason } = params;

  await createNotification({
    userId,
    type: "community_proposal_rejected",
    title: `Sua proposta de comunidade foi recusada`,
    body: reason
      ? `"${communityName}" — ${reason}`
      : `"${communityName}" não foi aprovada`,
    icon: "x-circle",
    metadata: { reason },
  }).catch((e) => console.warn("[notifySubTribeRejected] in-app failed:", e));
}
