"use client";

import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { useTab, type TabId, PATH_TO_TAB } from "@/contexts/tab-context";
import {
  Home, Calendar, CalendarClock, DollarSign, UtensilsCrossed,
  Castle, Wrench, Shield, Dumbbell, GraduationCap, Plus, Users,
} from "lucide-react";
import { useEnabledModules } from "@/lib/hooks/use-enabled-modules";
import { AddModuleSheet } from "@/components/modules/add-module-sheet";

const TAB_TO_PATH: Record<TabId, string> = {
  home: "/dash",
  month: "/month",
  agenda: "/agenda",
  finance: "/finance",
  meals: "/meals",
  room: "/room",
  tools: "/tools",
  training: "/training",
  estudos: "/estudos",
};

const navItems: { tab: TabId; icon: typeof Home; key: string }[] = [
  { tab: "home", icon: Home, key: "home" },
  { tab: "month", icon: Calendar, key: "month" },
  { tab: "agenda", icon: CalendarClock, key: "agenda" },
  { tab: "finance", icon: DollarSign, key: "finance" },
  { tab: "meals", icon: UtensilsCrossed, key: "meals" },
  { tab: "room", icon: Castle, key: "room" },
  { tab: "tools", icon: Wrench, key: "tools" },
  { tab: "training", icon: Dumbbell, key: "training" },
  { tab: "estudos", icon: GraduationCap, key: "estudos" },
];

interface BottomNavProps {
  isAdmin?: boolean;
}

export function BottomNav({ isAdmin }: BottomNavProps) {
  const pathname = usePathname();
  const router = useRouter();
  const t = useTranslations("nav");
  const tabCtx = useTab();
  const { isNavTabEnabled, enabled } = useEnabledModules();
  const [addSheetOpen, setAddSheetOpen] = useState(false);

  // Rotas públicas onde não deve aparecer a navegação
  const publicRoutes = ["/welcome", "/login", "/cadastro", "/bem-vindo", "/assinatura", "/checkout-sucesso"];
  const isPublicRoute = publicRoutes.includes(pathname) || pathname.startsWith("/quiz") || pathname.startsWith("/lp");

  if (isPublicRoute) return null;

  // Se estamos numa rota que não é tab (ex: /settings, /profile), usar router.push
  const isTabRoute = !!PATH_TO_TAB[pathname];

  const handleTabClick = (tab: TabId) => {
    tabCtx.setActiveTab(tab);
    if (!isTabRoute) {
      router.push(TAB_TO_PATH[tab]);
    }
  };

  const visibleItems = navItems.filter((item) => isNavTabEnabled(item.tab));
  // Mostra "+" apenas se houver módulos disponíveis pra adicionar (8 = total de módulos)
  const canAddMore = enabled.length < 8;

  return (
    <>
      <nav className="fixed bottom-0 left-0 right-0 bg-white dark:bg-surface-card border-t border-zinc-200 dark:border-slate-700/60 z-40 lg:hidden pb-[env(safe-area-inset-bottom,0px)]">
        <div className="overflow-x-auto scrollbar-hide" style={{ overscrollBehaviorX: "contain" }}>
          <div className="max-w-4xl mx-auto flex items-center justify-start lg:justify-around py-2 px-2 gap-1 min-w-fit">
            {visibleItems.map((item) => {
              const isActive = isTabRoute
                ? tabCtx.activeTab === item.tab
                : false;
              const label = t(item.key);

              return (
                <button
                  key={item.tab}
                  id={`tutorial-nav-${item.tab}`}
                  onClick={() => handleTabClick(item.tab)}
                  aria-label={label}
                  className={cn(
                    "flex flex-col items-center gap-0.5 px-3 py-2 rounded-xl transition-colors flex-shrink-0 min-w-[52px] min-h-[48px] justify-center",
                    isActive
                      ? "text-primary-600 dark:text-primary-400 bg-primary-50 dark:bg-primary-950/30"
                      : "text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300"
                  )}
                >
                  <item.icon className="w-5 h-5 flex-shrink-0" />
                  <span className="text-[11px] font-medium whitespace-nowrap truncate max-w-[56px]" title={label}>
                    {label}
                  </span>
                </button>
              );
            })}

            {/* Comunidade — sistema obrigatório, sempre visível, não é tab do AppShell */}
            <button
              type="button"
              id="tutorial-nav-communities"
              onClick={() => router.push("/comunidade")}
              aria-label={t("community")}
              className={cn(
                "flex flex-col items-center gap-0.5 px-3 py-2 rounded-xl transition-colors flex-shrink-0 min-w-[52px] min-h-[48px] justify-center",
                pathname.startsWith("/comunidade") || pathname.startsWith("/communities")
                  ? "text-primary-600 dark:text-primary-400 bg-primary-50 dark:bg-primary-950/30"
                  : "text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300"
              )}
            >
              <Users className="w-5 h-5 flex-shrink-0" />
              <span className="text-[11px] font-medium whitespace-nowrap">{t("community")}</span>
            </button>

            {canAddMore && (
              <button
                id="tutorial-add-module"
                onClick={() => setAddSheetOpen(true)}
                aria-label={t("addModule")}
                className={cn(
                  "flex flex-col items-center gap-0.5 px-3 py-2 rounded-xl transition-colors flex-shrink-0 min-w-[52px] min-h-[48px] justify-center",
                  "text-primary-500/70 hover:text-primary-400 hover:bg-primary-500/5",
                  "border border-dashed border-primary-500/20",
                )}
              >
                <Plus className="w-5 h-5 flex-shrink-0" />
                <span className="text-[11px] font-medium whitespace-nowrap">{t("add")}</span>
              </button>
            )}

            {isAdmin && (
              <a
                href="/admin"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Admin"
                className={cn(
                  "flex flex-col items-center gap-0.5 px-3 py-2 rounded-xl transition-colors flex-shrink-0 min-w-[52px] min-h-[48px] justify-center",
                  "text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300"
                )}
              >
                <Shield className="w-5 h-5 flex-shrink-0" />
                <span className="text-[11px] font-medium whitespace-nowrap">Admin</span>
              </a>
            )}
          </div>
        </div>
        {/* Scroll fade indicator */}
        <div className="pointer-events-none absolute right-0 top-0 bottom-0 w-6 bg-gradient-to-l from-white dark:from-surface-card to-transparent lg:hidden" />
      </nav>

      <AddModuleSheet open={addSheetOpen} onClose={() => setAddSheetOpen(false)} />
    </>
  );
}
