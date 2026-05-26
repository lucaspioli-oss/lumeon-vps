-- =============================================================
-- Comunidade (Comunidades) — Setup completo
-- Idempotente: pode rodar múltiplas vezes sem efeito colateral.
-- Aplicar em produção via:  psql $DATABASE_URL -f prisma/sql/community_setup.sql
-- Spec: docs/COMUNIDADE-FEATURE.md
-- =============================================================

BEGIN;

-- ---- ENUMS ----

DO $$ BEGIN
  CREATE TYPE "CommunityModule" AS ENUM ('HABITOS', 'AGENDA', 'FINANCEIRO', 'REFEICAO', 'FERRAMENTAS', 'TREINO', 'QUARTO', 'CUSTOM');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "CommunityType" AS ENUM ('OFFICIAL', 'USER_CREATED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "CommunityStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'ARCHIVED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "CommunityMemberRole" AS ENUM ('MEMBER', 'MODERATOR', 'OWNER');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "SpecialTitleAnimation" AS ENUM ('NONE', 'PULSE', 'SHIMMER', 'HOLOGRAPHIC', 'FIRE', 'ICE', 'ELECTRIC');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "SpecialTitleRarity" AS ENUM ('SPECIAL', 'RARE', 'EPIC', 'LEGENDARY');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ---- USER: dismiss flag do banner de aviso ----

ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS "dismissedCommunityAnnouncement" BOOLEAN NOT NULL DEFAULT false;

-- ---- TABLE: Community ----

CREATE TABLE IF NOT EXISTS "Community" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "coverImage" TEXT,
    "iconEmoji" TEXT,
    "themeColor" TEXT NOT NULL DEFAULT '#8B5CF6',
    "glowColor" TEXT NOT NULL DEFAULT '#8B5CF6',
    "moduleType" "CommunityModule" NOT NULL,
    "type" "CommunityType" NOT NULL DEFAULT 'USER_CREATED',
    "status" "CommunityStatus" NOT NULL DEFAULT 'PENDING',
    "parentId" TEXT,
    "createdById" TEXT,
    "approvedById" TEXT,
    "approvedAt" TIMESTAMP(3),
    "rejectedById" TEXT,
    "rejectedAt" TIMESTAMP(3),
    "rejectedReason" TEXT,
    "rankConfig" JSONB NOT NULL,
    "memberCount" INTEGER NOT NULL DEFAULT 0,
    "postCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Community_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "Community_slug_key" ON "Community"("slug");
CREATE INDEX IF NOT EXISTS "Community_status_type_idx" ON "Community"("status", "type");
CREATE INDEX IF NOT EXISTS "Community_moduleType_status_idx" ON "Community"("moduleType", "status");
CREATE INDEX IF NOT EXISTS "Community_parentId_idx" ON "Community"("parentId");

-- FKs Community
DO $$ BEGIN
  ALTER TABLE "Community" ADD CONSTRAINT "Community_parentId_fkey"
    FOREIGN KEY ("parentId") REFERENCES "Community"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "Community" ADD CONSTRAINT "Community_createdById_fkey"
    FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "Community" ADD CONSTRAINT "Community_approvedById_fkey"
    FOREIGN KEY ("approvedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "Community" ADD CONSTRAINT "Community_rejectedById_fkey"
    FOREIGN KEY ("rejectedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ---- TABLE: CommunityMember ----

CREATE TABLE IF NOT EXISTS "CommunityMember" (
    "id" TEXT NOT NULL,
    "communityId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" "CommunityMemberRole" NOT NULL DEFAULT 'MEMBER',
    "reputationPoints" INTEGER NOT NULL DEFAULT 0,
    "currentRank" INTEGER NOT NULL DEFAULT 1,
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CommunityMember_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "CommunityMember_userId_idx" ON "CommunityMember"("userId");
CREATE INDEX IF NOT EXISTS "CommunityMember_communityId_reputationPoints_idx"
  ON "CommunityMember"("communityId", "reputationPoints" DESC);
CREATE UNIQUE INDEX IF NOT EXISTS "CommunityMember_communityId_userId_key"
  ON "CommunityMember"("communityId", "userId");

DO $$ BEGIN
  ALTER TABLE "CommunityMember" ADD CONSTRAINT "CommunityMember_communityId_fkey"
    FOREIGN KEY ("communityId") REFERENCES "Community"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "CommunityMember" ADD CONSTRAINT "CommunityMember_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ---- TABLE: CommunityPost ----

CREATE TABLE IF NOT EXISTS "CommunityPost" (
    "id" TEXT NOT NULL,
    "communityId" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "imageUrl" TEXT,
    "likeCount" INTEGER NOT NULL DEFAULT 0,
    "commentCount" INTEGER NOT NULL DEFAULT 0,
    "pinned" BOOLEAN NOT NULL DEFAULT false,
    "deletedAt" TIMESTAMP(3),
    "deletedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "CommunityPost_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "CommunityPost_communityId_pinned_createdAt_idx"
  ON "CommunityPost"("communityId", "pinned", "createdAt" DESC);
CREATE INDEX IF NOT EXISTS "CommunityPost_authorId_createdAt_idx"
  ON "CommunityPost"("authorId", "createdAt");

DO $$ BEGIN
  ALTER TABLE "CommunityPost" ADD CONSTRAINT "CommunityPost_communityId_fkey"
    FOREIGN KEY ("communityId") REFERENCES "Community"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "CommunityPost" ADD CONSTRAINT "CommunityPost_authorId_fkey"
    FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "CommunityPost" ADD CONSTRAINT "CommunityPost_deletedById_fkey"
    FOREIGN KEY ("deletedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ---- TABLE: CommunityComment ----

CREATE TABLE IF NOT EXISTS "CommunityComment" (
    "id" TEXT NOT NULL,
    "postId" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "likeCount" INTEGER NOT NULL DEFAULT 0,
    "deletedAt" TIMESTAMP(3),
    "deletedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CommunityComment_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "CommunityComment_postId_createdAt_idx"
  ON "CommunityComment"("postId", "createdAt");

DO $$ BEGIN
  ALTER TABLE "CommunityComment" ADD CONSTRAINT "CommunityComment_postId_fkey"
    FOREIGN KEY ("postId") REFERENCES "CommunityPost"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "CommunityComment" ADD CONSTRAINT "CommunityComment_authorId_fkey"
    FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "CommunityComment" ADD CONSTRAINT "CommunityComment_deletedById_fkey"
    FOREIGN KEY ("deletedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ---- TABLE: CommunityLike ----

CREATE TABLE IF NOT EXISTS "CommunityLike" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "postId" TEXT,
    "commentId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CommunityLike_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "CommunityLike_userId_idx" ON "CommunityLike"("userId");
CREATE UNIQUE INDEX IF NOT EXISTS "CommunityLike_userId_postId_key" ON "CommunityLike"("userId", "postId");
CREATE UNIQUE INDEX IF NOT EXISTS "CommunityLike_userId_commentId_key" ON "CommunityLike"("userId", "commentId");

DO $$ BEGIN
  ALTER TABLE "CommunityLike" ADD CONSTRAINT "CommunityLike_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "CommunityLike" ADD CONSTRAINT "CommunityLike_postId_fkey"
    FOREIGN KEY ("postId") REFERENCES "CommunityPost"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "CommunityLike" ADD CONSTRAINT "CommunityLike_commentId_fkey"
    FOREIGN KEY ("commentId") REFERENCES "CommunityComment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ---- TABLE: CommunityEndorsement ----

CREATE TABLE IF NOT EXISTS "CommunityEndorsement" (
    "id" TEXT NOT NULL,
    "communityId" TEXT NOT NULL,
    "fromUserId" TEXT NOT NULL,
    "toUserId" TEXT NOT NULL,
    "message" VARCHAR(280),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CommunityEndorsement_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "CommunityEndorsement_toUserId_idx" ON "CommunityEndorsement"("toUserId");
CREATE INDEX IF NOT EXISTS "CommunityEndorsement_communityId_toUserId_idx"
  ON "CommunityEndorsement"("communityId", "toUserId");
CREATE UNIQUE INDEX IF NOT EXISTS "CommunityEndorsement_communityId_fromUserId_toUserId_key"
  ON "CommunityEndorsement"("communityId", "fromUserId", "toUserId");

DO $$ BEGIN
  ALTER TABLE "CommunityEndorsement" ADD CONSTRAINT "CommunityEndorsement_communityId_fkey"
    FOREIGN KEY ("communityId") REFERENCES "Community"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "CommunityEndorsement" ADD CONSTRAINT "CommunityEndorsement_fromUserId_fkey"
    FOREIGN KEY ("fromUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "CommunityEndorsement" ADD CONSTRAINT "CommunityEndorsement_toUserId_fkey"
    FOREIGN KEY ("toUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ---- TABLE: SpecialTitle ----

CREATE TABLE IF NOT EXISTS "SpecialTitle" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "iconEmoji" TEXT,
    "communityId" TEXT,
    "color" TEXT NOT NULL DEFAULT '#FFD700',
    "glowColor" TEXT NOT NULL DEFAULT '#FFD700',
    "animationType" "SpecialTitleAnimation" NOT NULL DEFAULT 'NONE',
    "rarity" "SpecialTitleRarity" NOT NULL DEFAULT 'SPECIAL',
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SpecialTitle_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "SpecialTitle_communityId_idx" ON "SpecialTitle"("communityId");

DO $$ BEGIN
  ALTER TABLE "SpecialTitle" ADD CONSTRAINT "SpecialTitle_communityId_fkey"
    FOREIGN KEY ("communityId") REFERENCES "Community"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "SpecialTitle" ADD CONSTRAINT "SpecialTitle_createdById_fkey"
    FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ---- TABLE: UserSpecialTitle ----

CREATE TABLE IF NOT EXISTS "UserSpecialTitle" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "titleId" TEXT NOT NULL,
    "communityId" TEXT,
    "assignedById" TEXT NOT NULL,
    "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revokedAt" TIMESTAMP(3),
    "revokedById" TEXT,
    CONSTRAINT "UserSpecialTitle_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "UserSpecialTitle_userId_revokedAt_idx" ON "UserSpecialTitle"("userId", "revokedAt");
CREATE INDEX IF NOT EXISTS "UserSpecialTitle_communityId_idx" ON "UserSpecialTitle"("communityId");

DO $$ BEGIN
  ALTER TABLE "UserSpecialTitle" ADD CONSTRAINT "UserSpecialTitle_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "UserSpecialTitle" ADD CONSTRAINT "UserSpecialTitle_titleId_fkey"
    FOREIGN KEY ("titleId") REFERENCES "SpecialTitle"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "UserSpecialTitle" ADD CONSTRAINT "UserSpecialTitle_communityId_fkey"
    FOREIGN KEY ("communityId") REFERENCES "Community"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "UserSpecialTitle" ADD CONSTRAINT "UserSpecialTitle_assignedById_fkey"
    FOREIGN KEY ("assignedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "UserSpecialTitle" ADD CONSTRAINT "UserSpecialTitle_revokedById_fkey"
    FOREIGN KEY ("revokedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ---- TABLE: CommunityMemberBan ----

CREATE TABLE IF NOT EXISTS "CommunityMemberBan" (
    "id" TEXT NOT NULL,
    "communityId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "bannedById" TEXT NOT NULL,
    "reason" TEXT,
    "bannedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3),
    CONSTRAINT "CommunityMemberBan_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "CommunityMemberBan_userId_idx" ON "CommunityMemberBan"("userId");
CREATE UNIQUE INDEX IF NOT EXISTS "CommunityMemberBan_communityId_userId_key"
  ON "CommunityMemberBan"("communityId", "userId");

DO $$ BEGIN
  ALTER TABLE "CommunityMemberBan" ADD CONSTRAINT "CommunityMemberBan_communityId_fkey"
    FOREIGN KEY ("communityId") REFERENCES "Community"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "CommunityMemberBan" ADD CONSTRAINT "CommunityMemberBan_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "CommunityMemberBan" ADD CONSTRAINT "CommunityMemberBan_bannedById_fkey"
    FOREIGN KEY ("bannedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ---- TABLE: CommunityGlobalBan ----

CREATE TABLE IF NOT EXISTS "CommunityGlobalBan" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "bannedById" TEXT NOT NULL,
    "reason" TEXT,
    "bannedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3),
    CONSTRAINT "CommunityGlobalBan_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "CommunityGlobalBan_userId_key" ON "CommunityGlobalBan"("userId");
CREATE INDEX IF NOT EXISTS "CommunityGlobalBan_expiresAt_idx" ON "CommunityGlobalBan"("expiresAt");

DO $$ BEGIN
  ALTER TABLE "CommunityGlobalBan" ADD CONSTRAINT "CommunityGlobalBan_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "CommunityGlobalBan" ADD CONSTRAINT "CommunityGlobalBan_bannedById_fkey"
    FOREIGN KEY ("bannedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

COMMIT;

-- =============================================================
-- Tabelas criadas: 10
-- Enums criados:   6
-- Aplicar com: psql $DATABASE_URL -f prisma/sql/community_setup.sql
-- =============================================================
