"use client";

import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { useTab, type TabId, PATH_TO_TAB } from "@/contexts/tab-context";
import { useTheme } from "@/contexts/theme-context";
import {
  Home,
  Calendar,
  CalendarClock,
  DollarSign,
  UtensilsCrossed,
  Castle,
  Wrench,
  Shield,
  Sun,
  Moon,
  Settings,
  Dumbbell,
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
};

const navItems: { tab: TabId; icon: typeof Home; label: string }[] = [
  { tab: "home", icon: Home, label: "Hoje" },
  { tab: "month", icon: Calendar, label: "Mês" },
  { tab: "agenda", icon: CalendarClock, label: "Agenda" },
  { tab: "finance", icon: DollarSign, label: "Finanças" },
  { tab: "meals", icon: UtensilsCrossed, label: "Refeições" },
  { tab: "training", icon: Dumbbell, label: "Treino" },
  { tab: "room", icon: Castle, label: "Quarto" },
  { tab: "tools", icon: Wrench, label: "Ferramentas" },
];

interface SidebarProps {
  isAdmin?: boolean;
}

export function Sidebar({ isAdmin }: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const tabCtx = useTab();
  const { colorMode, toggleColorMode } = useTheme();
  const isDark = colorMode === "dark";
  const [hovered, setHovered] = useState(false);

  const publicRoutes = ["/welcome", "/login", "/cadastro", "/bem-vindo", "/assinatura", "/manutencao", "/checkout-sucesso"];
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
        {navItems.map((item) => {
          const isActive = isTabRoute
            ? tabCtx.activeTab === item.tab
            : pathname === TAB_TO_PATH[item.tab];

          return (
            <button
              key={item.tab}
              onClick={() => handleTabClick(item.tab)}
              title={!expanded ? item.label : undefined}
              aria-label={item.label}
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
                <span className="text-sm truncate">{item.label}</span>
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
          aria-label="Configurações"
          className={cn(
            "flex items-center gap-3 w-full rounded-xl transition-all duration-200 min-h-[44px]",
            expanded ? "px-3" : "justify-center px-2",
            pathname === "/settings"
              ? "bg-primary-100 dark:bg-primary-950/40 text-primary-700 dark:text-primary-300"
              : "text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800/60"
          )}
        >
          <Settings className="w-5 h-5 flex-shrink-0" />
          {expanded && <span className="text-sm">Configurações</span>}
        </Link>

        {/* Theme toggle */}
        <button
          onClick={(e) => toggleColorMode(e)}
          aria-label={isDark ? "Modo claro" : "Modo escuro"}
          className={cn(
            "flex items-center gap-3 w-full rounded-xl transition-all duration-200 min-h-[44px]",
            expanded ? "px-3" : "justify-center px-2",
            "text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800/60"
          )}
        >
          {isDark ? <Sun className="w-5 h-5 flex-shrink-0" /> : <Moon className="w-5 h-5 flex-shrink-0" />}
          {expanded && <span className="text-sm">{isDark ? "Modo claro" : "Modo escuro"}</span>}
        </button>
      </div>
    </aside>
  );
}
