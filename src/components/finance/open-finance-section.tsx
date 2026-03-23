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
  ShieldCheck,
  Building2,
  Lock,
  Zap,
} from "lucide-react";
import type { PluggyItem } from "@/types";
import { DotSpinner } from "@/components/ui/dot-spinner";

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
  const [planStatus, setPlanStatus] = useState<string | null>(null);

  const loadSettings = useCallback(async () => {
    try {
      const [settingsRes, statusRes] = await Promise.all([
        fetch("/api/settings"),
        fetch("/api/stripe/status"),
      ]);
      const settingsData = await settingsRes.json();
      const statusData = await statusRes.json();
      setEnabled(!!settingsData.openFinanceEnabled);
      setPlanStatus(statusData.status ?? null);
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

  const pollUntilConnected = useCallback((itemPluggyId?: string) => {
    let attempts = 0;
    const MAX = 15; // ~45s

    const poll = async () => {
      attempts++;
      try {
        const res = await fetch("/api/pluggy/items");
        const data = await res.json();
        const items: PluggyItem[] = data.items || [];
        setItems(items);

        const target = itemPluggyId
          ? items.find((i: PluggyItem) => i.pluggyItemId === itemPluggyId)
          : items[0];

        if (target?.status === "CONNECTED") {
          // Sync completo — atualizar tudo
          notifyFinanceChanged();
          return;
        }
      } catch {
        // ignore, retry
      }

      if (attempts < MAX) {
        setTimeout(poll, 3000);
      } else {
        // Timeout — atualizar com o que tiver
        notifyFinanceChanged();
      }
    };

    // Primeiro poll após 3s
    setTimeout(poll, 3000);
  }, [notifyFinanceChanged]);

  const handleConnectSuccess = (itemId?: string) => {
    setIsConnectOpen(false);
    setToast({ message: "Conexão realizada! Sincronizando dados...", type: "success" });
    setLocalRefreshKey((k) => k + 1);
    pollUntilConnected(itemId);
  };

  const handleSync = () => {
    setLocalRefreshKey((k) => k + 1);
    pollUntilConnected();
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

  // Trial — Open Finance bloqueado
  if (planStatus === "trialing") {
    return (
      <Card className="p-6 border border-yellow-800/30">
        <div className="text-center space-y-4">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-yellow-900/20 flex items-center justify-center">
            <Lock className="w-7 h-7 text-yellow-500" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-zinc-100">Open Finance — Trial</h3>
            <p className="text-sm text-zinc-400 mt-1 leading-relaxed">
              A conexão com o seu banco está disponível nos planos pagos. Durante o trial, você pode registrar transações manualmente.
            </p>
          </div>
          <div className="border-t border-zinc-800 pt-4 space-y-2">
            <p className="text-xs text-zinc-500 font-medium uppercase tracking-wider mb-3">Faça upgrade para desbloquear</p>
            <a href="/assinatura?plan=monthly" className="flex items-center justify-between w-full px-4 py-3 rounded-xl bg-zinc-800/60 border border-zinc-700/50 hover:border-zinc-600 transition-colors">
              <div className="text-left">
                <div className="text-sm font-semibold text-zinc-100">Mensal</div>
                <div className="text-xs text-zinc-500">Cancele quando quiser</div>
              </div>
              <div className="text-sm font-bold text-zinc-100">R$ 29,90<span className="text-xs font-normal text-zinc-500">/mês</span></div>
            </a>
            <a href="/assinatura?plan=quarterly" className="flex items-center justify-between w-full px-4 py-3 rounded-xl bg-primary-900/20 border border-primary-700/50 hover:border-primary-600 transition-colors">
              <div className="text-left">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-zinc-100">Trimestral</span>
                  <span className="text-xs font-semibold text-primary-400 bg-primary-900/40 border border-primary-700/50 px-2 py-0.5 rounded-full">Popular</span>
                </div>
                <div className="text-xs text-zinc-500">R$ 74,90 a cada 3 meses · economize 17%</div>
              </div>
              <div className="text-sm font-bold text-primary-400">R$ 24,90<span className="text-xs font-normal text-zinc-500">/mês</span></div>
            </a>
            <a href="/assinatura?plan=annual" className="flex items-center justify-between w-full px-4 py-3 rounded-xl bg-zinc-800/60 border border-zinc-700/50 hover:border-zinc-600 transition-colors">
              <div className="text-left">
                <div className="text-sm font-semibold text-zinc-100">Anual</div>
                <div className="text-xs text-zinc-500">R$ 238,80/ano · economize 33%</div>
              </div>
              <div className="text-sm font-bold text-zinc-100">R$ 19,90<span className="text-xs font-normal text-zinc-500">/mês</span></div>
            </a>
            <Button asChild className="w-full gap-2 mt-2">
              <a href="/assinatura">
                <Zap className="w-4 h-4" />
                Ver planos e fazer upgrade
              </a>
            </Button>
          </div>
        </div>
      </Card>
    );
  }

  // Manutenção — Open Finance temporariamente indisponível para usuários pagos
  if (planStatus === "active") {
    return (
      <Card className="p-6 border border-orange-800/30">
        <div className="text-center space-y-4">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-orange-900/20 flex items-center justify-center">
            <Landmark className="w-7 h-7 text-orange-400" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-zinc-100">Open Finance — Em manutenção</h3>
            <p className="text-sm text-zinc-400 mt-1 leading-relaxed">
              Desculpe pelo transtorno! Estamos com instabilidades nessa funcionalidade.
              Em breve estará disponível novamente.
            </p>
          </div>
          <p className="text-xs text-zinc-500">
            Enquanto isso, você pode registrar suas transações manualmente.
          </p>
        </div>
      </Card>
    );
  }

  // Loading
  if (enabled === null || loading) {
    return (
      <Card className="p-6">
        <div className="flex items-center justify-center py-8">
          <DotSpinner size="md" className="text-primary-500" />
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
            <h3 className="text-lg font-semibold text-zinc-800 dark:text-zinc-100">Open Finance</h3>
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
