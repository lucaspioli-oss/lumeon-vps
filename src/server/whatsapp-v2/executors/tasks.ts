/**
 * Executor de tarefas: manage_task (create/complete/undo/edit/delete).
 */

import type { Executor } from "../types";
import { prisma, REWARDS, awardXp, xpSuffix, asStr, isYmd, entity, dryId, findBestMatch } from "./shared";

export const manage_task: Executor = async (args, ctx, { dryRun }) => {
  const op = asStr(args.op);

  if (op === "create") {
    const title = asStr(args.title) || asStr(args.taskTitle);
    if (!title) return { reply: "Qual é a tarefa?", mutated: false };
    const date = isYmd(args.date) ? (args.date as string) : ctx.today;
    let id = dryId("task");
    if (!dryRun) {
      const last = await prisma.task.findFirst({ where: { userId: ctx.userId, date }, orderBy: { position: "desc" }, select: { position: true } });
      const created = await prisma.task.create({
        data: { title, date, type: "normal", priority: (asStr(args.priority) as string) || "medium", position: (last?.position ?? -1) + 1, completed: false, userId: ctx.userId },
        select: { id: true },
      });
      id = created.id;
    }
    return { reply: `Tarefa "${title}" criada! 📝${isYmd(args.date) ? ` (${date})` : ""}`, mutated: !dryRun, entities: [entity("task", id, title, "created", ctx.today, { date })] };
  }

  const taskTitle = asStr(args.taskTitle) || asStr(args.title);

  if (op === "complete") {
    const tasks = await prisma.task.findMany({ where: { userId: ctx.userId, completed: false }, select: { id: true, title: true, date: true } });
    const m = taskTitle ? findBestMatch(tasks.map((t) => ({ id: t.id, name: t.title })), taskTitle) : null;
    const task = m ? tasks.find((t) => t.id === m.id) : null;
    if (!task) return { reply: `Não encontrei uma tarefa chamada "${taskTitle}".`, mutated: false };
    if (!dryRun) await prisma.task.update({ where: { id: task.id }, data: { completed: true, completedAt: new Date() } });
    let suffix = "";
    if (task.date === ctx.today) { const r = await awardXp(ctx.userId, { baseXp: REWARDS.TASK_COMPLETE.xp, detail: `Tarefa: ${task.title}`, dryRun }); suffix = xpSuffix(r.xp, 0); }
    return { reply: `Tarefa "${task.title}" concluída! ✅${suffix}`, mutated: !dryRun, entities: [entity("task", task.id, task.title, "completed", ctx.today)] };
  }

  if (op === "undo") {
    const tasks = await prisma.task.findMany({ where: { userId: ctx.userId, completed: true }, select: { id: true, title: true } });
    const m = taskTitle ? findBestMatch(tasks.map((t) => ({ id: t.id, name: t.title })), taskTitle) : null;
    const task = m ? tasks.find((t) => t.id === m.id) : null;
    if (!task) return { reply: `Não encontrei uma tarefa concluída chamada "${taskTitle}".`, mutated: false };
    if (!dryRun) await prisma.task.update({ where: { id: task.id }, data: { completed: false, completedAt: null } });
    return { reply: `Tarefa "${task.title}" desmarcada! ↩️`, mutated: !dryRun, entities: [entity("task", task.id, task.title, "uncompleted", ctx.today)] };
  }

  if (op === "edit") {
    const tasks = await prisma.task.findMany({ where: { userId: ctx.userId }, select: { id: true, title: true } });
    const m = taskTitle ? findBestMatch(tasks.map((t) => ({ id: t.id, name: t.title })), taskTitle) : null;
    const task = m ? tasks.find((t) => t.id === m.id) : null;
    if (!task) return { reply: `Não encontrei a tarefa "${taskTitle}".`, mutated: false };
    const data: Record<string, unknown> = {};
    if (asStr(args.title) && asStr(args.title) !== taskTitle) data.title = asStr(args.title);
    if (isYmd(args.date)) data.date = args.date;
    if (asStr(args.priority)) data.priority = asStr(args.priority);
    if (!Object.keys(data).length) return { reply: `O que você quer mudar na tarefa "${task.title}"?`, mutated: false };
    if (!dryRun) await prisma.task.update({ where: { id: task.id }, data });
    return { reply: `Tarefa "${task.title}" atualizada! ✏️`, mutated: !dryRun, entities: [entity("task", task.id, (data.title as string) || task.title, "updated", ctx.today)] };
  }

  if (op === "delete") {
    const tasks = await prisma.task.findMany({ where: { userId: ctx.userId }, select: { id: true, title: true } });
    const m = taskTitle ? findBestMatch(tasks.map((t) => ({ id: t.id, name: t.title })), taskTitle) : null;
    const task = m ? tasks.find((t) => t.id === m.id) : null;
    if (!task) return { reply: `Não encontrei a tarefa "${taskTitle}".`, mutated: false };
    if (!dryRun) await prisma.task.delete({ where: { id: task.id } });
    return { reply: `Tarefa "${task.title}" excluída! 🗑️`, mutated: !dryRun, entities: [entity("task", task.id, task.title, "deleted", ctx.today)] };
  }

  return { reply: "Não entendi o que fazer com a tarefa.", mutated: false };
};
