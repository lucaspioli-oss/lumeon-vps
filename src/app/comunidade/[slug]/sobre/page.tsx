import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { getTranslations, getLocale } from "next-intl/server";
import { getIntlLocale } from "@/lib/date-locale";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { resolveRankConfig, resolveRankName, RANK_THRESHOLDS } from "@/lib/community";
import { ChevronLeft, Info, Calendar, Users, MessageSquare, Shield, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export const dynamic = "force-dynamic";

export default async function CommunityAboutPage({ params }: PageProps) {
  const session = await auth();
  const { slug } = await params;
  if (!session?.user?.id) {
    redirect(`/login?next=/comunidade/${slug}/sobre`);
  }

  const community = await prisma.community.findUnique({
    where: { slug },
    include: {
      createdBy: { select: { name: true, username: true } },
      parent: { select: { slug: true, name: true, iconEmoji: true } },
    },
  });
  if (!community || community.status !== "APPROVED") notFound();

  const t = await getTranslations("community");
  const intlLocale = getIntlLocale(await getLocale());

  const created = new Date(community.createdAt).toLocaleDateString(intlLocale, {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  return (
    <div className="max-w-3xl mx-auto px-4 lg:px-8 py-6 lg:py-8 space-y-6">
      <Link
        href={`/comunidade/${community.slug}`}
        className="inline-flex items-center gap-1.5 text-sm text-zinc-400 hover:text-zinc-200"
      >
        <ChevronLeft className="w-4 h-4" />
        <span style={{ color: community.themeColor }} className="font-semibold">
          {community.iconEmoji} {community.name}
        </span>
      </Link>

      <div className="flex items-center gap-3">
        <div
          className="w-12 h-12 rounded-2xl flex items-center justify-center"
          style={{
            background: `linear-gradient(135deg, ${community.themeColor}, ${community.glowColor})`,
            boxShadow: `0 0 20px ${community.themeColor}40`,
          }}
        >
          <Info className="w-6 h-6 text-white" />
        </div>
        <div>
          <h1 className="text-2xl lg:text-3xl font-black text-zinc-100 tracking-tight">{t("about.title")}</h1>
          <p className="text-sm text-zinc-400">{t("about.subtitle")}</p>
        </div>
      </div>

      {/* Descrição */}
      <Card title={t("about.descriptionTitle")} accent={community.themeColor}>
        <p className="text-zinc-200 leading-relaxed">{community.description}</p>
      </Card>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-3">
        <StatCard
          icon={<Users className="w-5 h-5" />}
          label={t("about.members")}
          value={community.memberCount.toLocaleString("pt-BR")}
          color={community.themeColor}
        />
        <StatCard
          icon={<MessageSquare className="w-5 h-5" />}
          label={t("about.posts")}
          value={community.postCount.toLocaleString("pt-BR")}
          color={community.glowColor}
        />
      </div>

      {/* Sistema de ranks */}
      <Card title={t("about.ranksTitle")} accent={community.themeColor}>
        <p className="text-sm text-zinc-400 mb-4">
          {t("about.ranksBody")}
        </p>
        <ul className="space-y-2">
          {RANK_THRESHOLDS.map((threshold) => {
            const rank = threshold.level;
            const points = threshold.minPoints;
            const rankName = resolveRankName(community.rankConfig, rank);
            const cfg = resolveRankConfig(community.rankConfig, rank);
            return (
              <li
                key={rank}
                className="flex items-center gap-3 p-3 rounded-xl bg-slate-900/40 border border-slate-800/60"
              >
                <div
                  className={cn(
                    "w-9 h-9 rounded-xl flex items-center justify-center text-sm font-black",
                    rank === 5 && "community-rank5-border",
                  )}
                  style={{
                    background: cfg?.color ? `${cfg.color}25` : `${community.themeColor}20`,
                    color: cfg?.color ?? community.themeColor,
                    border: `2px solid ${cfg?.color ?? community.themeColor}60`,
                  }}
                >
                  R{rank}
                </div>
                <div className="flex-1 min-w-0">
                  <div
                    className="text-sm font-bold"
                    style={{ color: cfg?.color ?? community.themeColor }}
                  >
                    {rankName}
                  </div>
                  <div className="text-xs text-zinc-500">
                    {points === 0 ? t("about.rankInitial") : t("about.rankPoints", { points: points.toLocaleString("pt-BR") })}
                  </div>
                </div>
                {rank === 5 && <Sparkles className="w-4 h-4 text-yellow-400" />}
              </li>
            );
          })}
        </ul>
      </Card>

      {/* Regras */}
      <Card title={t("about.rulesTitle")} accent="#10B981" icon={<Shield className="w-4 h-4" />}>
        <ul className="space-y-2 text-sm text-zinc-300 list-disc pl-4 marker:text-emerald-400">
          {(t.raw("about.rules") as string[]).map((rule, i) => (
            <li key={i}>{rule}</li>
          ))}
        </ul>
      </Card>

      {/* Metadados */}
      <Card title={t("about.infoTitle")} accent="#71717A">
        <dl className="space-y-3 text-sm">
          <Row label={t("about.typeLabel")}>
            {community.type === "OFFICIAL" ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-bold text-[10px] uppercase">
                {t("about.typeOfficial")}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-bold text-[10px] uppercase">
                {t("about.typeUserCreated")}
              </span>
            )}
          </Row>
          {community.parent && (
            <Row label={t("about.belongsTo")}>
              <Link
                href={`/comunidade/${community.parent.slug}`}
                className="text-primary-400 hover:underline"
              >
                {community.parent.iconEmoji} {community.parent.name}
              </Link>
            </Row>
          )}
          <Row label={t("about.createdOn")}>
            <span className="text-zinc-300 inline-flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5" />
              {created}
            </span>
          </Row>
          {community.createdBy && (
            <Row label={t("about.createdBy")}>
              <span className="text-zinc-300">
                {community.createdBy.name ?? community.createdBy.username ?? t("about.teamFallback")}
              </span>
            </Row>
          )}
        </dl>
      </Card>
    </div>
  );
}

function Card({
  title,
  accent,
  children,
  icon,
}: {
  title: string;
  accent: string;
  children: React.ReactNode;
  icon?: React.ReactNode;
}) {
  return (
    <section className="relative bg-surface-card border border-slate-800/60 rounded-2xl p-5 overflow-hidden">
      <div
        className="absolute top-0 left-0 right-0 h-px opacity-50"
        style={{ background: `linear-gradient(90deg, transparent, ${accent}, transparent)` }}
      />
      <h2 className="text-xs uppercase tracking-wider font-bold text-zinc-400 mb-3 inline-flex items-center gap-1.5">
        {icon}
        {title}
      </h2>
      {children}
    </section>
  );
}

function StatCard({
  icon,
  label,
  value,
  color,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  color: string;
}) {
  return (
    <div className="bg-surface-card border border-slate-800/60 rounded-2xl p-4 relative overflow-hidden">
      <div
        className="absolute top-0 left-0 right-0 h-px opacity-40"
        style={{ background: color }}
      />
      <div className="flex items-center gap-2 text-zinc-500 mb-1.5" style={{ color }}>
        {icon}
        <span className="text-xs font-bold uppercase tracking-wider">{label}</span>
      </div>
      <div className="text-2xl font-black text-zinc-100 tabular-nums">{value}</div>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-zinc-500">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}
