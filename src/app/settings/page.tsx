"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Header } from "@/components/layout/header";
import { Card } from "@/components/ui/card";
import {
  User,
  Palette as PaletteIcon,
  Clock,
  UtensilsCrossed,
  Landmark,
  Bell,
  Info,
  LayoutGrid,
  HelpCircle,
  Sparkles,
  ChevronRight,
  type LucideIcon,
} from "lucide-react";
import { useEnabledModules } from "@/lib/hooks/use-enabled-modules";
import { ALL_MODULE_IDS } from "@/lib/modules";

interface MenuItem {
  href: string;
  labelKey: string;
  descriptionKey: string;
  icon: LucideIcon;
  accent: string;
}

const MENU_ITEMS: MenuItem[] = [
  {
    href: "/settings/conta",
    labelKey: "menu.account",
    descriptionKey: "menu.accountDescription",
    icon: User,
    accent: "text-primary-400 bg-primary-500/10 border-primary-500/30",
  },
  {
    href: "/settings/notificacoes",
    labelKey: "menu.notifications",
    descriptionKey: "menu.notificationsDescription",
    icon: Bell,
    accent: "text-green-400 bg-green-500/10 border-green-500/30",
  },
  {
    href: "/settings/dia",
    labelKey: "menu.day",
    descriptionKey: "menu.dayDescription",
    icon: Clock,
    accent: "text-amber-400 bg-amber-500/10 border-amber-500/30",
  },
  {
    href: "/settings/refeicoes",
    labelKey: "menu.meals",
    descriptionKey: "menu.mealsDescription",
    icon: UtensilsCrossed,
    accent: "text-orange-400 bg-orange-500/10 border-orange-500/30",
  },
  {
    href: "/settings/financas",
    labelKey: "menu.finances",
    descriptionKey: "menu.financesDescription",
    icon: Landmark,
    accent: "text-emerald-400 bg-emerald-500/10 border-emerald-500/30",
  },
  {
    href: "/settings/aparencia",
    labelKey: "menu.appearance",
    descriptionKey: "menu.appearanceDescription",
    icon: PaletteIcon,
    accent: "text-violet-400 bg-violet-500/10 border-violet-500/30",
  },
  {
    href: "/settings/sobre",
    labelKey: "menu.about",
    descriptionKey: "menu.aboutDescription",
    icon: Info,
    accent: "text-cyan-400 bg-cyan-500/10 border-cyan-500/30",
  },
];

export default function SettingsMenuPage() {
  const t = useTranslations("settings");
  return (
    <>
      <Header title={t("title")} />
      <main className="max-w-md lg:max-w-2xl mx-auto px-4 lg:px-6 py-6 pb-32 space-y-6">
        <SeuLumeonCard />

        <Card className="p-2">
          <nav className="divide-y divide-slate-700/40">
            {MENU_ITEMS.map((item) => (
              <MenuItemRow key={item.href} {...item} />
            ))}
          </nav>
        </Card>
      </main>
    </>
  );
}

function MenuItemRow({ href, labelKey, descriptionKey, icon: Icon, accent }: MenuItem) {
  const t = useTranslations("settings");
  return (
    <Link
      href={href}
      className="flex items-center gap-3 px-2 py-3 first:pt-2 last:pb-2 group hover:bg-surface-elevated/40 rounded-xl transition-colors"
    >
      <div
        className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${accent}`}
      >
        <Icon className="w-5 h-5" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
          {t(labelKey)}
        </p>
        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 truncate">
          {t(descriptionKey)}
        </p>
      </div>
      <ChevronRight className="w-4 h-4 text-zinc-400 group-hover:text-primary-400 transition-colors shrink-0" />
    </Link>
  );
}

/* ------------------------------------------------------------------ */
/*  Card "Seu Lumeon" — Meus Módulos + Refazer Tutorial                */
/* ------------------------------------------------------------------ */

function SeuLumeonCard() {
  const t = useTranslations("settings");
  const router = useRouter();
  const { enabled, isLoading } = useEnabledModules();
  const [restarting, setRestarting] = useState(false);

  const handleRestart = () => {
    setRestarting(true);
    // Navega primeiro para que o DOM de /dash esteja montado quando o
    // tutorial-context disparar o restart via query param. Sem isso, o
    // primeiro measureTarget roda antes do header/nav existirem.
    router.push("/dash?restartTutorial=1");
  };

  const activeCount = enabled.length;
  const totalCount = ALL_MODULE_IDS.length;

  return (
    <Card className="p-4">
      <div className="flex items-center gap-2 mb-4">
        <Sparkles className="w-5 h-5 text-primary-500" />
        <h3 className="font-semibold text-zinc-900 dark:text-zinc-100">
          {t("yourLumeon.title")}
        </h3>
      </div>

      <button
        onClick={() => router.push("/settings/modulos")}
        className="w-full flex items-center gap-3 p-3 rounded-xl bg-zinc-100 dark:bg-surface-elevated hover:bg-zinc-200 dark:hover:bg-surface-card border border-transparent hover:border-primary-500/30 transition-all text-left group"
      >
        <div className="w-10 h-10 rounded-lg bg-primary-500/10 border border-primary-500/30 flex items-center justify-center shrink-0">
          <LayoutGrid className="w-5 h-5 text-primary-400" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            {t("yourLumeon.myModules")}
          </p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            {isLoading
              ? t("yourLumeon.loading")
              : t("yourLumeon.modulesActive", { active: activeCount, total: totalCount })}
          </p>
        </div>
        <ChevronRight className="w-4 h-4 text-zinc-400 group-hover:text-primary-400 transition-colors shrink-0" />
      </button>

      <button
        onClick={handleRestart}
        disabled={restarting}
        className="w-full flex items-center gap-3 p-3 mt-2 rounded-xl bg-zinc-100 dark:bg-surface-elevated hover:bg-zinc-200 dark:hover:bg-surface-card border border-transparent hover:border-primary-500/30 transition-all text-left group disabled:opacity-60"
      >
        <div className="w-10 h-10 rounded-lg bg-primary-500/10 border border-primary-500/30 flex items-center justify-center shrink-0">
          <HelpCircle className="w-5 h-5 text-primary-400" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            {t("yourLumeon.redoTour")}
          </p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            {restarting
              ? t("yourLumeon.opening")
              : t("yourLumeon.redoTourDescription")}
          </p>
        </div>
        <ChevronRight className="w-4 h-4 text-zinc-400 group-hover:text-primary-400 transition-colors shrink-0" />
      </button>
    </Card>
  );
}
