import { useEffect, useRef } from "react";

/**
 * Chama `onEscape` quando o usuário pressiona Escape, enquanto `active` for true.
 * Usa ref interna para não re-registrar o listener a cada render.
 */
export function useEscapeKey(onEscape: () => void, active = true): void {
  const ref = useRef(onEscape);
  ref.current = onEscape;

  useEffect(() => {
    if (!active) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") ref.current();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [active]);
}
