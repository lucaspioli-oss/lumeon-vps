import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { FriendsSection } from "@/components/social/friends-section";
import { Trophy, ChevronRight, MessageCircle } from "lucide-react";
import Link from "next/link";

export default async function SocialPage() {
  const t = await getTranslations("social");
  const session = await auth();

  if (!session?.user?.id) {
    redirect("/login");
  }

  let user = null;
  try {
    user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { username: true },
    });
  } catch { /* fallback: render sem username */ }

  return (
    <div className="min-h-screen bg-surface-base pb-20">
      <div className="max-w-4xl mx-auto px-6 py-8">
        <h1 className="text-2xl font-bold text-zinc-800 dark:text-zinc-100 mb-6">{t("pageTitle")}</h1>

        {/* Amigos */}
        <FriendsSection username={user?.username || undefined} />

        {/* Ranking */}
        <Link
          href="/ranking"
          className="flex items-center justify-between p-4 rounded-xl bg-gradient-to-r from-primary-500/10 to-neon-blue/10 border border-primary-500/20 hover:border-primary-500/40 transition-colors mb-4"
        >
          <div className="flex items-center gap-3">
            <Trophy className="w-5 h-5 text-yellow-400" />
            <div>
              <p className="text-sm font-bold text-zinc-800 dark:text-zinc-100">{t("links.rankingTitle")}</p>
              <p className="text-xs text-zinc-500">{t("links.rankingSubtitle")}</p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-zinc-500" />
        </Link>

        {/* Mensagens */}
        <Link
          href="/messages"
          className="flex items-center justify-between p-4 rounded-xl bg-gradient-to-r from-primary-500/10 to-neon-blue/10 border border-primary-500/20 hover:border-primary-500/40 transition-colors"
        >
          <div className="flex items-center gap-3">
            <MessageCircle className="w-5 h-5 text-primary-400" />
            <div>
              <p className="text-sm font-bold text-zinc-800 dark:text-zinc-100">{t("links.messagesTitle")}</p>
              <p className="text-xs text-zinc-500">{t("links.messagesSubtitle")}</p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-zinc-500" />
        </Link>
      </div>
    </div>
  );
}
