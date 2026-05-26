"use client";

import {
  useState,
  useRef,
  useEffect,
  useCallback,
  type KeyboardEvent,
} from "react";
import Image from "next/image";
import { cn } from "@/lib/utils";

interface UserResult {
  id: string;
  username: string | null;
  name: string | null;
  image: string | null;
}

interface Props {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  maxLength?: number;
  rows?: number;
  autoFocus?: boolean;
  disabled?: boolean;
  className?: string;
  /** Repassado quando o dropdown de menções NÃO está capturando a tecla. */
  onKeyDown?: (e: KeyboardEvent<HTMLTextAreaElement>) => void;
  onFocus?: () => void;
}

// Detecta "@parcial" imediatamente antes do cursor (sem caractere de palavra
// antes do @, pra não disparar dentro de e-mails/menções já fechadas).
const TRIGGER_REGEX = /(^|[^a-zA-Z0-9_])@([a-z0-9_]{0,20})$/i;

/**
 * Textarea com autocomplete de menções (@username). Busca usuários em
 * /api/users/search e insere `@username ` ao selecionar.
 */
export function MentionTextarea({
  value,
  onChange,
  placeholder,
  maxLength,
  rows,
  autoFocus,
  disabled,
  className,
  onKeyDown,
  onFocus,
}: Props) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [query, setQuery] = useState<string | null>(null);
  const [triggerStart, setTriggerStart] = useState<number>(-1);
  const [results, setResults] = useState<UserResult[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [open, setOpen] = useState(false);

  // Detecta o gatilho de menção a partir do texto antes do cursor.
  const detectTrigger = useCallback((text: string, caret: number) => {
    const before = text.slice(0, caret);
    const match = before.match(TRIGGER_REGEX);
    if (match) {
      // posição do "@": fim do texto - tamanho do parcial - 1
      const partial = match[2];
      setTriggerStart(caret - partial.length - 1);
      setQuery(partial.toLowerCase());
      setOpen(true);
      setActiveIndex(0);
    } else {
      setOpen(false);
      setQuery(null);
      setTriggerStart(-1);
    }
  }, []);

  // Busca debounced + cancelável.
  useEffect(() => {
    if (query === null) {
      setResults([]);
      return;
    }
    if (query.length < 1) {
      // "@" sozinho: não busca ainda, mas mantém o popup pronto
      setResults([]);
      return;
    }
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/users/search?q=${encodeURIComponent(query)}`,
          { signal: ctrl.signal },
        );
        if (!res.ok) return;
        const data = (await res.json()) as { results: UserResult[] };
        setResults(data.results ?? []);
        setActiveIndex(0);
      } catch {
        // abort/erro: ignora
      }
    }, 180);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [query]);

  function handleChange(e: React.ChangeEvent<HTMLTextAreaElement>) {
    const text = e.target.value;
    onChange(text);
    detectTrigger(text, e.target.selectionStart ?? text.length);
  }

  function selectUser(user: UserResult) {
    if (!user.username || triggerStart < 0) return;
    const caret = textareaRef.current?.selectionStart ?? value.length;
    const before = value.slice(0, triggerStart);
    const after = value.slice(caret);
    const insert = `@${user.username} `;
    const next = before + insert + after;
    onChange(next);
    setOpen(false);
    setQuery(null);
    // Reposiciona o cursor logo após a menção inserida.
    const newCaret = before.length + insert.length;
    requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (el) {
        el.focus();
        el.setSelectionRange(newCaret, newCaret);
      }
    });
  }

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (open && results.length > 0) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setActiveIndex((i) => (i + 1) % results.length);
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setActiveIndex((i) => (i - 1 + results.length) % results.length);
        return;
      }
      if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        selectUser(results[activeIndex]);
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        setOpen(false);
        return;
      }
    }
    onKeyDown?.(e);
  }

  const showDropdown = open && query !== null && query.length >= 1 && results.length > 0;

  return (
    <div className="relative">
      <textarea
        ref={textareaRef}
        value={value}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        onClick={(e) =>
          detectTrigger(value, e.currentTarget.selectionStart ?? value.length)
        }
        onFocus={onFocus}
        placeholder={placeholder}
        maxLength={maxLength}
        rows={rows}
        autoFocus={autoFocus}
        disabled={disabled}
        className={className}
      />

      {showDropdown && (
        <ul className="absolute z-50 left-0 right-0 mt-1 max-h-60 overflow-y-auto rounded-xl border border-slate-700 bg-surface-elevated shadow-xl shadow-black/40 py-1">
          {results.map((u, i) => (
            <li key={u.id}>
              <button
                type="button"
                // onMouseDown (não onClick) pra não perder o foco/seleção antes de inserir
                onMouseDown={(e) => {
                  e.preventDefault();
                  selectUser(u);
                }}
                className={cn(
                  "w-full flex items-center gap-2.5 px-3 py-2 text-left transition-colors",
                  i === activeIndex ? "bg-slate-700/60" : "hover:bg-slate-800/60",
                )}
              >
                <div className="w-7 h-7 shrink-0 rounded-full overflow-hidden flex items-center justify-center bg-surface-card border border-slate-700">
                  {u.image ? (
                    <Image
                      src={u.image}
                      alt=""
                      width={28}
                      height={28}
                      className="object-cover w-full h-full"
                      unoptimized
                    />
                  ) : (
                    <span className="text-[10px] font-bold text-white">
                      {(u.username ?? u.name ?? "?")[0]?.toUpperCase()}
                    </span>
                  )}
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-zinc-100 truncate">
                    @{u.username}
                  </div>
                  {u.name && (
                    <div className="text-[11px] text-zinc-500 truncate">
                      {u.name}
                    </div>
                  )}
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
