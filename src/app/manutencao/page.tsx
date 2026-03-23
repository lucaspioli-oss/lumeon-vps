"use client";

import { useState } from "react";
import { Card } from "@/components/ui/card";
import { AlertTriangle, LogIn } from "lucide-react";
import { signOut } from "next-auth/react";
import { DotSpinner } from "@/components/ui/dot-spinner";

export default function ManutencaoPage() {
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
            Aviso importante
          </h1>
          <p className="text-zinc-500 dark:text-zinc-400 leading-relaxed">
            Devido a uma alteração técnica no sistema, os dados cadastrados no dia{" "}
            <strong className="text-zinc-200">16 de março de 2026</strong> foram perdidos.
          </p>
        </div>

        <div className="bg-zinc-800/50 rounded-xl p-4 text-left space-y-2">
          <p className="text-sm text-zinc-300 font-medium">O que isso significa:</p>
          <ul className="text-sm text-zinc-400 space-y-1 list-disc list-inside leading-relaxed">
            <li>Dados anteriores a 16/03 estão intactos</li>
            <li>Hábitos, refeições e tarefas do dia 16/03 foram perdidos</li>
            <li>Sua conta e configurações estão preservadas</li>
          </ul>
        </div>

        <button
          onClick={handleLogin}
          disabled={loading}
          className="flex items-center justify-center gap-2 w-full px-6 py-3 bg-primary-600 text-white font-medium rounded-xl hover:bg-primary-700 transition-colors disabled:opacity-50"
        >
          {loading ? <DotSpinner size="sm" /> : <LogIn className="w-5 h-5" />}
          Fazer login
        </button>

        <p className="text-xs text-zinc-500 leading-relaxed">
          Pedimos sinceras desculpas pelo inconveniente. Estamos trabalhando para garantir que isso não volte a acontecer.
        </p>
      </Card>
    </div>
  );
}
