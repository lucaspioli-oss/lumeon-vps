"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { PluggyConnect } from "react-pluggy-connect";
import {} from "lucide-react";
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
  const [connectToken, setConnectToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Refs para callbacks — evita recriar fetchToken a cada render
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
          if (res.status === 409) {
            // Já existia — tudo certo, segue o fluxo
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
