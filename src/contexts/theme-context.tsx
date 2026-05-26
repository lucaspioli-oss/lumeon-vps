"use client";

import { createContext, useContext, useState, useEffect, useCallback, useRef } from "react";

export type Palette = "violet" | "blue" | "green" | "rose" | "amber";
export type ColorMode = "dark" | "light";

interface ThemeContextValue {
  palette: Palette;
  colorMode: ColorMode;
  setPalette: (p: Palette) => void;
  toggleColorMode: (event?: React.MouseEvent) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

const STORAGE_KEY_PALETTE = "lumeon-palette";
const STORAGE_KEY_MODE = "lumeon-color-mode";

function applyThemeToDOM(palette: Palette, mode: ColorMode) {
  const html = document.documentElement;
  html.setAttribute("data-palette", palette);
  html.classList.remove("dark", "light");
  html.classList.add(mode === "light" ? "light" : "dark");
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [palette, setPaletteState] = useState<Palette>("violet");
  const [colorMode, setColorModeState] = useState<ColorMode>("dark");
  const initialized = useRef(false);

  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;

    const storedPalette = localStorage.getItem(STORAGE_KEY_PALETTE) as Palette | null;
    const storedMode = localStorage.getItem(STORAGE_KEY_MODE) as ColorMode | null;

    const p = storedPalette || "violet";
    const m: ColorMode = storedMode || "dark"; // dark é o padrão do brand

    setPaletteState(p);
    setColorModeState(m);
    applyThemeToDOM(p, m);

    // Background sync with API — alinha paleta e colorMode com o servidor
    fetch("/api/settings")
      .then((res) => res.json())
      .then((data) => {
        if (!data || data.error) return;
        const apiPalette = (data.palette as Palette) || "violet";
        const apiMode = (data.colorMode as ColorMode) || "dark";
        // If no local preference, use API value
        if (!storedPalette && apiPalette !== p) {
          setPaletteState(apiPalette);
          localStorage.setItem(STORAGE_KEY_PALETTE, apiPalette);
          applyThemeToDOM(apiPalette, storedMode || apiMode);
        }
        if (!storedMode && apiMode !== m) {
          setColorModeState(apiMode);
          localStorage.setItem(STORAGE_KEY_MODE, apiMode);
          applyThemeToDOM(storedPalette || apiPalette, apiMode);
        }
      })
      .catch(() => {});
  }, []);

  const setPalette = useCallback((p: Palette) => {
    setPaletteState(p);
    localStorage.setItem(STORAGE_KEY_PALETTE, p);
    document.documentElement.setAttribute("data-palette", p);

    fetch("/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ palette: p }),
    }).catch(() => {});
  }, []);

  const toggleColorMode = useCallback(
    (event?: React.MouseEvent) => {
      setColorModeState((prev) => {
        const next: ColorMode = prev === "dark" ? "light" : "dark";

        const commit = () => {
          applyThemeToDOM(
            (localStorage.getItem(STORAGE_KEY_PALETTE) as Palette | null) || "violet",
            next
          );
        };

        localStorage.setItem(STORAGE_KEY_MODE, next);
        fetch("/api/settings", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ colorMode: next }),
        }).catch(() => {});

        // Animação de revelação em onda a partir do ponto clicado (clip-reveal).
        const doc = document as Document & {
          startViewTransition?: (cb: () => void) => void;
        };
        const prefersReduced = window.matchMedia(
          "(prefers-reduced-motion: reduce)"
        ).matches;

        if (doc.startViewTransition && !prefersReduced) {
          const x = event ? (event.clientX / window.innerWidth) * 100 : 50;
          const y = event ? (event.clientY / window.innerHeight) * 100 : 50;
          document.documentElement.style.setProperty("--toggle-x", `${x}%`);
          document.documentElement.style.setProperty("--toggle-y", `${y}%`);
          doc.startViewTransition(commit);
        } else {
          commit();
        }

        return next;
      });
    },
    []
  );

  return (
    <ThemeContext.Provider value={{ palette, colorMode, setPalette, toggleColorMode }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used within ThemeProvider");
  return ctx;
}
