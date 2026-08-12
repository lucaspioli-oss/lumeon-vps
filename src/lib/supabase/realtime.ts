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

// Constantes de canais/eventos moradas em realtime-constants.ts (arquivo leve,
// sem supabase-js) e re-exportadas aqui p/ retrocompatibilidade dos importadores.
export {
  PRESENCE_CHANNEL,
  communityChannel,
  CHAT_EVENTS,
  workTimerChannel,
  WORK_TIMER_EVENTS,
} from "@/lib/supabase/realtime-constants";
