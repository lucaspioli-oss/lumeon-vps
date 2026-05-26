import { redirect } from "next/navigation";
import Link from "next/link";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { isAdmin } from "@/lib/admin";
import { SpecialTitlesAdminClient } from "@/components/community/special-titles-admin-client";
import { ChevronLeft, Crown } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function SpecialTitlesAdminPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login?next=/admin/titulos-especiais");

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { email: true },
  });
  if (!isAdmin(user?.email)) redirect("/dash");

  const [titles, communities] = await Promise.all([
    prisma.specialTitle.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        community: { select: { id: true, slug: true, name: true, iconEmoji: true } },
        _count: { select: { userTitles: true } },
      },
    }),
    prisma.community.findMany({
      where: { status: "APPROVED" },
      orderBy: [{ type: "asc" }, { name: "asc" }],
      select: { id: true, slug: true, name: true, iconEmoji: true },
    }),
  ]);

  return (
    <div className="min-h-screen bg-surface-base pb-24">
      <div className="max-w-6xl mx-auto px-5 lg:px-8 py-8">
        <Link
          href="/admin"
          className="inline-flex items-center gap-1.5 text-sm text-zinc-400 hover:text-zinc-200 mb-4"
        >
          <ChevronLeft className="w-4 h-4" />
          Admin
        </Link>

        <div className="flex items-center gap-3 mb-8">
          <Crown className="w-7 h-7 text-amber-400" />
          <div>
            <h1 className="text-3xl font-bold text-zinc-100">Títulos especiais</h1>
            <p className="text-sm text-zinc-400">
              Crie títulos exclusivos e atribua a usuários (visíveis no feed).
            </p>
          </div>
        </div>

        <SpecialTitlesAdminClient
          titles={titles.map((t) => ({
            id: t.id,
            name: t.name,
            description: t.description,
            iconEmoji: t.iconEmoji,
            color: t.color,
            glowColor: t.glowColor,
            animationType: t.animationType,
            rarity: t.rarity,
            community: t.community,
            usageCount: t._count.userTitles,
            createdAt: t.createdAt.toISOString(),
          }))}
          communities={communities}
        />
      </div>
    </div>
  );
}
