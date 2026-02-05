"use client";

import { useState } from "react";
import { Header } from "@/components/layout";
import { WeekView, TaskForm } from "@/components/tasks";
import { Button } from "@/components/ui";
import { Plus, Calendar } from "lucide-react";

export default function TasksPage() {
  const [isTaskFormOpen, setIsTaskFormOpen] = useState(false);
  const [selectedDate, setSelectedDate] = useState<string>("");
  const [refreshKey, setRefreshKey] = useState(0);

  const handleAddTask = (date?: string) => {
    if (date) {
      setSelectedDate(date);
    } else {
      setSelectedDate(new Date().toISOString().split("T")[0]);
    }
    setIsTaskFormOpen(true);
  };

  const handleTaskCreated = () => {
    setRefreshKey((prev) => prev + 1);
  };

  return (
    <>
      <Header stats={null} />
      <TaskForm
        isOpen={isTaskFormOpen}
        onClose={() => setIsTaskFormOpen(false)}
        onSuccess={handleTaskCreated}
        defaultDate={selectedDate}
      />

      <main className="max-w-7xl mx-auto px-4 py-6 space-y-6 mb-20">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
              <Calendar className="w-7 h-7 text-primary-600" />
              Tarefas da Semana
            </h1>
            <p className="text-zinc-500 mt-1">
              Organize suas tarefas no formato kanban
            </p>
          </div>
          <Button
            onClick={() => handleAddTask()}
            className="gap-2"
          >
            <Plus className="w-4 h-4" />
            Nova Tarefa
          </Button>
        </div>

        <WeekView onAddTask={handleAddTask} refreshKey={refreshKey} />

        <div className="bg-zinc-100 dark:bg-zinc-800 rounded-lg p-4">
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 mb-2">
            💡 Dicas
          </h3>
          <ul className="text-sm text-zinc-600 dark:text-zinc-400 space-y-1">
            <li>• Clique no <Plus className="inline w-3 h-3" /> para adicionar uma tarefa no dia</li>
            <li>• Use as cores para identificar prioridades: 🟢 Baixa | 🟡 Média | 🔴 Alta</li>
            <li>• Marque tarefas como concluídas para ganhar XP e moedas</li>
          </ul>
        </div>
      </main>
    </>
  );
}
