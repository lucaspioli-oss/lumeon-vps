"use client";

import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { locales, localeNames, localeFlags, type Locale } from "@/i18n/config";
import { setLocale } from "@/i18n/actions";

export function LanguageSelector() {
  const current = useLocale();
  const t = useTranslations("settings");
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function change(locale: Locale) {
    if (locale === current || pending) return;
    startTransition(async () => {
      await setLocale(locale);
      router.refresh();
    });
  }

  return (
    <div>
      <h3 className="text-sm font-semibold text-zinc-200">{t("language")}</h3>
      <p className="text-xs text-zinc-500 mt-0.5 mb-3">{t("languageDescription")}</p>
      <div className="flex flex-col gap-2">
        {locales.map((locale) => {
          const active = locale === current;
          return (
            <button
              key={locale}
              type="button"
              onClick={() => change(locale)}
              disabled={pending}
              className={cn(
                "flex items-center gap-3 rounded-xl border px-4 py-3 text-left transition-colors",
                active
                  ? "border-primary-500/60 bg-primary-500/10 text-zinc-100"
                  : "border-slate-700/60 bg-surface-card text-zinc-300 hover:border-slate-600 hover:bg-surface-elevated",
                pending && "opacity-60",
              )}
            >
              <span className="text-xl leading-none">{localeFlags[locale]}</span>
              <span className="flex-1 text-sm font-medium">{localeNames[locale]}</span>
              {active && <Check className="h-4 w-4 text-primary-400" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}
