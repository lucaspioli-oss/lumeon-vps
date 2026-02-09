"use client";

import { useState, useEffect, useCallback } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { BankConnectionCard } from "./bank-connection-card";
import { PluggyConnectModal } from "./pluggy-connect-modal";
import {
  Landmark,
  Plus,
  ArrowRight,
  Loader2,
  ShieldCheck,
  Building2,
} from "lucide-react";
import type { PluggyItem } from "@/types";

interface OpenFinanceSectionProps {
  refreshKey?: number;
}

export function OpenFinanceSection({ refreshKey }: OpenFinanceSectionProps) {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [items, setItems] = useState<PluggyItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [isConnectOpen, setIsConnectOpen] = useState(false);
  const [localRefreshKey, setLocalRefreshKey] = useState(0);
  const [toast, setToast] = useState<{ message: string; type: "success" | "error" } | null>(null);

  const loadSettings = useCallback(async () => {
    try {
      const res = await fetch("/api/settings");
      const data = await res.json();
      setEnabled(!!data.openFinanceEnabled);
    } catch {
      setEnabled(false);
    }
  }, []);

  const loadItems = useCallback(async () => {
    try {
      const res = await fetch("/api/pluggy/items");
      const data = await res.json();
      setItems(data.items || []);
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  useEffect(() => {
    if (enabled) loadItems();
    else setLoading(false);
  }, [enabled, loadItems, localRefreshKey, refreshKey]);

  useEffect(() => {
    if (toast) {
      const t = setTimeout(() => setToast(null), 3000);
      return () => clearTimeout(t);
    }
  }, [toast]);

  const handleEnable = async () => {
    await fetch("/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ openFinanceEnabled: true }),
    });
    setEnabled(true);
  };

  const notifyFinanceChanged = () => {
    window.dispatchEvent(new Event("pluggy-data-changed"));
  };

  const handleConnectSuccess = () => {
    setIsConnectOpen(false);
    setToast({ message: "Conexão realizada com sucesso!", type: "success" });
    // Pluggy precisa de alguns segundos para processar as transações
    setTimeout(() => {
      setLocalRefreshKey((k) => k + 1);
      notifyFinanceChanged();
    }, 3000);
    // Segundo refresh após mais tempo (Pluggy pode demorar)
    setTimeout(() => notifyFinanceChanged(), 8000);
  };

  const handleSync = () => {
    setTimeout(() => {
      setLocalRefreshKey((k) => k + 1);
      notifyFinanceChanged();
    }, 3000);
    setTimeout(() => notifyFinanceChanged(), 8000);
  };

  const handleDelete = (itemId: string) => {
    setItems((prev) => prev.filter((i) => i.id !== itemId));
    setToast({ message: "Conexão removida", type: "success" });
    setLocalRefreshKey((k) => k + 1);
    notifyFinanceChanged();
  };

  const handleConnectNew = () => {
    setIsConnectOpen(true);
  };

  // Loading
  if (enabled === null || loading) {
    return (
      <Card className="p-6">
        <div className="flex items-center justify-center py-8">
          <Loader2 className="w-6 h-6 text-primary-500 animate-spin" />
        </div>
      </Card>
    );
  }

  // Not enabled
  if (!enabled) {
    return (
      <Card className="p-6 border border-primary-800/50">
        <div className="text-center space-y-4">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-primary-900/30 flex items-center justify-center">
            <Landmark className="w-7 h-7 text-primary-400" />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-zinc-100">Open Finance</h3>
            <p className="text-sm text-zinc-400 mt-1">
              Conecte suas contas bancárias e importe transações automaticamente
            </p>
          </div>
          <div className="flex items-center justify-center gap-2 text-xs text-zinc-500">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Conexão segura via Open Finance Brasil</span>
          </div>
          <Button onClick={handleEnable} className="gap-2">
            <Landmark className="w-4 h-4" />
            Ativar Open Finance
            <ArrowRight className="w-4 h-4" />
          </Button>
        </div>
      </Card>
    );
  }

  // Enabled — main view
  return (
    <div className="space-y-4">
      {/* Toast */}
      {toast && (
        <div
          className={`p-3 rounded-lg text-sm font-medium ${
            toast.type === "success"
              ? "bg-green-900/30 text-green-300 border border-green-800/50"
              : "bg-red-900/30 text-red-300 border border-red-800/50"
          }`}
        >
          {toast.message}
        </div>
      )}

      {/* Bank connections */}
      {items.length > 0 ? (
        <div className="space-y-3">
          {items.map((item) => (
            <BankConnectionCard
              key={item.id}
              item={item}
              onSync={handleSync}
              onDelete={handleDelete}
            />
          ))}
        </div>
      ) : (
        <Card className="p-6">
          <div className="text-center space-y-3">
            <Building2 className="w-10 h-10 text-zinc-700 mx-auto" />
            <p className="text-sm text-zinc-400">Nenhum banco conectado</p>
            <p className="text-xs text-zinc-500">
              Conecte seu primeiro banco para ver saldos e transações
            </p>
          </div>
        </Card>
      )}

      {/* Connect button */}
      <Button
        onClick={handleConnectNew}
        className="w-full gap-2"
        variant={items.length > 0 ? "secondary" : "primary"}
      >
        <Plus className="w-4 h-4" />
        {items.length > 0 ? "Conectar Outro Banco" : "Conectar Banco"}
      </Button>

      {/* Connect Widget — used for both new connections and credit card reconnection */}
      <PluggyConnectModal
        isOpen={isConnectOpen}
        onClose={() => setIsConnectOpen(false)}
        onSuccess={handleConnectSuccess}
        onError={(msg) => setToast({ message: msg, type: "error" })}
      />
    </div>
  );
}
