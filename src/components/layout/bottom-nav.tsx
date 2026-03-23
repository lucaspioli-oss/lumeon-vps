"use client";

import { usePathname, useRouter } from "next/navigation";
import { cn } from "@/lib/utils";
import { useTab, type TabId, PATH_TO_TAB } from "@/contexts/tab-context";
import { Home, Calendar, CalendarClock, DollarSign, UtensilsCrossed, Castle, Wrench, Shield, Dumbbell } from "lucide-react";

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
  { tab: "room", icon: Castle, label: "Quarto" },
  { tab: "tools", icon: Wrench, label: "Ferramentas" },
  { tab: "training", icon: Dumbbell, label: "Treino" },
];

interface BottomNavProps {
  isAdmin?: boolean;
}

export function BottomNav({ isAdmin }: BottomNavProps) {
  const pathname = usePathname();
  const router = useRouter();
  const tabCtx = useTab();

  // Rotas públicas onde não deve aparecer a navegação
  const publicRoutes = ["/welcome", "/login", "/cadastro", "/bem-vindo", "/assinatura", "/manutencao", "/checkout-sucesso"];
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

  return (
    <nav className="fixed bottom-0 left-0 right-0 bg-white dark:bg-surface-card border-t border-zinc-200 dark:border-slate-700/60 z-40 lg:hidden pb-[env(safe-area-inset-bottom,0px)]">
      <div className="overflow-x-auto scrollbar-hide" style={{ overscrollBehaviorX: "contain" }}>
      <div className="max-w-4xl mx-auto flex items-center justify-start lg:justify-around py-2 px-2 gap-1 min-w-fit">
        {navItems.map((item) => {
          const isActive = isTabRoute
            ? tabCtx.activeTab === item.tab
            : false;

          return (
            <button
              key={item.tab}
              id={`tutorial-nav-${item.tab}`}
              onClick={() => handleTabClick(item.tab)}
              aria-label={item.label}
              className={cn(
                "flex flex-col items-center gap-0.5 px-3 py-2 rounded-xl transition-colors flex-shrink-0 min-w-[52px] min-h-[48px] justify-center",
                isActive
                  ? "text-primary-600 dark:text-primary-400 bg-primary-50 dark:bg-primary-950/30"
                  : "text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300"
              )}
            >
              <item.icon className="w-5 h-5 flex-shrink-0" />
              <span className="text-[11px] font-medium whitespace-nowrap truncate max-w-[56px]" title={item.label}>
                {item.label}
              </span>
            </button>
          );
        })}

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
  );
}
