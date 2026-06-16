"use client";

import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { locales, localeNames, localeFlags, type Locale } from "@/i18n/config";
import { setLocale } from "@/i18n/actions";

/**
 * Seletor de idioma compacto para o header: mostra a bandeira atual e,
 * ao clicar, abre um dropdown com as bandeiras + nomes dos idiomas.
 * Discreto, mas acessível de qualquer página logada.
 */
export function LanguageSwitcherCompact() {
  const current = useLocale() as Locale;
  const t = useTranslations("settings");
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  function change(locale: Locale) {
    if (locale === current || pending) {
      setIsOpen(false);
      return;
    }
    startTransition(async () => {
      await setLocale(locale);
      router.refresh();
      setIsOpen(false);
    });
  }

  // Click outside to close
  useEffect(() => {
    if (!isOpen) return;
    function handleMouseDown(e: MouseEvent) {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node) &&
        buttonRef.current &&
        !buttonRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleMouseDown);
    return () => document.removeEventListener("mousedown", handleMouseDown);
  }, [isOpen]);

  return (
    <div className="relative">
      <button
        ref={buttonRef}
        onClick={() => setIsOpen((v) => !v)}
        disabled={pending}
        className={cn(
          "p-2.5 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors min-w-[44px] min-h-[44px] flex items-center justify-center gap-1",
          pending && "opacity-60",
        )}
        title={t("language")}
        aria-label={t("language")}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
      >
        <span className="text-lg leading-none">{localeFlags[current]}</span>
        <svg
          className={cn("w-3 h-3 text-zinc-400 transition-transform", isOpen && "rotate-180")}
          viewBox="0 0 12 12"
          fill="none"
          aria-hidden="true"
        >
          <path d="M3 4.5L6 7.5L9 4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {isOpen && (
        <div
          ref={dropdownRef}
          role="listbox"
          className="absolute top-full right-0 mt-2 w-44 bg-white dark:bg-surface-card border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-2xl z-50 p-1.5 animate-in slide-in-from-top-2 duration-200"
        >
          {locales.map((locale) => {
            const active = locale === current;
            return (
              <button
                key={locale}
                type="button"
                role="option"
                aria-selected={active}
                onClick={() => change(locale)}
                disabled={pending}
                className={cn(
                  "flex items-center gap-2.5 w-full rounded-xl px-3 py-2 text-left transition-colors",
                  active
                    ? "bg-primary-500/10 text-zinc-900 dark:text-zinc-100"
                    : "text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800/50",
                )}
              >
                <span className="text-lg leading-none">{localeFlags[locale]}</span>
                <span className="flex-1 text-sm font-medium">{localeNames[locale]}</span>
                {active && <Check className="w-4 h-4 text-primary-500" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
