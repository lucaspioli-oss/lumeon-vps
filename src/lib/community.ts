/**
 * Lumeon Community (Comunidades) — Helpers
 *
 * Source-of-truth para regras de reputação, ranks, bans e validações
 * da feature de Comunidade. Spec: docs/COMUNIDADE-FEATURE.md
 */

import { prisma } from "./db";
import type { CommunityModule } from "@prisma/client";
import {
  RANK_THRESHOLDS,
  calculateRank,
  resolveRankName,
  resolveRankConfig,
  type RankLevel,
  type RankConfigEntry,
} from "./community-rank-utils";

// Re-export das utilities puras de rank para retrocompat (client components
// devem importar direto de "./community-rank-utils").
export {
  RANK_THRESHOLDS,
  calculateRank,
  resolveRankName,
  resolveRankConfig,
  type RankLevel,
  type RankConfigEntry,
};

/* ------------------------------------------------------------------ */
/*  REPUTAÇÃO — pontos por ação                                        */
/* ------------------------------------------------------------------ */

export const REP_POINTS = {
  /** Receber like em post próprio */
  POST_LIKE_RECEIVED: 2,
  /** Receber like em comentário próprio */
  COMMENT_LIKE_RECEIVED: 1,
  /** Receber endorsement no perfil dentro da comunidade */
  ENDORSEMENT_RECEIVED: 10,
  /** Criar post (vale só pros 3 primeiros do dia, anti-farming) */
  POST_CREATED: 1,
} as const;

/** Quantos posts/dia dão pontos (resto é livre mas sem rep) */
export const POST_DAILY_REP_CAP = 3;

/* ------------------------------------------------------------------ */
/*  RANK — thresholds e config                                         */
/* ------------------------------------------------------------------ */

/**
 * Thresholds são iguais pra todas comunidades. Cada comunidade customiza só os
 * NOMES via `Community.rankConfig` (JSON).
 */
/* ------------------------------------------------------------------ */
/*  BANS — checagens                                                   */
/* ------------------------------------------------------------------ */

/**
 * Verifica se usuário tem ban global ativo. Retorna true se bloqueado.
 * Considera `expiresAt` (null = permanente).
 */
export async function isUserGloballyBanned(userId: string): Promise<boolean> {
  const ban = await prisma.communityGlobalBan.findUnique({
    where: { userId },
    select: { expiresAt: true },
  });
  if (!ban) return false;
  if (ban.expiresAt && ban.expiresAt < new Date()) return false;
  return true;
}

/**
 * Verifica se usuário está banido em uma comunidade específica.
 */
export async function isUserBannedFromCommunity(
  userId: string,
  communityId: string,
): Promise<boolean> {
  const ban = await prisma.communityMemberBan.findUnique({
    where: { communityId_userId: { communityId, userId } },
    select: { expiresAt: true },
  });
  if (!ban) return false;
  if (ban.expiresAt && ban.expiresAt < new Date()) return false;
  return true;
}

/**
 * Wrapper: checa global + por-comunidade numa única chamada.
 * Retorna { banned: true, scope: "global" | "community" } se bloqueado.
 */
export async function checkCommunityAccess(
  userId: string,
  communityId: string,
): Promise<{ banned: false } | { banned: true; scope: "global" | "community" }> {
  const [global, local] = await Promise.all([
    isUserGloballyBanned(userId),
    isUserBannedFromCommunity(userId, communityId),
  ]);
  if (global) return { banned: true, scope: "global" };
  if (local) return { banned: true, scope: "community" };
  return { banned: false };
}

/* ------------------------------------------------------------------ */
/*  REPUTAÇÃO — transação para conceder pontos                         */
/* ------------------------------------------------------------------ */

/**
 * Adiciona pontos de reputação ao membro e atualiza currentRank se mudou.
 *
 * - Não auto-cria membership. Usuário precisa entrar na comunidade antes
 *   pra ganhar pontos.
 * - Idempotente em relação ao rank: só atualiza se mudou.
 * - Se subiu rank, dispara notificação (in-app + WhatsApp se opt-in).
 *   Falha de notificação NUNCA propaga: log + segue.
 */
export async function grantReputation(params: {
  userId: string;
  communityId: string;
  points: number;
}): Promise<{ previousRank: number; currentRank: number; leveledUp: boolean }> {
  const { userId, communityId, points } = params;

  if (points === 0) {
    const member = await prisma.communityMember.findUnique({
      where: { communityId_userId: { communityId, userId } },
      select: { currentRank: true },
    });
    const r = member?.currentRank ?? 1;
    return { previousRank: r, currentRank: r, leveledUp: false };
  }

  const result = await prisma.$transaction(async (tx) => {
    const member = await tx.communityMember.findUnique({
      where: { communityId_userId: { communityId, userId } },
      select: { id: true, reputationPoints: true, currentRank: true },
    });

    if (!member) {
      return { previousRank: 1, currentRank: 1, leveledUp: false };
    }

    const newPoints = Math.max(0, member.reputationPoints + points);
    const newRank = calculateRank(newPoints);
    const leveledUp = newRank > member.currentRank;

    await tx.communityMember.update({
      where: { id: member.id },
      data: {
        reputationPoints: newPoints,
        currentRank: newRank,
      },
    });

    return {
      previousRank: member.currentRank,
      currentRank: newRank,
      leveledUp,
    };
  });

  // Side-effect: notificar quando subiu rank
  if (result.leveledUp) {
    // Lazy import pra evitar ciclo + manter este lib leve
    void (async () => {
      try {
        const community = await prisma.community.findUnique({
          where: { id: communityId },
          select: { name: true, slug: true, rankConfig: true, themeColor: true },
        });
        if (!community) return;
        const { notifyRankUp } = await import("./community-notifications");
        await notifyRankUp({
          userId,
          communityName: community.name,
          communitySlug: community.slug,
          newRank: result.currentRank,
          rankName: resolveRankName(community.rankConfig, result.currentRank),
          themeColor: community.themeColor,
        });
      } catch (err) {
        console.warn("[grantReputation] notify failed:", err);
      }
    })();
  }

  return result;
}

/* ------------------------------------------------------------------ */
/*  DAILY POST CAP — verifica se post atual ainda gera +1pt            */
/* ------------------------------------------------------------------ */

/**
 * Conta posts criados pelo usuário na comunidade no dia atual (UTC).
 * Usado pra decidir se o próximo post entra dentro do cap de +1pt.
 */
export async function countTodayPosts(params: {
  userId: string;
  communityId: string;
}): Promise<number> {
  const { userId, communityId } = params;
  const startOfDay = new Date();
  startOfDay.setUTCHours(0, 0, 0, 0);

  return prisma.communityPost.count({
    where: {
      authorId: userId,
      communityId,
      createdAt: { gte: startOfDay },
    },
  });
}

/* ------------------------------------------------------------------ */
/*  SLUG — gerador para subcomunidades propostas                           */
/* ------------------------------------------------------------------ */

/**
 * Gera slug seguro a partir do nome. Adiciona sufixo random se já existe.
 * Caller deve verificar uniqueness antes de inserir (race condition).
 */
export function slugify(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "") // remove acentos
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

/* ------------------------------------------------------------------ */
/*  MAP modulo->CommunityModule enum                                   */
/* ------------------------------------------------------------------ */

/** Converte um ModuleId do app (lib/modules.ts) para o enum do Prisma. */
export function moduleIdToCommunityModule(
  moduleId: string,
): CommunityModule {
  const map: Record<string, CommunityModule> = {
    habitos: "HABITOS",
    agenda: "AGENDA",
    financeiro: "FINANCEIRO",
    refeicao: "REFEICAO",
    ferramentas: "FERRAMENTAS",
    treino: "TREINO",
    quarto: "QUARTO",
  };
  return map[moduleId] ?? "CUSTOM";
}
