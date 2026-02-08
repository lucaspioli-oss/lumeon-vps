"use client";

import { useState, useEffect, useCallback } from "react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { Bell, Plus, Check, Trash2, DollarSign } from "lucide-react";
import type { Reminder } from "@/types";

interface ReminderCardProps {
  onAdd: () => void;
  onResolveWithAmount?: (amount: number, title: string) => void;
  onXpGain?: (xp: number, coins: number, leveledUp: boolean, newLevel: number, newTitle: string) => void;
  refreshKey?: number;
}

export function ReminderCard({ onAdd, onResolveWithAmount, onXpGain, refreshKey }: ReminderCardProps) {
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [loading, setLoading] = useState(true);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmResolveId, setConfirmResolveId] = useState<string | null>(null);

  const loadReminders = useCallback(async () => {
    try {
      const res = await fetch("/api/reminders");
      if (res.ok) {
        setReminders(await res.json());
      }
    } catch (error) {
      console.error("Error loading reminders:", error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadReminders();
  }, [loadReminders, refreshKey]);

  const handleResolve = async (reminder: Reminder) => {
    // Se tem valor, perguntar se quer registrar como despesa
    if (reminder.amount && reminder.amount > 0 && confirmResolveId !== reminder.id) {
      setConfirmResolveId(reminder.id);
      return;
    }

    // Optimistic update
    setReminders(prev => prev.filter(r => r.id !== reminder.id));
    setConfirmResolveId(null);

    try {
      const res = await fetch(`/api/reminders/${reminder.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resolved: true }),
      });

      const data = await res.json();

      if (data.xp && onXpGain) {
        onXpGain(data.xp, data.coins, data.leveledUp, data.newLevel, data.newTitle);
      }
    } catch (error) {
      console.error("Error resolving reminder:", error);
      loadReminders();
    }
  };

  const handleResolveAndRegister = async (reminder: Reminder) => {
    // Resolve o lembrete
    setReminders(prev => prev.filter(r => r.id !== reminder.id));
    setConfirmResolveId(null);

    try {
      const res = await fetch(`/api/reminders/${reminder.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resolved: true }),
      });

      const data = await res.json();

      if (data.xp && onXpGain) {
        onXpGain(data.xp, data.coins, data.leveledUp, data.newLevel, data.newTitle);
      }

      // Abre o form de transacao pre-preenchido
      if (onResolveWithAmount && reminder.amount) {
        onResolveWithAmount(reminder.amount, reminder.title);
      }
    } catch (error) {
      console.error("Error resolving reminder:", error);
      loadReminders();
    }
  };

  const handleDelete = async (id: string) => {
    if (confirmDeleteId !== id) {
      setConfirmDeleteId(id);
      return;
    }

    setReminders(prev => prev.filter(r => r.id !== id));
    setConfirmDeleteId(null);

    try {
      await fetch(`/api/reminders/${id}`, { method: "DELETE" });
    } catch (error) {
      console.error("Error deleting reminder:", error);
      loadReminders();
    }
  };

  if (loading) {
    return (
      <Card className="p-5">
        <div className="animate-pulse">
          <div className="h-5 bg-zinc-800 rounded w-32 mb-3" />
          <div className="h-4 bg-zinc-800 rounded w-full mb-2" />
          <div className="h-4 bg-zinc-800 rounded w-3/4" />
        </div>
      </Card>
    );
  }

  return (
    <Card className="p-5">
      {/* Header */}
      <div className="flex items-center justify-between mb-4 gap-2">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <div className="flex-shrink-0 w-10 h-10 rounded-xl bg-amber-900/30 flex items-center justify-center">
            <Bell className="w-5 h-5 text-amber-400 flex-shrink-0" />
          </div>
          <div className="min-w-0">
            <h3 className="text-lg font-semibold text-zinc-100">Lembretes</h3>
            {reminders.length > 0 && (
              <p className="text-xs text-[#8A8F98]">{reminders.length} pendente{reminders.length > 1 ? "s" : ""}</p>
            )}
          </div>
        </div>
        <button
          onClick={onAdd}
          className="p-2.5 rounded-xl hover:bg-zinc-800 transition-colors flex-shrink-0"
        >
          <Plus className="w-5 h-5 text-zinc-400 flex-shrink-0" />
        </button>
      </div>

      {/* Lista */}
      {reminders.length === 0 ? (
        <div className="text-center py-4">
          <p className="text-sm text-[#8A8F98]">Nenhum lembrete pendente</p>
          <button
            onClick={onAdd}
            className="mt-2 text-sm text-primary-400 hover:text-primary-300 font-medium transition-colors"
          >
            + Criar lembrete
          </button>
        </div>
      ) : (
        <div className="space-y-2">
          {reminders.map((reminder) => (
            <div key={reminder.id}>
              <div
                className="flex items-center gap-3 p-3 rounded-xl bg-[#16171C] border border-zinc-800/50 group"
              >
                {/* Resolve button */}
                <button
                  onClick={() => handleResolve(reminder)}
                  className="flex-shrink-0 w-8 h-8 rounded-lg flex items-center justify-center bg-zinc-800 text-zinc-500 hover:bg-green-900/30 hover:text-green-400 transition-all active:scale-95"
                  title="Resolver"
                >
                  <Check className="w-4 h-4" />
                </button>

                {/* Content */}
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-[#EDEDED] truncate">
                    {reminder.title}
                  </p>
                  <div className="flex items-center gap-2 mt-0.5">
                    {reminder.amount && (
                      <span className="text-xs font-bold text-amber-400">
                        R$ {reminder.amount.toFixed(2).replace(".", ",")}
                      </span>
                    )}
                    {reminder.note && (
                      <span className="text-[11px] text-[#8A8F98] truncate">
                        {reminder.note}
                      </span>
                    )}
                  </div>
                </div>

                {/* Delete button */}
                <button
                  onClick={() => handleDelete(reminder.id)}
                  onBlur={() => setTimeout(() => setConfirmDeleteId(null), 200)}
                  className={cn(
                    "flex-shrink-0 w-8 h-8 rounded-lg flex items-center justify-center transition-all active:scale-95",
                    confirmDeleteId === reminder.id
                      ? "bg-red-500/20 text-red-400"
                      : "text-zinc-600 hover:text-red-400 hover:bg-zinc-800"
                  )}
                  title={confirmDeleteId === reminder.id ? "Confirmar exclusao" : "Excluir"}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Confirmation bar for financial reminders */}
              {confirmResolveId === reminder.id && reminder.amount && (
                <div className="flex gap-2 mt-1.5 ml-11 animate-in slide-in-from-top-1 duration-200">
                  <button
                    onClick={() => handleResolveAndRegister(reminder)}
                    className="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-green-900/20 border border-green-800/40 text-xs font-medium text-green-400 hover:bg-green-900/30 transition-colors"
                  >
                    <DollarSign className="w-3.5 h-3.5" />
                    Resolver e registrar despesa
                  </button>
                  <button
                    onClick={() => {
                      setConfirmResolveId(null);
                      // Force resolve without amount prompt
                      setReminders(prev => prev.filter(r => r.id !== reminder.id));
                      fetch(`/api/reminders/${reminder.id}`, {
                        method: "PUT",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ resolved: true }),
                      }).then(res => res.json()).then(data => {
                        if (data.xp && onXpGain) {
                          onXpGain(data.xp, data.coins, data.leveledUp, data.newLevel, data.newTitle);
                        }
                      });
                    }}
                    className="py-2 px-3 rounded-lg bg-zinc-800 border border-zinc-700/50 text-xs font-medium text-[#8A8F98] hover:bg-zinc-700 transition-colors"
                  >
                    So resolver
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
