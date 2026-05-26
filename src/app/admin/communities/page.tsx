import { redirect } from "next/navigation";
import Link from "next/link";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { isAdmin } from "@/lib/admin";
import { AdminCommunitiesClient } from "@/components/community/admin-communities-client";
import { ChevronLeft } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function AdminCommunitiesPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login?next=/admin/communities");

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { email: true },
  });
  if (!isAdmin(user?.email)) redirect("/dash");

  const [pending, approved, rejected, total] = await Promise.all([
    prisma.community.findMany({
      where: { status: "PENDING" },
      orderBy: { createdAt: "desc" },
      include: {
        createdBy: { select: { name: true, email: true, username: true } },
        parent: { select: { slug: true, name: true } },
      },
    }),
    prisma.community.findMany({
      where: { status: "APPROVED" },
      orderBy: [{ type: "asc" }, { memberCount: "desc" }],
      include: {
        createdBy: { select: { name: true, email: true } },
        approvedBy: { select: { name: true } },
        _count: { select: { members: true, posts: true } },
      },
    }),
    prisma.community.findMany({
      where: { status: "REJECTED" },
      orderBy: { rejectedAt: "desc" },
      take: 20,
      include: {
        createdBy: { select: { name: true, email: true } },
        rejectedBy: { select: { name: true } },
      },
    }),
    prisma.community.count(),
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

        <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-3 mb-8">
          <div>
            <h1 className="text-3xl font-bold text-zinc-100 mb-1">
              Comunidades
            </h1>
            <p className="text-sm text-zinc-400">
              {total} comunidades no total · {pending.length} pendentes
              {pending.length > 0 && " ⚠️"}
            </p>
          </div>
        </div>

        <AdminCommunitiesClient
          pending={pending.map((c) => ({
            id: c.id,
            slug: c.slug,
            name: c.name,
            description: c.description,
            iconEmoji: c.iconEmoji,
            moduleType: c.moduleType,
            createdAt: c.createdAt.toISOString(),
            createdBy: c.createdBy,
            parent: c.parent,
          }))}
          approved={approved.map((c) => ({
            id: c.id,
            slug: c.slug,
            name: c.name,
            iconEmoji: c.iconEmoji,
            type: c.type,
            moduleType: c.moduleType,
            memberCount: c.memberCount,
            postCount: c.postCount,
            createdBy: c.createdBy,
            approvedBy: c.approvedBy,
          }))}
          rejected={rejected.map((c) => ({
            id: c.id,
            name: c.name,
            createdBy: c.createdBy,
            rejectedAt: c.rejectedAt?.toISOString() ?? null,
            rejectedReason: c.rejectedReason,
            rejectedBy: c.rejectedBy,
          }))}
        />
      </div>
    </div>
  );
}
