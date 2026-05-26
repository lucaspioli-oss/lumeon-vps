"use client";

import { createContext, useContext, useState, useCallback, useEffect } from "react";
import { usePathname } from "next/navigation";
import { ComposerModal } from "./composer-modal";

interface ComposerContextValue {
  open: (slug?: string) => void;
  close: () => void;
  isOpen: boolean;
}

const ComposerContext = createContext<ComposerContextValue | null>(null);

export function useComposer() {
  const ctx = useContext(ComposerContext);
  if (!ctx) {
    // No-op fallback when used outside provider (e.g., dev hot reload)
    return {
      open: () => {},
      close: () => {},
      isOpen: false,
    };
  }
  return ctx;
}

export function ComposerProvider({ children }: { children: React.ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const [slug, setSlug] = useState<string | undefined>(undefined);
  const pathname = usePathname();

  const open = useCallback((s?: string) => {
    setSlug(s);
    setIsOpen(true);
  }, []);
  const close = useCallback(() => {
    setIsOpen(false);
  }, []);

  // Auto-detect current community from path
  useEffect(() => {
    const m = pathname.match(/^\/comunidade\/([^/]+)/);
    if (m && m[1] !== "explorar" && m[1] !== "propor") {
      setSlug(m[1]);
    }
  }, [pathname]);

  // Listen to global event (lets bottom-nav etc. trigger without context)
  useEffect(() => {
    const handler = (e: Event) => {
      const ev = e as CustomEvent<{ slug?: string }>;
      open(ev.detail?.slug);
    };
    window.addEventListener("composer:open", handler);
    return () => window.removeEventListener("composer:open", handler);
  }, [open]);

  return (
    <ComposerContext.Provider value={{ open, close, isOpen }}>
      {children}
      <ComposerModal open={isOpen} onClose={close} defaultSlug={slug} />
    </ComposerContext.Provider>
  );
}
