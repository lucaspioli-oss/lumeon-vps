"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { CheckCircle2, ArrowRight, Mail } from "lucide-react";

export default function CheckoutSucessoPage() {
  const t = useTranslations("subscription.checkoutSuccess");
  const [isLoggedIn, setIsLoggedIn] = useState<boolean | null>(null);
  const router = useRouter();

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const statusRes = await fetch("/api/stripe/status");
        if (cancelled) return;
        if (statusRes.status === 401) {
          setIsLoggedIn(false);
          return;
        }
        setIsLoggedIn(true);
        // Se logado mas não completou onboarding, redireciona automaticamente
        const modulesRes = await fetch("/api/user/modules");
        if (!modulesRes.ok) return;
        const data = await modulesRes.json();
        if (!data.onboardingCompleted) {
          router.replace("/bem-vindo");
        }
      } catch {
        if (!cancelled) setIsLoggedIn(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [router]);

  return (
    <div className="min-h-screen bg-surface-base text-white flex items-center justify-center px-4">
      <div className="max-w-md w-full text-center">
        <Image
          src="/logo-lumeon.png"
          alt="Lumeon"
          width={400}
          height={80}
          className="h-8 w-auto mx-auto mb-8 opacity-80"
        />

        <div className="w-20 h-20 rounded-full bg-green-500/10 border-2 border-green-500/30 flex items-center justify-center mx-auto mb-6">
          <CheckCircle2 className="w-10 h-10 text-green-400" />
        </div>

        <h1 className="text-2xl font-bold mb-3">{t("title")}</h1>
        <p className="text-[#8A8F98] mb-8">
          {t("subtitle")}
        </p>

        {isLoggedIn === null ? (
          <div className="w-8 h-8 border-2 border-primary-500 border-t-transparent rounded-full animate-spin mx-auto" />
        ) : isLoggedIn ? (
          <Link
            href="/"
            className={cn(
              "w-full inline-flex items-center justify-center gap-2 font-semibold rounded-xl transition-all duration-200",
              "bg-primary-600 text-white hover:bg-primary-700 shadow-lg shadow-primary-500/25",
              "px-6 py-3.5 text-base active:scale-[0.98]",
            )}
          >
            {t("goToDashboard")}
            <ArrowRight size={18} />
          </Link>
        ) : (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-primary-500/5 border border-primary-500/20">
              <Mail className="w-6 h-6 text-primary-400 mx-auto mb-2" />
              <p className="text-sm text-[#8A8F98]">
                {t("checkEmail")}
              </p>
            </div>
            <Link
              href="/login"
              className={cn(
                "w-full inline-flex items-center justify-center gap-2 font-semibold rounded-xl transition-all duration-200",
                "bg-primary-600 text-white hover:bg-primary-700 shadow-lg shadow-primary-500/25",
                "px-6 py-3.5 text-base active:scale-[0.98]",
              )}
            >
              {t("login")}
              <ArrowRight size={18} />
            </Link>
            <p className="text-xs text-[#8A8F98]">
              {t("firstAccessHint")}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
