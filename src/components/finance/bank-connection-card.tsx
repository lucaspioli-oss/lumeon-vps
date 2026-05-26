"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { useIntlLocale } from "@/lib/hooks/use-date-locale";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  RefreshCw,
  Trash2,
  Building2,
  CreditCard,
  Wallet,
  AlertCircle,
  Clock,
  CheckCircle2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { PluggyItem } from "@/types";

interface BankConnectionCardProps {
  item: PluggyItem;
  onSync: (itemId: string) => void;
  onDelete: (itemId: string) => void;
}

const STATUS_CONFIG: Record<
  string,
  { labelKey: string; variant: "success" | "warning" | "danger" | "info" | "default" }
> = {
  CONNECTED: { labelKey: "bankConnection.statusConnected", variant: "success" },
  UPDATING: { labelKey: "bankConnection.statusUpdating", variant: "warning" },
  CONNECTING: { labelKey: "bankConnection.statusConnecting", variant: "info" },
  ERROR: { labelKey: "bankConnection.statusError", variant: "danger" },
  DISCONNECTED: { labelKey: "bankConnection.statusDisconnected", variant: "default" },
};

export function BankConnectionCard({ item, onSync, onDelete }: BankConnectionCardProps) {
  const t = useTranslations("finance");
  const tc = useTranslations("common");
  const intlLocale = useIntlLocale();
  const [syncing, setSyncing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const statusInfo = STATUS_CONFIG[item.status] || STATUS_CONFIG.CONNECTING;

  const formatCurrency = (value: number) =>
    new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value);

  const formatDate = (dateStr: string | null) => {
    if (!dateStr) return t("bankConnection.neverSynced");
    const date = new Date(dateStr);
    return date.toLocaleDateString(intlLocale, {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const handleSync = async () => {
    setSyncing(true);
    try {
      await fetch(`/api/pluggy/items/${item.id}/sync`, { method: "POST" });
      onSync(item.id);
    } catch {
      // silent
    } finally {
      setTimeout(() => setSyncing(false), 2000);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await fetch(`/api/pluggy/items/${item.id}`, { method: "DELETE" });
      onDelete(item.id);
    } catch {
      setDeleting(false);
      setConfirmDelete(false);
    }
  };

  const bankAccounts = item.accounts.filter((a) => a.type === "BANK");
  const creditAccounts = item.accounts.filter((a) => a.type === "CREDIT");
  const hasBankAccount = bankAccounts.length > 0;
  const hasCreditCard = creditAccounts.length > 0;

  return (
    <Card className="p-4">
      {/* Header */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex-shrink-0 w-10 h-10 rounded-xl bg-primary-900/30 flex items-center justify-center">
            <Building2 className="w-5 h-5 text-primary-400" />
          </div>
          <div className="min-w-0">
            <h4 className="font-semibold text-zinc-800 dark:text-zinc-100 truncate">
              {item.connectorName || t("bankConnection.institution")}
            </h4>
            <div className="flex items-center gap-2 mt-0.5">
              <Badge variant={statusInfo.variant}>{t(statusInfo.labelKey)}</Badge>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1 flex-shrink-0">
          <button
            onClick={handleSync}
            disabled={syncing || item.status === "UPDATING"}
            className="p-2 rounded-lg hover:bg-zinc-800 transition-colors disabled:opacity-50"
            title={t("bankConnection.sync")}
          >
            <RefreshCw
              className={cn(
                "w-4 h-4 text-zinc-400",
                (syncing || item.status === "UPDATING") && "animate-spin text-primary-400"
              )}
            />
          </button>
          <button
            onClick={() => setConfirmDelete(true)}
            className="p-2 rounded-lg hover:bg-red-900/30 transition-colors"
            title={t("bankConnection.disconnect")}
          >
            <Trash2 className="w-4 h-4 text-zinc-500 hover:text-red-400" />
          </button>
        </div>
      </div>

      {/* Error message */}
      {item.status === "ERROR" && item.errorMessage && (
        <div className="flex items-start gap-2 p-2.5 mb-3 rounded-lg bg-red-900/20 border border-red-800/50">
          <AlertCircle className="w-4 h-4 text-red-400 flex-shrink-0 mt-0.5" />
          <p className="text-xs text-red-300">{item.errorMessage}</p>
        </div>
      )}

      {/* Product connection status */}
      <div className="space-y-2 mb-3">
        {/* Bank account status */}
        <div
          className={cn(
            "flex items-center justify-between p-2.5 rounded-lg",
            hasBankAccount ? "bg-zinc-800/50" : "bg-zinc-800/30"
          )}
        >
          <div className="flex items-center gap-2 min-w-0">
            <Wallet className={cn("w-4 h-4 flex-shrink-0", hasBankAccount ? "text-green-400" : "text-zinc-600")} />
            <div className="min-w-0">
              {hasBankAccount ? (
                <>
                  <p className="text-sm text-zinc-700 dark:text-zinc-200 truncate">{bankAccounts[0].name}</p>
                  <p className="text-xs text-zinc-500">
                    {bankAccounts[0].subtype === "SAVINGS_ACCOUNT" ? t("bankConnection.savings") : t("bankConnection.checking")}
                  </p>
                </>
              ) : (
                <p className="text-sm text-zinc-500">{t("bankConnection.noBankAccount")}</p>
              )}
            </div>
          </div>
          {hasBankAccount ? (
            <div className="flex items-center gap-2">
              <p
                className={cn(
                  "text-sm font-semibold whitespace-nowrap",
                  bankAccounts[0].balance >= 0 ? "text-green-400" : "text-red-400"
                )}
              >
                {formatCurrency(bankAccounts[0].balance)}
              </p>
              <CheckCircle2 className="w-3.5 h-3.5 text-green-500 flex-shrink-0" />
            </div>
          ) : (
            <span className="text-xs text-zinc-600">--</span>
          )}
        </div>

        {/* Credit card status */}
        <div
          className={cn(
            "flex items-center justify-between p-2.5 rounded-lg",
            hasCreditCard ? "bg-zinc-800/50" : "bg-zinc-800/30 border border-dashed border-zinc-700/50"
          )}
        >
          <div className="flex items-center gap-2 min-w-0">
            <CreditCard className={cn("w-4 h-4 flex-shrink-0", hasCreditCard ? "text-purple-400" : "text-zinc-600")} />
            <div className="min-w-0">
              {hasCreditCard ? (
                <>
                  <p className="text-sm text-zinc-700 dark:text-zinc-200 truncate">{creditAccounts[0].name}</p>
                  <p className="text-xs text-zinc-500">
                    {t("bankConnection.limit", { amount: formatCurrency(creditAccounts[0].creditLimit ?? 0) })}
                  </p>
                </>
              ) : (
                <p className="text-sm text-zinc-500">{t("bankConnection.noCreditCard")}</p>
              )}
            </div>
          </div>
          {hasCreditCard ? (
            <div className="flex items-center gap-2">
              <p className="text-sm font-semibold text-orange-400 whitespace-nowrap">
                {formatCurrency(Math.abs(creditAccounts[0].balance))}
              </p>
              <CheckCircle2 className="w-3.5 h-3.5 text-green-500 flex-shrink-0" />
            </div>
          ) : (
            <span className="text-xs text-zinc-600">--</span>
          )}
        </div>

        {/* Additional bank accounts (if more than 1) */}
        {bankAccounts.slice(1).map((account) => (
          <div
            key={account.id}
            className="flex items-center justify-between p-2.5 rounded-lg bg-zinc-800/50"
          >
            <div className="flex items-center gap-2 min-w-0">
              <Wallet className="w-4 h-4 text-green-400 flex-shrink-0" />
              <div className="min-w-0">
                <p className="text-sm text-zinc-700 dark:text-zinc-200 truncate">{account.name}</p>
                <p className="text-xs text-zinc-500">
                  {account.subtype === "SAVINGS_ACCOUNT" ? t("bankConnection.savings") : t("bankConnection.checking")}
                </p>
              </div>
            </div>
            <p
              className={cn(
                "text-sm font-semibold whitespace-nowrap",
                account.balance >= 0 ? "text-green-400" : "text-red-400"
              )}
            >
              {formatCurrency(account.balance)}
            </p>
          </div>
        ))}

        {/* Additional credit accounts (if more than 1) */}
        {creditAccounts.slice(1).map((account) => (
          <div
            key={account.id}
            className="flex items-center justify-between p-2.5 rounded-lg bg-zinc-800/50"
          >
            <div className="flex items-center gap-2 min-w-0">
              <CreditCard className="w-4 h-4 text-purple-400 flex-shrink-0" />
              <div className="min-w-0">
                <p className="text-sm text-zinc-700 dark:text-zinc-200 truncate">{account.name}</p>
                <p className="text-xs text-zinc-500">
                  {t("bankConnection.limit", { amount: formatCurrency(account.creditLimit ?? 0) })}
                </p>
              </div>
            </div>
            <p className="text-sm font-semibold text-orange-400 whitespace-nowrap">
              {formatCurrency(Math.abs(account.balance))}
            </p>
          </div>
        ))}
      </div>

      {/* Last sync */}
      <div className="flex items-center gap-1.5 text-xs text-zinc-500">
        <Clock className="w-3 h-3" />
        <span>{t("bankConnection.lastSync", { date: formatDate(item.lastSyncAt) })}</span>
      </div>

      {/* Delete confirmation */}
      {confirmDelete && (
        <div className="mt-3 p-3 rounded-lg bg-red-900/20 border border-red-800/50">
          <p className="text-sm text-red-300 mb-2">
            {t("bankConnection.deleteConfirm", { bank: item.connectorName || t("bankConnection.thisBank") })}
          </p>
          <div className="flex gap-2">
            <button
              onClick={handleDelete}
              disabled={deleting}
              className="px-3 py-1.5 text-sm rounded-lg bg-red-600 text-white hover:bg-red-700 transition-colors disabled:opacity-50"
            >
              {deleting ? t("bankConnection.removing") : t("bankConnection.confirm")}
            </button>
            <button
              onClick={() => setConfirmDelete(false)}
              className="px-3 py-1.5 text-sm rounded-lg bg-zinc-200 dark:bg-zinc-700 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-300 dark:hover:bg-zinc-600 transition-colors"
            >
              {tc("cancel")}
            </button>
          </div>
        </div>
      )}
    </Card>
  );
}
