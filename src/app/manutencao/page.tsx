"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Card } from "@/components/ui/card";
import { AlertTriangle, LogIn } from "lucide-react";
import { signOut } from "next-auth/react";
import { DotSpinner } from "@/components/ui/dot-spinner";

export default function ManutencaoPage() {
  const t = useTranslations("system");
  const [loading, setLoading] = useState(false);

  const handleLogin = async () => {
    setLoading(true);
    await signOut({ redirect: false });
    window.location.href = "/login";
  };

  return (
    <div className="min-h-screen bg-surface-base flex items-center justify-center p-4">
      <Card className="w-full max-w-lg p-8 space-y-6 text-center">
        <div className="mx-auto w-16 h-16 bg-orange-500/20 rounded-2xl flex items-center justify-center">
          <AlertTriangle className="w-8 h-8 text-orange-400" />
        </div>

        <div>
          <h1 className="text-2xl font-bold text-zinc-800 dark:text-zinc-100 mb-3">
            {t("maintenance.title")}
          </h1>
          <p className="text-zinc-500 dark:text-zinc-400 leading-relaxed">
            {t.rich("maintenance.intro", {
              strong: (chunks) => <strong className="text-zinc-200">{chunks}</strong>,
            })}
          </p>
        </div>

        <div className="bg-zinc-800/50 rounded-xl p-4 text-left space-y-2">
          <p className="text-sm text-zinc-300 font-medium">{t("maintenance.meansTitle")}</p>
          <ul className="text-sm text-zinc-400 space-y-1 list-disc list-inside leading-relaxed">
            <li>{t("maintenance.means1")}</li>
            <li>{t("maintenance.means2")}</li>
            <li>{t("maintenance.means3")}</li>
          </ul>
        </div>

        <button
          onClick={handleLogin}
          disabled={loading}
          className="flex items-center justify-center gap-2 w-full px-6 py-3 bg-primary-600 text-white font-medium rounded-xl hover:bg-primary-700 transition-colors disabled:opacity-50"
        >
          {loading ? <DotSpinner size="sm" /> : <LogIn className="w-5 h-5" />}
          {t("maintenance.login")}
        </button>

        <p className="text-xs text-zinc-500 leading-relaxed">
          {t("maintenance.apology")}
        </p>
      </Card>
    </div>
  );
}
