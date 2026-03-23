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
  html.classList.add(mode);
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
    const m = storedMode || "dark";

    setPaletteState(p);
    setColorModeState(m);
    applyThemeToDOM(p, m);

    // Background sync with API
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
      const newMode: ColorMode = colorMode === "dark" ? "light" : "dark";

      const x = event ? event.clientX : window.innerWidth / 2;
      const y = event ? event.clientY : window.innerHeight / 2;

      document.documentElement.style.setProperty("--toggle-x", `${x}px`);
      document.documentElement.style.setProperty("--toggle-y", `${y}px`);

      const apply = () => {
        setColorModeState(newMode);
        localStorage.setItem(STORAGE_KEY_MODE, newMode);
        applyThemeToDOM(palette, newMode);
      };

      if (document.startViewTransition) {
        document.startViewTransition(apply);
      } else {
        apply();
      }

      fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ colorMode: newMode }),
      }).catch(() => {});
    },
    [colorMode, palette]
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
