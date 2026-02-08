import { format } from "date-fns";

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
