"use client";

import { useState, useEffect, useCallback } from "react";
import { PluggyConnect } from "react-pluggy-connect";
import { Loader2 } from "lucide-react";

type PluggyProduct = "ACCOUNTS" | "CREDIT_CARDS" | "TRANSACTIONS" | "IDENTITY" | "INVESTMENTS" | "PAYMENT_DATA" | "LOANS";

const DEFAULT_PRODUCTS: PluggyProduct[] = ["ACCOUNTS", "CREDIT_CARDS", "TRANSACTIONS", "IDENTITY", "INVESTMENTS", "PAYMENT_DATA", "LOANS"];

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
  const [connectToken, setConnectToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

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
        onError?.(data.error || "Falha ao gerar token");
        onClose();
        return;
      }

      const data = await res.json();
      setConnectToken(data.connectToken);
    } catch {
      onError?.("Erro de conexão ao gerar token");
      onClose();
    } finally {
      setLoading(false);
    }
  }, [reconnectItemId, onError, onClose]);

  useEffect(() => {
    if (isOpen) {
      setConnectToken(null);
      fetchToken();
    }
  }, [isOpen, fetchToken]);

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
          if (res.status !== 409) {
            onError?.(errData.error || "Falha ao registrar conexão");
          }
        }

        onSuccess(data.item.id);
      } catch {
        onError?.("Erro ao registrar conexão bancária");
      }
    },
    [onSuccess, onError]
  );

  if (!isOpen) return null;

  if (loading || !connectToken) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
        <div className="flex flex-col items-center gap-3 p-8 bg-zinc-900 rounded-2xl border border-zinc-800">
          <Loader2 className="w-8 h-8 text-primary-500 animate-spin" />
          <p className="text-sm text-zinc-400">Conectando ao Open Finance...</p>
        </div>
      </div>
    );
  }

  return (
    <PluggyConnect
      connectToken={connectToken}
      includeSandbox={true}
      theme="dark"
      countries={["BR"]}
      products={products}
      onSuccess={handleSuccess}
      onError={(error) => {
        onError?.(error.message || "Erro na conexão bancária");
        onClose();
      }}
      onClose={onClose}
    />
  );
}
