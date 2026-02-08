"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { X } from "lucide-react";

interface ReminderFormProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export function ReminderForm({ isOpen, onClose, onSuccess }: ReminderFormProps) {
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [loading, setLoading] = useState(false);

  const handleClose = () => {
    setTitle("");
    setAmount("");
    setNote("");
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    setLoading(true);
    try {
      const res = await fetch("/api/reminders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          amount: amount ? parseFloat(amount) : null,
          note: note.trim() || null,
        }),
      });

      if (res.ok) {
        onSuccess();
        handleClose();
      }
    } catch (error) {
      console.error("Error creating reminder:", error);
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end lg:items-center justify-center bg-black/50 backdrop-blur-sm"
      onClick={handleClose}
    >
      <div
        className="bg-[#111217] border border-zinc-800 rounded-t-2xl lg:rounded-2xl w-full max-w-md p-6 animate-in slide-in-from-bottom duration-300"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-xl font-bold text-[#EDEDED]">Novo Lembrete</h2>
          <button
            onClick={handleClose}
            className="p-2 rounded-lg hover:bg-zinc-800 transition-colors"
          >
            <X className="w-5 h-5 text-zinc-400" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Titulo */}
          <div>
            <label className="block text-sm font-medium text-[#8A8F98] mb-1.5">
              O que precisa lembrar?
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex: Pagar conta de luz"
              className="w-full px-4 py-3 rounded-xl bg-[#16171C] border border-zinc-800 text-[#EDEDED] placeholder:text-zinc-600 focus:outline-none focus:ring-2 focus:ring-primary-500/50 focus:border-primary-500 transition-all"
              autoFocus
              maxLength={100}
            />
          </div>

          {/* Valor */}
          <div>
            <label className="block text-sm font-medium text-[#8A8F98] mb-1.5">
              Valor (opcional)
            </label>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-500 font-medium">
                R$
              </span>
              <input
                type="number"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0,00"
                step="0.01"
                min="0"
                className="w-full pl-12 pr-4 py-3 rounded-xl bg-[#16171C] border border-zinc-800 text-[#EDEDED] placeholder:text-zinc-600 focus:outline-none focus:ring-2 focus:ring-primary-500/50 focus:border-primary-500 transition-all"
              />
            </div>
          </div>

          {/* Observacao */}
          <div>
            <label className="block text-sm font-medium text-[#8A8F98] mb-1.5">
              Observacao (opcional)
            </label>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Detalhes adicionais..."
              rows={2}
              maxLength={300}
              className="w-full px-4 py-3 rounded-xl bg-[#16171C] border border-zinc-800 text-[#EDEDED] placeholder:text-zinc-600 focus:outline-none focus:ring-2 focus:ring-primary-500/50 focus:border-primary-500 transition-all resize-none"
            />
          </div>

          <Button
            type="submit"
            className="w-full"
            disabled={loading || !title.trim()}
          >
            {loading ? "Salvando..." : "Criar Lembrete"}
          </Button>
        </form>
      </div>
    </div>
  );
}
