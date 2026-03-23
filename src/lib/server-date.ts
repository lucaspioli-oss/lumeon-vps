import { format } from "date-fns";
import { prisma } from "@/lib/db";

/**
 * Retorna a data atual do SERVIDOR como string YYYY-MM-DD.
 * SEMPRE use esta função em API routes em vez de confiar em datas enviadas pelo cliente.
 * Isso previne manipulação de streaks/recompensas via alteração de relógio do dispositivo.
 */
export function getServerDate(): string {
  return format(new Date(), "yyyy-MM-dd");
}

/**
 * Retorna o objeto Date atual do servidor.
 */
export function getServerNow(): Date {
  return new Date();
}

/**
 * Retorna a data de ontem do servidor como string YYYY-MM-DD.
 */
export function getServerYesterday(): string {
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  return format(yesterday, "yyyy-MM-dd");
}

/**
 * Retorna o "dia lógico" do usuário.
 * Se o user tem um Day ativo (checked in, não checked out),
 * retorna a date desse Day — mesmo que a meia-noite já tenha passado.
 * Caso contrário, retorna a data do calendário (getServerDate).
 */
export async function getActiveDate(userId: string): Promise<string> {
  const activeDay = await prisma.day.findFirst({
    where: { userId, status: "active" },
    orderBy: { date: "desc" },
    select: { date: true },
  });
  return activeDay?.date ?? getServerDate();
}
