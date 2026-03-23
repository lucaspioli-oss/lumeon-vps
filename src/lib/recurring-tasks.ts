import { prisma } from "@/lib/db";

interface TaskRecurrence {
  type: "daily" | "weekly" | "monthly";
  weekdays?: number[];
  dayOfMonth?: number;
}

/**
 * Gera instâncias de tarefas recorrentes para um usuário em uma data específica.
 * Chamado no load do dashboard para garantir que as tarefas do dia existam.
 */
export async function generateRecurringTasks(userId: string, date: string) {
  // Buscar todas as tarefas-template com recurrence definida
  const templates = await prisma.task.findMany({
    where: {
      userId,
      recurrence: { not: null },
      parentTaskId: null, // Só templates, não instâncias
    },
  });

  if (templates.length === 0) return;

  const targetDate = new Date(date + "T12:00:00");
  const dayOfWeek = targetDate.getDay() || 7; // 0=Dom → 7 (ISO: 1=Seg..7=Dom)
  const dayOfMonth = targetDate.getDate();

  for (const template of templates) {
    if (!template.recurrence) continue;

    let recurrence: TaskRecurrence;
    try {
      recurrence = JSON.parse(template.recurrence);
    } catch {
      continue;
    }

    // Verificar se a tarefa deve ser gerada nesta data
    let shouldGenerate = false;

    switch (recurrence.type) {
      case "daily":
        shouldGenerate = true;
        break;
      case "weekly":
        if (recurrence.weekdays && recurrence.weekdays.includes(dayOfWeek)) {
          shouldGenerate = true;
        }
        break;
      case "monthly":
        if (recurrence.dayOfMonth === dayOfMonth) {
          shouldGenerate = true;
        }
        break;
    }

    if (!shouldGenerate) continue;

    // Verificar se já existe uma instância para esta data
    const existing = await prisma.task.findFirst({
      where: {
        userId,
        parentTaskId: template.id,
        date,
      },
    });

    if (existing) continue;

    // Buscar posição
    const lastTask = await prisma.task.findFirst({
      where: { userId, date },
      orderBy: { position: "desc" },
    });
    const nextPosition = lastTask ? (lastTask.position ?? 0) + 1 : 0;

    // Criar instância
    await prisma.task.create({
      data: {
        title: template.title,
        date,
        type: template.type,
        priority: template.priority,
        time: template.time,
        description: template.description,
        tag: template.tag,
        position: nextPosition,
        completed: false,
        parentTaskId: template.id,
        userId,
      },
    });
  }
}
