"use client";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Cliente Supabase usado APENAS para Realtime (presence + broadcast) no
 * browser. Auth do app é NextAuth — aqui não persistimos sessão Supabase.
 * Singleton: reusa a mesma conexão WebSocket em toda a aba.
 */
let client: SupabaseClient | null = null;

export function getRealtimeClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) return null;
  if (!client) {
    client = createClient(url, anon, {
      auth: { persistSession: false, autoRefreshToken: false },
      realtime: { params: { eventsPerSecond: 10 } },
    });
  }
  return client;
}

/** Canal global de presença — todo usuário logado entra ao abrir o app. */
export const PRESENCE_CHANNEL = "presence:online";

/** Canal do chat de uma comunidade (sala única). */
export const communityChannel = (communityId: string) => `community:${communityId}`;

/** Eventos de broadcast do chat de comunidade. */
export const CHAT_EVENTS = {
  newMessage: "new_message",
  typing: "typing",
} as const;
