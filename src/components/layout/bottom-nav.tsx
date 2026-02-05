"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { Home, CheckSquare, Calendar, BarChart3, DollarSign, UtensilsCrossed } from "lucide-react";

const navItems = [
  { href: "/", icon: Home, label: "Hoje" },
  { href: "/tasks", icon: CheckSquare, label: "Tarefas" },
  { href: "/month", icon: Calendar, label: "Mês" },
  { href: "/finance", icon: DollarSign, label: "Finanças" },
  { href: "/meals", icon: UtensilsCrossed, label: "Refeições" },
  { href: "/analytics", icon: BarChart3, label: "Análises" },
];

export function BottomNav() {
  const pathname = usePathname();

  // Rotas públicas onde não deve aparecer a navegação
  const publicRoutes = ["/welcome", "/login", "/cadastro"];
  const isPublicRoute = publicRoutes.includes(pathname);

  // Não renderizar nada em rotas públicas
  if (isPublicRoute) {
    return null;
  }

  return (
    <nav className="fixed bottom-0 left-0 right-0 bg-white dark:bg-zinc-900 border-t border-zinc-200 dark:border-zinc-800 z-40 overflow-x-auto scrollbar-hide">
      <div className="max-w-4xl mx-auto flex items-center justify-start md:justify-around py-2 px-2 gap-1 min-w-fit">
        {navItems.map((item) => {
          const isActive = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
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
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
