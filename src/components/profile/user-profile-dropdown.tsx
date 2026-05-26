"use client";

import { Trophy, User, Users, Settings, LogOut, Award, MessageCircle, Bug, TrendingUp, X, Check } from "lucide-react";
import { useState, useEffect } from "react";
import { useTranslations } from "next-intl";
import { useIntlLocale } from "@/lib/hooks/use-date-locale";
import Link from "next/link";
import { UserAvatar } from "./user-avatar";
import { UpgradeConfirmModal } from "@/components/ui/upgrade-confirm-modal";
import { cn } from "@/lib/utils";

interface UpgradePreview {
  currentPlan: string;
  newPlan: string;
  amountCents: number;
  renewsAt: string;
  cardBrand: string | null;
  cardLast4: string | null;
}

interface UserStats {
  name: string;
  imageUrl?: string;
  level: number;
  currentXp: number;
  xpNeeded: number;
  xpProgress: number; // percentage
  totalCoins: number;
  globalStreak: number;
  title: string;
}

interface Badge {
  id: string;
  name: string;
  icon: string;
  description: string;
  unlockedAt?: Date;
}

interface UserProfileDropdownProps {
  user: UserStats;
  badges?: Badge[];
  onLogout: () => void;
  onClose: () => void;
  onBugReport?: () => void;
}

export function UserProfileDropdown({
  user,
  badges = [],
  onLogout,
  onClose,
  onBugReport,
}: UserProfileDropdownProps) {
  const t = useTranslations("profile");
  const intlLocale = useIntlLocale();
  const recentBadges = badges.slice(0, 5);
  const [unreadCount, setUnreadCount] = useState(0);
  const [planStatus, setPlanStatus] = useState<{ plan: string | null; active: boolean; pendingPlan: string | null; renewsAt: string | null } | null>(null);
  const [showUpgrade, setShowUpgrade] = useState(false);
  const [upgradeLoading, setUpgradeLoading] = useState<string | null>(null);
  const [upgradeSuccess, setUpgradeSuccess] = useState<{ plan: string; renewsAt: string } | null>(null);
  const [cancelLoading, setCancelLoading] = useState(false);
  const [previewLoading, setPreviewLoading] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [confirmModal, setConfirmModal] = useState<UpgradePreview | null>(null);

  useEffect(() => {
    fetch("/api/messages/unread")
      .then((r) => r.ok ? r.json() : null)
      .then((data) => { if (data) setUnreadCount(data.count); })
      .catch(() => {});
    fetch("/api/stripe/status")
      .then((r) => r.ok ? r.json() : null)
      .then((data) => { if (data) setPlanStatus(data); })
      .catch(() => {});
  }, []);

  const canUpgrade = planStatus?.active && planStatus.plan !== "annual" && !planStatus.pendingPlan;
  const hasPendingUpgrade = planStatus?.active && !!planStatus.pendingPlan;

  const UPGRADE_OPTIONS = [
    { plan: "quarterly", label: t("plans.quarterly"), price: "R$74,90", per: t("plans.quarterlyPer"), monthly: t("plans.monthlyPrice") },
    { plan: "annual", label: t("plans.annual"), price: "R$238,80", per: t("plans.annualPer"), monthly: t("plans.annualMonthlyPrice") },
  ].filter(o => o.plan !== planStatus?.plan);

  const PLAN_LABELS: Record<string, string> = { monthly: t("plans.monthly"), quarterly: t("plans.quarterly"), annual: t("plans.annual") };

  async function handleUpgrade(newPlan: string) {
    setPreviewLoading(newPlan);
    setPreviewError(null);
    try {
      const res = await fetch(`/api/stripe/upgrade-preview?newPlan=${encodeURIComponent(newPlan)}`);
      const data = await res.json();
      if (!res.ok) {
        setPreviewError(data.error || t("dropdown.loadPlanError"));
        return;
      }
      setConfirmModal(data as UpgradePreview);
    } catch {
      setPreviewError(t("dropdown.connectionError"));
    } finally {
      setPreviewLoading(null);
    }
  }

  async function handleConfirmUpgrade() {
    if (!confirmModal) return;
    setUpgradeLoading(confirmModal.newPlan);
    try {
      const res = await fetch("/api/stripe/schedule-upgrade", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          newPlan: confirmModal.newPlan,
          confirmedAmountCents: confirmModal.amountCents,
          confirmedRenewsAt: confirmModal.renewsAt,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setUpgradeSuccess({ plan: confirmModal.newPlan, renewsAt: data.renewsAt });
        setPlanStatus(prev => prev ? { ...prev, pendingPlan: confirmModal.newPlan, renewsAt: data.renewsAt } : prev);
        setShowUpgrade(false);
        setConfirmModal(null);
      } else {
        setPreviewError(data.error || t("dropdown.scheduleUpgradeError"));
        setConfirmModal(null);
      }
    } catch {
      setPreviewError(t("dropdown.connectionError"));
      setConfirmModal(null);
    } finally {
      setUpgradeLoading(null);
    }
  }

  async function handleCancelUpgrade() {
    setCancelLoading(true);
    try {
      await fetch("/api/stripe/schedule-upgrade", { method: "DELETE" });
      setPlanStatus(prev => prev ? { ...prev, pendingPlan: null, renewsAt: null } : prev);
      setUpgradeSuccess(null);
    } catch {} finally {
      setCancelLoading(false);
    }
  }

  return (
    <div className="absolute top-full right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] bg-white dark:bg-surface-card border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-2xl overflow-hidden z-50 animate-in slide-in-from-top-2 duration-200">
      {/* Header - Resumo */}
      <div className="relative p-6 bg-gradient-to-br from-neon-blue/10 to-primary-500/10 border-b border-zinc-200 dark:border-slate-700/60">
        <div className="flex items-start gap-4">
          <UserAvatar
            name={user.name}
            imageUrl={user.imageUrl}
            level={user.level}
            xpProgress={user.xpProgress}
            size="lg"
            showRing={true}
          />
          <div className="flex-1 min-w-0">
            <h3 className="font-bold text-lg text-zinc-800 dark:text-zinc-100 truncate">{user.name}</h3>
            <p className="text-sm text-zinc-400">{user.title}</p>
            <div className="mt-2 flex items-center gap-2">
              <div className="px-2 py-0.5 rounded-full bg-yellow-500/20 border border-yellow-500/30">
                <span className="text-xs font-bold text-yellow-400">{t("dropdown.levelShort", { level: user.level })}</span>
              </div>
              {user.globalStreak > 0 && (
                <div className="px-2 py-0.5 rounded-full bg-orange-500/20 border border-orange-500/30">
                  <span className="text-xs font-bold text-orange-400">🔥 {user.globalStreak}</span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* XP Progress Bar */}
        <div className="mt-4">
          <div className="flex items-center justify-between text-xs text-zinc-400 mb-1.5">
            <span>{t("dropdown.progressTo", { level: user.level + 1 })}</span>
            <span className="font-mono">
              {user.currentXp}/{user.xpNeeded} XP
            </span>
          </div>
          <div className="h-2 bg-zinc-200 dark:bg-zinc-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-neon-blue to-primary-500 rounded-full transition-all duration-500"
              style={{ width: `${user.xpProgress}%` }}
            />
          </div>
          <p className="text-xs text-zinc-500 mt-1">
            {t("dropdown.xpToNext", { xp: user.xpNeeded - user.currentXp })}
          </p>
        </div>
      </div>

      {/* Badges Preview */}
      {recentBadges.length > 0 && (
        <div className="p-4 border-b border-zinc-200 dark:border-zinc-800">
          <div className="flex items-center justify-between mb-3">
            <h4 className="text-sm font-semibold text-zinc-700 dark:text-zinc-300 flex items-center gap-2">
              <Award className="w-4 h-4 text-yellow-500" />
              {t("dropdown.recentBadges")}
            </h4>
            <Link
              href="/profile"
              className="text-xs text-primary-400 hover:text-primary-300 transition-colors"
              onClick={onClose}
            >
              {t("dropdown.seeAll")}
            </Link>
          </div>
          <div className="flex gap-2">
            {recentBadges.map((badge) => (
              <div
                key={badge.id}
                className="group relative w-12 h-12 rounded-lg bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 hover:border-primary-500/50 transition-all cursor-pointer flex items-center justify-center"
                title={badge.name}
              >
                <span className="text-2xl">{badge.icon}</span>
                {/* Tooltip */}
                <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-10">
                  <div className="bg-surface-base border border-zinc-700 rounded-lg px-2 py-1 whitespace-nowrap">
                    <p className="text-xs font-medium text-zinc-800 dark:text-zinc-100">{badge.name}</p>
                  </div>
                </div>
              </div>
            ))}
            {recentBadges.length < 5 && (
              <div className="w-12 h-12 rounded-lg border-2 border-dashed border-zinc-700 flex items-center justify-center">
                <span className="text-zinc-600 text-2xl">?</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Actions */}
      <div className="p-2">
        <Link
          href="/profile"
          onClick={onClose}
          className="flex items-center gap-3 px-4 py-2.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors group"
        >
          <User className="w-4 h-4 text-zinc-400 group-hover:text-primary-400 transition-colors" />
          <span className="text-sm text-zinc-700 dark:text-zinc-300 group-hover:text-zinc-900 dark:group-hover:text-zinc-100">{t("dropdown.viewFullProfile")}</span>
        </Link>
        <Link
          href="/social"
          onClick={onClose}
          className="flex items-center gap-3 px-4 py-2.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors group"
        >
          <Users className="w-4 h-4 text-zinc-400 group-hover:text-primary-400 transition-colors" />
          <span className="text-sm text-zinc-700 dark:text-zinc-300 group-hover:text-zinc-900 dark:group-hover:text-zinc-100">{t("dropdown.social")}</span>
        </Link>
        <Link
          href="/ranking"
          onClick={onClose}
          className="flex items-center gap-3 px-4 py-2.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors group"
        >
          <Trophy className="w-4 h-4 text-zinc-400 group-hover:text-yellow-400 transition-colors" />
          <span className="text-sm text-zinc-700 dark:text-zinc-300 group-hover:text-zinc-900 dark:group-hover:text-zinc-100">{t("dropdown.ranking")}</span>
        </Link>
        <Link
          href="/messages"
          onClick={onClose}
          className="flex items-center gap-3 px-4 py-2.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors group"
        >
          <MessageCircle className="w-4 h-4 text-zinc-400 group-hover:text-primary-400 transition-colors" />
          <span className="text-sm text-zinc-700 dark:text-zinc-300 group-hover:text-zinc-900 dark:group-hover:text-zinc-100">{t("dropdown.messages")}</span>
          {unreadCount > 0 && (
            <span className="ml-auto min-w-[18px] h-[18px] rounded-full bg-primary-500 text-white text-[10px] font-bold flex items-center justify-center px-1">
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          )}
        </Link>
        {/* Upgrade de Plano */}
        {(canUpgrade || hasPendingUpgrade || upgradeSuccess) && (
          <>
            {hasPendingUpgrade && !upgradeSuccess ? (
              <div className="mx-2 my-1 px-3 py-2 rounded-lg bg-primary-500/10 border border-primary-500/30">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-primary-400">{t("dropdown.upgradeScheduled")}</p>
                    <p className="text-[11px] text-zinc-400 mt-0.5">
                      {t("dropdown.upgradeScheduledFor", {
                        plan: PLAN_LABELS[planStatus?.pendingPlan ?? ""] ?? planStatus?.pendingPlan ?? "",
                        date: planStatus?.renewsAt ? new Date(planStatus.renewsAt).toLocaleDateString(intlLocale) : t("dropdown.renewal"),
                      })}
                    </p>
                  </div>
                  <button
                    onClick={handleCancelUpgrade}
                    disabled={cancelLoading}
                    className="text-zinc-500 hover:text-red-400 transition-colors mt-0.5"
                    title={t("dropdown.cancelUpgrade")}
                  >
                    <X size={13} />
                  </button>
                </div>
              </div>
            ) : upgradeSuccess ? (
              <div className="mx-2 my-1 px-3 py-2 rounded-lg bg-green-500/10 border border-green-500/30">
                <p className="text-xs font-semibold text-green-400 flex items-center gap-1.5">
                  <Check size={12} /> {t("dropdown.upgradeConfirmed")}
                </p>
                <p className="text-[11px] text-zinc-400 mt-0.5">
                  {t("dropdown.upgradeStartsFrom", {
                    plan: PLAN_LABELS[upgradeSuccess.plan],
                    date: new Date(upgradeSuccess.renewsAt).toLocaleDateString(intlLocale),
                  })}
                </p>
              </div>
            ) : showUpgrade ? (
              <div className="mx-2 my-1 rounded-lg border border-slate-700/60 bg-surface-card overflow-hidden">
                <div className="flex items-center justify-between px-3 py-2 border-b border-slate-700/60">
                  <p className="text-xs font-semibold text-zinc-300">{t("dropdown.upgradeTitle")}</p>
                  <button onClick={() => setShowUpgrade(false)} className="text-zinc-500 hover:text-zinc-300"><X size={13} /></button>
                </div>
                <p className="text-[11px] text-zinc-500 px-3 pt-2 pb-1">{t("dropdown.upgradeHint")}</p>
                {previewError && (
                  <p className="text-[11px] text-red-400 px-3 py-1">{previewError}</p>
                )}
                {UPGRADE_OPTIONS.map((opt) => (
                  <button
                    key={opt.plan}
                    onClick={() => handleUpgrade(opt.plan)}
                    disabled={!!previewLoading}
                    className={cn(
                      "w-full flex items-center justify-between px-3 py-2.5 hover:bg-primary-500/10 transition-colors border-t border-slate-700/40",
                      previewLoading === opt.plan && "opacity-60"
                    )}
                  >
                    <div className="text-left">
                      <p className="text-xs font-semibold text-zinc-200">{opt.label}</p>
                      <p className="text-[10px] text-zinc-500">{opt.monthly}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs font-bold text-primary-400">{opt.price}</p>
                      <p className="text-[10px] text-zinc-500">{opt.per}</p>
                    </div>
                  </button>
                ))}
              </div>
            ) : (
              <button
                onClick={() => setShowUpgrade(true)}
                className="w-full flex items-center gap-3 px-4 py-2.5 rounded-lg hover:bg-primary-500/10 transition-colors group"
              >
                <TrendingUp className="w-4 h-4 text-primary-400/70 group-hover:text-primary-400 transition-colors" />
                <span className="text-sm text-primary-300 group-hover:text-primary-200">{t("dropdown.upgradeTitle")}</span>
              </button>
            )}
          </>
        )}
        <Link
          href="/settings"
          onClick={onClose}
          className="flex items-center gap-3 px-4 py-2.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors group"
        >
          <Settings className="w-4 h-4 text-zinc-400 group-hover:text-primary-400 transition-colors" />
          <span className="text-sm text-zinc-700 dark:text-zinc-300 group-hover:text-zinc-900 dark:group-hover:text-zinc-100">{t("dropdown.settings")}</span>
        </Link>
        <button
          onClick={() => onBugReport?.()}
          className="w-full flex items-center gap-3 px-4 py-2.5 rounded-lg hover:bg-orange-500/10 transition-colors group"
        >
          <Bug className="w-4 h-4 text-zinc-400 group-hover:text-orange-400 transition-colors" />
          <span className="text-sm text-zinc-700 dark:text-zinc-300 group-hover:text-orange-400">{t("dropdown.supportBug")}</span>
        </button>
        <div className="mx-3 my-1 border-t border-zinc-200 dark:border-zinc-700/60" />
        <button
          onClick={onLogout}
          className="w-full flex items-center gap-3 px-4 py-2.5 rounded-lg hover:bg-red-500/10 transition-colors group"
        >
          <LogOut className="w-4 h-4 text-zinc-400 group-hover:text-red-400 transition-colors" />
          <span className="text-sm text-zinc-600 dark:text-zinc-300 group-hover:text-red-400">{t("dropdown.logout")}</span>
        </button>
      </div>

      {confirmModal && (
        <UpgradeConfirmModal
          isOpen={!!confirmModal}
          onClose={() => !upgradeLoading && setConfirmModal(null)}
          onConfirm={handleConfirmUpgrade}
          loading={!!upgradeLoading}
          currentPlan={confirmModal.currentPlan}
          newPlan={confirmModal.newPlan}
          priceCents={confirmModal.amountCents}
          renewsAt={confirmModal.renewsAt}
          cardBrand={confirmModal.cardBrand}
          cardLast4={confirmModal.cardLast4}
        />
      )}
    </div>
  );
}
