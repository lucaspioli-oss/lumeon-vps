"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { PluggyConnect } from "react-pluggy-connect";
import { ExternalLink, ArrowRight, Landmark, ShieldCheck, X } from "lucide-react";
import { DotSpinner } from "@/components/ui/dot-spinner";

type PluggyProduct = "ACCOUNTS" | "CREDIT_CARDS" | "TRANSACTIONS" | "IDENTITY" | "INVESTMENTS" | "PAYMENT_DATA" | "LOANS";

const DEFAULT_PRODUCTS: PluggyProduct[] = ["ACCOUNTS", "CREDIT_CARDS", "TRANSACTIONS", "IDENTITY", "INVESTMENTS", "PAYMENT_DATA"];

interface PluggyConnectModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (itemId: string) => void;
  onError?: (message: string) => void;
  reconnectItemId?: string;
  products?: PluggyProduct[];
}

export function PluggyConnectModal({
  isOpen,
  onClose,
  onSuccess,
  onError,
  reconnectItemId,
  products = DEFAULT_PRODUCTS,
}: PluggyConnectModalProps) {
  const [step, setStep] = useState<"intro" | "widget">(reconnectItemId ? "widget" : "intro");
  const [connectToken, setConnectToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const onCloseRef = useRef(onClose);
  const onErrorRef = useRef(onError);
  useEffect(() => { onCloseRef.current = onClose; }, [onClose]);
  useEffect(() => { onErrorRef.current = onError; }, [onError]);

  const fetchToken = useCallback(async () => {
    setLoading(true);
    try {
      const body: Record<string, string> = {};
      if (reconnectItemId) body.itemId = reconnectItemId;

      const res = await fetch("/api/pluggy/connect-token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      if (!res.ok) {
        const data = await res.json();
        onErrorRef.current?.(data.error || "Falha ao gerar token");
        onCloseRef.current();
        return;
      }

      const data = await res.json();
      setConnectToken(data.connectToken);
    } catch {
      onErrorRef.current?.("Erro de conexão ao gerar token");
      onCloseRef.current();
    } finally {
      setLoading(false);
    }
  }, [reconnectItemId]);

  // Reset state when modal opens
  useEffect(() => {
    if (isOpen) {
      setStep(reconnectItemId ? "widget" : "intro");
      setConnectToken(null);
    }
  }, [isOpen, reconnectItemId]);

  // Fetch token when entering widget step
  useEffect(() => {
    if (isOpen && step === "widget" && !connectToken) {
      fetchToken();
    }
  }, [isOpen, step, connectToken, fetchToken]);

  const handleSuccess = useCallback(
    async (data: { item: { id: string } }) => {
      try {
        const res = await fetch("/api/pluggy/items", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ itemId: data.item.id }),
        });

        if (!res.ok) {
          const errData = await res.json();
          if (res.status === 409) {
            onSuccess(data.item.id);
          } else {
            onError?.(errData.error || "Falha ao registrar conexão");
          }
          return;
        }

        onSuccess(data.item.id);
      } catch {
        onError?.("Erro ao registrar conexão bancária");
      }
    },
    [onSuccess, onError]
  );

  if (!isOpen) return null;

  // ── Step 1: Intro explaining Meu Pluggy ──
  if (step === "intro") {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
        <div className="relative w-full max-w-md bg-surface-card border border-zinc-700/60 rounded-2xl p-6 shadow-2xl animate-in fade-in zoom-in-95 duration-200">
          <button
            onClick={onClose}
            className="absolute top-4 right-4 text-zinc-500 hover:text-zinc-300 transition-colors"
          >
            <X size={18} />
          </button>

          <div className="flex justify-center mb-4">
            <div className="w-14 h-14 rounded-2xl bg-primary-500/15 border border-primary-500/30 flex items-center justify-center">
              <Landmark className="w-7 h-7 text-primary-400" />
            </div>
          </div>

          <h2 className="text-lg font-bold text-white text-center mb-2">
            Conecte seu banco via Open Finance
          </h2>

          <p className="text-sm text-zinc-400 text-center mb-5 leading-relaxed">
            Usamos o <strong className="text-white">Meu Pluggy</strong>, plataforma oficial de Open Finance regulada pelo Banco Central, para conectar suas contas com seguranca.
          </p>

          <div className="space-y-3 mb-6">
            <div className="flex items-start gap-3 p-3 rounded-xl bg-zinc-800/50 border border-zinc-700/40">
              <span className="w-6 h-6 rounded-full bg-primary-500/20 flex items-center justify-center text-xs font-bold text-primary-400 shrink-0 mt-0.5">1</span>
              <div>
                <p className="text-sm text-white font-medium">Crie sua conta gratuita no Meu Pluggy</p>
                <p className="text-xs text-zinc-500 mt-0.5">Leva menos de 1 minuto. Conecte seu banco la.</p>
              </div>
            </div>
            <div className="flex items-start gap-3 p-3 rounded-xl bg-zinc-800/50 border border-zinc-700/40">
              <span className="w-6 h-6 rounded-full bg-primary-500/20 flex items-center justify-center text-xs font-bold text-primary-400 shrink-0 mt-0.5">2</span>
              <div>
                <p className="text-sm text-white font-medium">Volte aqui e vincule sua conta</p>
                <p className="text-xs text-zinc-500 mt-0.5">Selecione &quot;Meu Pluggy&quot; e autorize o Lumeon a acessar seus dados.</p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 p-2.5 rounded-xl bg-green-500/5 border border-green-500/20 mb-5">
            <ShieldCheck size={16} className="text-green-400 shrink-0" />
            <p className="text-[11px] text-green-400/80 leading-relaxed">
              100% seguro e regulado pelo Banco Central. Seus dados ficam protegidos e voce pode revogar o acesso a qualquer momento.
            </p>
          </div>

          <div className="flex flex-col gap-2">
            <a
              href="https://meu.pluggy.ai"
              target="_blank"
              rel="noopener noreferrer"
              className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-primary-600 hover:bg-primary-500 text-white font-semibold rounded-xl transition-colors"
            >
              <ExternalLink size={16} />
              Criar conta no Meu Pluggy
            </a>
            <button
              onClick={() => setStep("widget")}
              className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-zinc-800 hover:bg-zinc-700 text-white font-medium rounded-xl transition-colors border border-zinc-700/60"
            >
              Ja tenho conta — vincular agora
              <ArrowRight size={16} />
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ── Step 2: Loading widget ──
  if (loading || !connectToken) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
        <div className="flex flex-col items-center gap-3 p-8 bg-surface-card rounded-2xl border border-zinc-800">
          <DotSpinner size="md" className="text-primary-500" />
          <p className="text-sm text-zinc-400">Conectando ao Open Finance...</p>
        </div>
      </div>
    );
  }

  // ── Step 3: Pluggy Widget (filtered to MeuPluggy connector) ──
  return (
    <PluggyConnect
      connectToken={connectToken}
      includeSandbox={false}
      theme="dark"
      countries={["BR"]}
      products={products}
      connectorIds={[200]}
      onSuccess={handleSuccess}
      onError={(error) => {
        onError?.(error.message || "Erro na conexão bancária");
        onClose();
      }}
      onClose={onClose}
    />
  );
}
