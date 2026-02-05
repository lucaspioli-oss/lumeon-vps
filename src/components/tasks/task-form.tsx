"use client";

import { useState } from "react";
import { Button, Input } from "@/components/ui";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { TASK_PRIORITIES } from "@/lib/constants";

interface TaskFormProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  defaultDate?: string;
}

export function TaskForm({ isOpen, onClose, onSuccess, defaultDate }: TaskFormProps) {
  const [title, setTitle] = useState("");
  const [priority, setPriority] = useState<"low" | "medium" | "high">("medium");
  const [time, setTime] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const date = defaultDate || new Date().toISOString().split("T")[0];
      const res = await fetch("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          date,
          priority,
          time,
          type: "normal",
        }),
      });

      if (res.ok) {
        onSuccess();
        handleClose();
      }
    } catch (error) {
      console.error("Error creating task:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    setTitle("");
    setPriority("medium");
    setTime("");
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm"
      onClick={handleClose}
    >
      <div
        className="bg-white dark:bg-zinc-900 rounded-t-2xl sm:rounded-2xl w-full max-w-md p-6 animate-in slide-in-from-bottom duration-300"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-xl font-bold text-zinc-900 dark:text-zinc-100">
            Nova Tarefa
          </h2>
          <button
            onClick={handleClose}
            className="p-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">
              Título
            </label>
            <Input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex: Responder emails"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">
              Prioridade
            </label>
            <div className="grid grid-cols-3 gap-2">
              {TASK_PRIORITIES.map((p) => {
                const bgColors = {
                  green: "bg-green-600",
                  yellow: "bg-yellow-600",
                  red: "bg-red-600",
                };
                return (
                  <button
                    key={p.priority}
                    type="button"
                    onClick={() => setPriority(p.priority as any)}
                    className={cn(
                      "py-2 px-3 rounded-lg font-medium transition-colors text-sm whitespace-nowrap",
                      priority === p.priority
                        ? `${bgColors[p.color as keyof typeof bgColors]} text-white`
                        : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400"
                    )}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">
              Horário (opcional)
            </label>
            <Input
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
            />
          </div>

          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? "Criando..." : "Criar Tarefa"}
          </Button>
        </form>
      </div>
    </div>
  );
}
