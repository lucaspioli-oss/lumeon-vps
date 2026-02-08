"use client";

import { useState, useEffect, useCallback } from "react";

// Cache global do módulo - compartilhado entre todas as instâncias do hook
let cachedDate: string | null = null;
let cacheTimestamp = 0;
let fetchPromise: Promise<string> | null = null;
const CACHE_DURATION = 5 * 60 * 1000; // 5 minutos

/**
 * Hook que retorna a data real do servidor.
 * Previne manipulação de data pelo usuário alterando o relógio do dispositivo.
 * Usa cache de 5 minutos para evitar requests excessivos.
 */
export function useServerDate() {
  const [serverDate, setServerDate] = useState<string>(cachedDate || "");
  const [loading, setLoading] = useState(!cachedDate);

  const fetchServerDate = useCallback(async (): Promise<string> => {
    // Usa cache se ainda é válido
    if (cachedDate && Date.now() - cacheTimestamp < CACHE_DURATION) {
      setServerDate(cachedDate);
      setLoading(false);
      return cachedDate;
    }

    // Evita múltiplos fetches simultâneos
    if (fetchPromise) {
      const date = await fetchPromise;
      setServerDate(date);
      setLoading(false);
      return date;
    }

    fetchPromise = (async () => {
      try {
        const res = await fetch("/api/server-time");
        const data = await res.json();
        cachedDate = data.date;
        cacheTimestamp = Date.now();
        return data.date as string;
      } catch (error) {
        console.error("Failed to fetch server time:", error);
        // Fallback: usa data local (melhor que nada)
        const fallback = new Date().toISOString().split("T")[0];
        return fallback;
      } finally {
        fetchPromise = null;
      }
    })();

    const date = await fetchPromise;
    setServerDate(date);
    setLoading(false);
    return date;
  }, []);

  useEffect(() => {
    fetchServerDate();
  }, [fetchServerDate]);

  return { serverDate, loading, refetch: fetchServerDate };
}

/**
 * Função standalone para buscar a data do servidor (sem hook).
 * Útil em callbacks e event handlers.
 */
export async function fetchServerDate(): Promise<string> {
  if (cachedDate && Date.now() - cacheTimestamp < CACHE_DURATION) {
    return cachedDate;
  }

  try {
    const res = await fetch("/api/server-time");
    const data = await res.json();
    cachedDate = data.date;
    cacheTimestamp = Date.now();
    return data.date;
  } catch (error) {
    console.error("Failed to fetch server time:", error);
    return new Date().toISOString().split("T")[0];
  }
}
