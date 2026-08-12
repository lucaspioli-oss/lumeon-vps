"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

interface PresenceContextValue {
  /** userIds atualmente online (app aberto). */
  onlineIds: Set<string>;
  isOnline: (userId?: string | null) => boolean;
}

const PresenceContext = createContext<PresenceContextValue>({
  onlineIds: new Set(),
  isOnline: () => false,
});

export function usePresence() {
  return useContext(PresenceContext);
}

/**
 * Mantém presença global do usuário logado: entra no canal `presence:online`
 * (track pela chave = userId) e expõe quem está online em tempo real. Também
 * pinga `lastSeenAt` periodicamente para o fallback "visto há X" quando offline.
 */
export function PresenceProvider({
  userId,
  children,
}: {
  userId?: string | null;
  children: ReactNode;
}) {
  const [onlineIds, setOnlineIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!userId) return;

    // supabase-js é pesado (~230KB gzip) — import dinâmico tira do bundle
    // inicial de TODAS as páginas (LPs anônimas nunca baixam) e o app carrega
    // async após a hidratação. Comportamento idêntico, só alguns ms mais tarde.
    let cancelled = false;
    let cleanup: (() => void) | null = null;

    import("@/lib/supabase/realtime").then(({ getRealtimeClient, PRESENCE_CHANNEL }) => {
      if (cancelled) return;
      const sb = getRealtimeClient();
      if (!sb) return;

      const channel = sb.channel(PRESENCE_CHANNEL, {
        config: { presence: { key: userId } },
      });

      channel.on("presence", { event: "sync" }, () => {
        const state = channel.presenceState();
        setOnlineIds(new Set(Object.keys(state)));
      });

      channel.subscribe(async (status) => {
        if (status === "SUBSCRIBED") {
          await channel.track({ at: Date.now() });
        }
      });

      // Atualiza lastSeenAt (debounced no servidor) enquanto o app está aberto.
      const ping = () =>
        fetch("/api/presence/ping", { method: "POST" }).catch(() => {});
      ping();
      const interval = setInterval(ping, 90_000);

      // Re-track ao voltar o foco (alguns browsers descartam a conexão).
      const onVisible = () => {
        if (document.visibilityState === "visible") {
          channel.track({ at: Date.now() }).catch(() => {});
          ping();
        }
      };
      document.addEventListener("visibilitychange", onVisible);

      cleanup = () => {
        clearInterval(interval);
        document.removeEventListener("visibilitychange", onVisible);
        sb.removeChannel(channel);
      };
    }).catch(() => { /* chunk falhou — presença fica off, app segue */ });

    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, [userId]);

  return (
    <PresenceContext.Provider
      value={{ onlineIds, isOnline: (id) => !!id && onlineIds.has(id) }}
    >
      {children}
    </PresenceContext.Provider>
  );
}
