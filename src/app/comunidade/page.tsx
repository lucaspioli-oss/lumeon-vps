import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { CommFeedList } from "@/components/community/comm-feed-list";
import { CommTrendingPanel } from "@/components/community/comm-trending-panel";
import { CommWhatsAppBanner } from "@/components/community/comm-whatsapp-banner";
import { Sparkles, Plus, Compass } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function ComunidadeHomePage() {
  const session = await auth();
  const userId = session!.user!.id!;
  const t = await getTranslations("community");

  const memberCount = await prisma.communityMember.count({
    where: { userId },
  });
  const hasNoCommunities = memberCount === 0;

  return (
    <div className="max-w-7xl mx-auto px-4 lg:px-8 py-6 lg:py-8">
      {/* WhatsApp group banner */}
      <div className="mb-6">
        <CommWhatsAppBanner />
      </div>

      {/* Hero header */}
      <div className="mb-6 lg:mb-8 flex items-start justify-between gap-4 flex-wrap">
        <div>
          <div className="flex items-center gap-3 mb-1">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-primary-500 via-neon-pink to-cyan-500 flex items-center justify-center shadow-lg shadow-primary-500/40">
              <Sparkles className="w-5 h-5 text-white" />
            </div>
            <h1 className="text-2xl lg:text-3xl font-black text-zinc-100 tracking-tight">
              {t("home.title")}
            </h1>
          </div>
          <p className="text-sm lg:text-base text-zinc-400 ml-13">
            {t("home.subtitle")}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/comunidade/explorar"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-800/60 hover:bg-slate-700/60 border border-slate-700/60 text-sm font-semibold text-zinc-200 transition-colors"
          >
            <Compass className="w-4 h-4" />
            {t("home.explore")}
          </Link>
          <Link
            href="/comunidade/propor"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-primary-500/15 hover:bg-primary-500/25 border border-primary-500/40 text-sm font-semibold text-primary-300 transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span className="hidden sm:inline">{t("home.create")}</span>
          </Link>
        </div>
      </div>

      {/* Grid: feed + sidebar */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-6 lg:gap-8">
        <main className="min-w-0">
          <CommFeedList defaultSort="hot" showOnboarding={hasNoCommunities} />
        </main>

        <aside className="hidden lg:block">
          <div className="sticky top-6">
            <CommTrendingPanel />
          </div>
        </aside>
      </div>
    </div>
  );
}
