"use client";

import { usePathname, useRouter } from "next/navigation";
import { cn } from "@/lib/utils";
import { useTab, type TabId, PATH_TO_TAB } from "@/contexts/tab-context";
import { Home, Calendar, BarChart3, DollarSign, UtensilsCrossed, Wrench, Shield } from "lucide-react";

const TAB_TO_PATH: Record<TabId, string> = {
  home: "/",
  month: "/month",
  finance: "/finance",
  meals: "/meals",
  analytics: "/analytics",
  tools: "/tools",
};

const navItems: { tab: TabId; icon: typeof Home; label: string }[] = [
  { tab: "home", icon: Home, label: "Hoje" },
  { tab: "month", icon: Calendar, label: "Mês" },
  { tab: "finance", icon: DollarSign, label: "Finanças" },
  { tab: "meals", icon: UtensilsCrossed, label: "Refeições" },
  { tab: "analytics", icon: BarChart3, label: "Análises" },
  { tab: "tools", icon: Wrench, label: "Ferramentas" },
];

interface BottomNavProps {
  isAdmin?: boolean;
}

export function BottomNav({ isAdmin }: BottomNavProps) {
  const pathname = usePathname();
  const router = useRouter();
  const tabCtx = useTab();

  // Rotas públicas onde não deve aparecer a navegação
  const publicRoutes = ["/welcome", "/login", "/cadastro"];
  const isPublicRoute = publicRoutes.includes(pathname);

  if (isPublicRoute) return null;

  // Se estamos numa rota que não é tab (ex: /settings, /profile), usar router.push
  const isTabRoute = !!PATH_TO_TAB[pathname];
  const isAdminRoute = pathname === "/admin";

  const handleTabClick = (tab: TabId) => {
    if (isTabRoute) {
      // Já estamos numa rota de tab — troca instantânea via context
      tabCtx.setActiveTab(tab);
    } else {
      // Estamos em /settings, /profile etc — precisa navegar de verdade
      router.push(TAB_TO_PATH[tab]);
    }
  };

  return (
    <nav className="fixed bottom-0 left-0 right-0 bg-white dark:bg-zinc-900 border-t border-zinc-200 dark:border-zinc-800 z-40 overflow-x-auto scrollbar-hide">
      <div className="max-w-4xl mx-auto flex items-center justify-start lg:justify-around py-2 px-2 gap-1 min-w-fit">
        {navItems.map((item) => {
          const isActive = isTabRoute
            ? tabCtx.activeTab === item.tab
            : false;

          return (
            <button
              key={item.tab}
              onClick={() => handleTabClick(item.tab)}
              className={cn(
                "flex flex-col items-center gap-0.5 px-3 py-2 rounded-xl transition-colors flex-shrink-0 min-w-[60px]",
                isActive
                  ? "text-primary-600 dark:text-primary-400 bg-primary-50 dark:bg-primary-950/30"
                  : "text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300"
              )}
            >
              <item.icon className="w-5 h-5 flex-shrink-0" />
              <span className="text-[10px] font-medium whitespace-nowrap truncate max-w-[60px]" title={item.label}>
                {item.label}
              </span>
            </button>
          );
        })}

        {isAdmin && (
          <button
            onClick={() => router.push("/admin")}
            className={cn(
              "flex flex-col items-center gap-0.5 px-3 py-2 rounded-xl transition-colors flex-shrink-0 min-w-[60px]",
              isAdminRoute
                ? "text-primary-600 dark:text-primary-400 bg-primary-50 dark:bg-primary-950/30"
                : "text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300"
            )}
          >
            <Shield className="w-5 h-5 flex-shrink-0" />
            <span className="text-[10px] font-medium whitespace-nowrap">Admin</span>
          </button>
        )}
      </div>
    </nav>
  );
}
