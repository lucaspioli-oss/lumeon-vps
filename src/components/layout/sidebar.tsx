"use client";

import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { useTab, type TabId, PATH_TO_TAB } from "@/contexts/tab-context";
import { useEnabledModules } from "@/lib/hooks/use-enabled-modules";
import {
  Home,
  Calendar,
  CalendarClock,
  DollarSign,
  UtensilsCrossed,
  Castle,
  Wrench,
  Shield,
  Settings,
  Dumbbell,
  GraduationCap,
  Users,
} from "lucide-react";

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

const navItemsTop: { tab: TabId; icon: typeof Home; key: string }[] = [
  { tab: "home", icon: Home, key: "home" },
  { tab: "month", icon: Calendar, key: "month" },
  { tab: "agenda", icon: CalendarClock, key: "agenda" },
  { tab: "finance", icon: DollarSign, key: "finance" },
  { tab: "meals", icon: UtensilsCrossed, key: "meals" },
  { tab: "training", icon: Dumbbell, key: "training" },
  { tab: "estudos", icon: GraduationCap, key: "estudos" },
];

const navItemsBottom: { tab: TabId; icon: typeof Home; key: string }[] = [
  { tab: "tools", icon: Wrench, key: "tools" },
  { tab: "room", icon: Castle, key: "room" },
];

interface SidebarProps {
  isAdmin?: boolean;
}

export function Sidebar({ isAdmin }: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const t = useTranslations("nav");
  const tLayout = useTranslations("layout");
  const tabCtx = useTab();
  const { isNavTabEnabled } = useEnabledModules();
  const [hovered, setHovered] = useState(false);

  const visibleItemsTop = navItemsTop.filter((item) => isNavTabEnabled(item.tab));
  const visibleItemsBottom = navItemsBottom.filter((item) => isNavTabEnabled(item.tab));

  const publicRoutes = ["/welcome", "/login", "/cadastro", "/bem-vindo", "/assinatura", "/checkout-sucesso"];
  if (publicRoutes.includes(pathname) || pathname.startsWith("/quiz") || pathname.startsWith("/lp")) return null;

  const isTabRoute = !!PATH_TO_TAB[pathname];
  const expanded = hovered;

  const handleTabClick = (tab: TabId) => {
    tabCtx.setActiveTab(tab);
    if (!isTabRoute) {
      router.push(TAB_TO_PATH[tab]);
    }
  };

  return (
    <aside
      data-collapsed={!expanded}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className={cn(
        "hidden lg:flex flex-col fixed left-0 top-0 bottom-0 z-40",
        "bg-white dark:bg-surface-card border-r border-zinc-200 dark:border-slate-700/60",
        "transition-all duration-300 ease-in-out",
        expanded ? "w-[220px] shadow-xl" : "w-[68px]"
      )}
    >
      {/* Nav items */}
      <nav className="flex-1 py-3 px-2 space-y-1 overflow-y-auto">
        {visibleItemsTop.map((item) => {
          const isActive = isTabRoute
            ? tabCtx.activeTab === item.tab
            : pathname === TAB_TO_PATH[item.tab];

          return (
            <button
              key={item.tab}
              id={`tutorial-nav-${item.tab}`}
              onClick={() => handleTabClick(item.tab)}
              title={!expanded ? t(item.key) : undefined}
              aria-label={t(item.key)}
              className={cn(
                "flex items-center gap-3 w-full rounded-xl transition-all duration-200 min-h-[44px]",
                expanded ? "px-3" : "justify-center px-2",
                isActive
                  ? "bg-primary-100 dark:bg-primary-950/40 text-primary-700 dark:text-primary-300 font-semibold"
                  : "text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800/60 hover:text-zinc-900 dark:hover:text-zinc-200"
              )}
            >
              <item.icon className="w-5 h-5 flex-shrink-0" />
              {expanded && (
                <span className="text-sm truncate">{t(item.key)}</span>
              )}
            </button>
          );
        })}

        {/* Comunidade — sistema obrigatório (entre Treino e Ferramentas) */}
        <Link
          href="/comunidade"
          id="tutorial-nav-communities"
          title={!expanded ? t("community") : undefined}
          aria-label={t("community")}
          className={cn(
            "flex items-center gap-3 w-full rounded-xl transition-all duration-200 min-h-[44px]",
            expanded ? "px-3" : "justify-center px-2",
            pathname.startsWith("/comunidade") || pathname.startsWith("/communities")
              ? "bg-primary-100 dark:bg-primary-950/40 text-primary-700 dark:text-primary-300 font-semibold"
              : "text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800/60 hover:text-zinc-900 dark:hover:text-zinc-200"
          )}
        >
          <Users className="w-5 h-5 flex-shrink-0" />
          {expanded && <span className="text-sm truncate">{t("community")}</span>}
        </Link>

        {visibleItemsBottom.map((item) => {
          const isActive = isTabRoute
            ? tabCtx.activeTab === item.tab
            : pathname === TAB_TO_PATH[item.tab];

          return (
            <button
              key={item.tab}
              id={`tutorial-nav-${item.tab}`}
              onClick={() => handleTabClick(item.tab)}
              title={!expanded ? t(item.key) : undefined}
              aria-label={t(item.key)}
              className={cn(
                "flex items-center gap-3 w-full rounded-xl transition-all duration-200 min-h-[44px]",
                expanded ? "px-3" : "justify-center px-2",
                isActive
                  ? "bg-primary-100 dark:bg-primary-950/40 text-primary-700 dark:text-primary-300 font-semibold"
                  : "text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800/60 hover:text-zinc-900 dark:hover:text-zinc-200"
              )}
            >
              <item.icon className="w-5 h-5 flex-shrink-0" />
              {expanded && (
                <span className="text-sm truncate">{t(item.key)}</span>
              )}
            </button>
          );
        })}

        {isAdmin && (
          <a
            href="/admin"
            target="_blank"
            rel="noopener noreferrer"
            title={!expanded ? "Admin" : undefined}
            aria-label="Admin"
            className={cn(
              "flex items-center gap-3 w-full rounded-xl transition-all duration-200 min-h-[44px]",
              expanded ? "px-3" : "justify-center px-2",
              "text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800/60 hover:text-zinc-900 dark:hover:text-zinc-200"
            )}
          >
            <Shield className="w-5 h-5 flex-shrink-0" />
            {expanded && <span className="text-sm truncate">Admin</span>}
          </a>
        )}
      </nav>

      {/* Bottom actions */}
      <div className="border-t border-zinc-200 dark:border-slate-700/60 p-2 space-y-1">
        {/* Settings */}
        <Link
          href="/settings"
          aria-label={tLayout("settings")}
          className={cn(
            "flex items-center gap-3 w-full rounded-xl transition-all duration-200 min-h-[44px]",
            expanded ? "px-3" : "justify-center px-2",
            pathname === "/settings"
              ? "bg-primary-100 dark:bg-primary-950/40 text-primary-700 dark:text-primary-300"
              : "text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800/60"
          )}
        >
          <Settings className="w-5 h-5 flex-shrink-0" />
          {expanded && <span className="text-sm">{tLayout("settings")}</span>}
        </Link>
      </div>
    </aside>
  );
}
