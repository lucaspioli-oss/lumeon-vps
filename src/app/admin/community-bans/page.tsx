import { redirect } from "next/navigation";
import Link from "next/link";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { isAdmin } from "@/lib/admin";
import { CommunityBansAdminClient } from "@/components/community/community-bans-admin-client";
import { ChevronLeft, ShieldAlert } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function CommunityBansAdminPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login?next=/admin/community-bans");

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { email: true },
  });
  if (!isAdmin(user?.email)) redirect("/dash");

  const [globalBans, communityBans] = await Promise.all([
    prisma.communityGlobalBan.findMany({
      orderBy: { bannedAt: "desc" },
      include: {
        user: { select: { id: true, name: true, email: true, username: true, image: true } },
        bannedBy: { select: { name: true } },
      },
    }),
    prisma.communityMemberBan.findMany({
      orderBy: { bannedAt: "desc" },
      take: 100,
      include: {
        user: { select: { id: true, name: true, email: true, username: true } },
        community: { select: { id: true, slug: true, name: true, iconEmoji: true } },
        bannedBy: { select: { name: true } },
      },
    }),
  ]);

  return (
    <div className="min-h-screen bg-surface-base pb-24">
      <div className="max-w-5xl mx-auto px-5 lg:px-8 py-8">
        <Link
          href="/admin"
          className="inline-flex items-center gap-1.5 text-sm text-zinc-400 hover:text-zinc-200 mb-4"
        >
          <ChevronLeft className="w-4 h-4" />
          Admin
        </Link>

        <div className="flex items-center gap-3 mb-8">
          <ShieldAlert className="w-7 h-7 text-rose-400" />
          <div>
            <h1 className="text-3xl font-bold text-zinc-100">Bans de Comunidade</h1>
            <p className="text-sm text-zinc-400">
              Gerencie usuários banidos globalmente ou por comunidade específica.
            </p>
          </div>
        </div>

        <CommunityBansAdminClient
          globalBans={globalBans.map((b) => ({
            id: b.id,
            user: b.user,
            reason: b.reason,
            bannedAt: b.bannedAt.toISOString(),
            expiresAt: b.expiresAt?.toISOString() ?? null,
            bannedBy: b.bannedBy,
          }))}
          communityBans={communityBans.map((b) => ({
            id: b.id,
            user: b.user,
            community: b.community,
            reason: b.reason,
            bannedAt: b.bannedAt.toISOString(),
            expiresAt: b.expiresAt?.toISOString() ?? null,
            bannedBy: b.bannedBy,
          }))}
        />
      </div>
    </div>
  );
}
