"use client";

import { useEffect, useState, useCallback } from "react";
import { SpecialAwardModal, type SpecialAward } from "./special-award-modal";

/**
 * Verifica na entrada do app se o usuário tem um título especial global ainda
 * não reconhecido e, se tiver, exibe o popup de premiação uma única vez.
 * Montado uma vez no ClientProviders (páginas não-isoladas).
 */
export function SpecialAwardWatcher() {
  const [award, setAward] = useState<SpecialAward | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/me/award");
        if (!res.ok) return;
        const data = await res.json();
        if (!cancelled && data?.award) {
          setAward(data.award as SpecialAward);
          setOpen(true);
        }
      } catch {
        /* silencioso — feature não-crítica */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleClose = useCallback(() => {
    setOpen(false);
    // Marca como reconhecido para não repetir (best-effort).
    fetch("/api/me/award", { method: "POST" }).catch(() => {});
  }, []);

  return <SpecialAwardModal isOpen={open} award={award} onClose={handleClose} />;
}
