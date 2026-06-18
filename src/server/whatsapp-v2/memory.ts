/**
 * Memória de ações recentes por usuário (com IDs).
 *
 * É a peça que faltava no bot legado: depois de criar/editar uma entidade, o bot
 * guardava só TEXTO no histórico (sem ID), então não conseguia entender
 * "isso não é hábito, é refeição" — tinha que adivinhar por nome. Aqui mantemos
 * as últimas N ações COM o ID real, permitindo correção/undo determinístico.
 *
 * In-memory (igual aos mapas de pendências do legado), com TTL. Single-process.
 */

import type { RecentEntity } from "./types";

const MAX_PER_USER = 20;
const TTL_MS = 30 * 60 * 1000; // 30 min

interface Bucket {
  entities: RecentEntity[];
  touchedAt: number;
}

const store = new Map<string, Bucket>();

function nowMs(at?: string): number {
  // Evita Date.now() direto em testes determinísticos: aceita timestamp injetado.
  if (at) {
    const t = Date.parse(at);
    if (!Number.isNaN(t)) return t;
  }
  return Date.now();
}

function prune(bucket: Bucket, ref: number): void {
  bucket.entities = bucket.entities
    .filter((e) => ref - nowMs(e.at) < TTL_MS)
    .slice(-MAX_PER_USER);
}

/** Retorna as ações recentes (mais novas por último), já podadas por TTL. */
export function getRecent(userId: string, ref?: string): RecentEntity[] {
  const bucket = store.get(userId);
  if (!bucket) return [];
  prune(bucket, nowMs(ref));
  return [...bucket.entities];
}

/** Registra novas entidades tocadas por uma ação. */
export function pushRecent(userId: string, entities: RecentEntity[]): void {
  if (!entities.length) return;
  const ref = nowMs(entities[entities.length - 1]?.at);
  const bucket = store.get(userId) ?? { entities: [], touchedAt: ref };
  bucket.entities.push(...entities);
  bucket.touchedAt = ref;
  prune(bucket, ref);
  store.set(userId, bucket);
}

/** Marca uma entidade como removida na memória (após delete/undo). */
export function dropEntity(userId: string, kind: string, id: string): void {
  const bucket = store.get(userId);
  if (!bucket) return;
  bucket.entities = bucket.entities.filter((e) => !(e.kind === kind && e.id === id));
}

/** Limpa a memória de um usuário (ex: nova sessão após longo silêncio). */
export function clearRecent(userId: string): void {
  store.delete(userId);
}

/** Substitui a memória de um usuário — usado pelo harness para semear cenários. */
export function seedRecent(userId: string, entities: RecentEntity[]): void {
  store.set(userId, { entities: [...entities], touchedAt: nowMs() });
}

/**
 * Acha a entidade recente mais relevante para uma correção.
 * Estratégia: a mais recente que bate no kind (se informado), senão a última.
 */
export function findRecentForCorrection(
  userId: string,
  opts: { kind?: string; ref?: string } = {},
): RecentEntity | null {
  const list = getRecent(userId, opts.ref);
  if (list.length === 0) return null;
  if (opts.kind) {
    for (let i = list.length - 1; i >= 0; i--) {
      if (list[i].kind === opts.kind) return list[i];
    }
  }
  return list[list.length - 1];
}
