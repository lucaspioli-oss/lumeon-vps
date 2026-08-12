"use client";

/**
 * Mockups fiéis e animados para as landing pages /2, /en, /es.
 *
 * - StudyMockup: recria a aba "Hoje" do módulo de Estudos (ciclo, meta da
 *   semana, revisões espaçadas 1·7·30·90 dias). Baseado em
 *   src/app/estudos/estudos-client.tsx + dashboard/estudos-widget.tsx.
 * - FocusBlockerMockup: recria o "Modo Foco" do app iOS (bloqueio de apps
 *   por minutos comprados com moedas). Baseado em src/lib/focus-packages.ts.
 *
 * Localizados via prop `lang` ("pt" | "en" | "es"). Visual/numéricos iguais
 * entre idiomas — só o texto muda.
 */

import { useEffect, useState } from "react";
import {
  GraduationCap,
  Flame,
  Target,
  RotateCcw,
  Sun,
  ListTodo,
  History,
  Check,
  Lock,
  ShieldCheck,
  Coins,
  Play,
} from "lucide-react";
import { cn } from "@/lib/utils";

export type LpLang = "pt" | "en" | "es";

/* ================================================================== */
/*  Dicionários                                                        */
/* ================================================================== */

const STUDY_T: Record<LpLang, {
  url: string;
  title: string;
  tabs: [string, string, string];
  nowCycle: string;
  subject: string;
  reason: string;
  next: string;
  nextA: string;
  nextB: string;
  weekGoal: string;
  streak: string;
  goalDone: string;
  reviewsToday: string;
  reviews: { subject: string; topic: string; interval: string; color: string }[];
  studyNow: string;
}> = {
  pt: {
    url: "lumeonapp.com/estudos",
    title: "Estudos",
    tabs: ["Hoje", "Plano", "Histórico"],
    nowCycle: "Agora no ciclo",
    subject: "Matemática",
    reason: "Matéria mais atrasada do seu ciclo",
    next: "Depois:",
    nextA: "Redação",
    nextB: "Física",
    weekGoal: "Meta da semana",
    streak: "12 dias",
    goalDone: "Meta batida! 🎯",
    reviewsToday: "Revisões de hoje",
    reviews: [
      { subject: "Biologia", topic: "Citologia", interval: "7 dias", color: "#22c55e" },
      { subject: "História", topic: "Era Vargas", interval: "30 dias", color: "#f59e0b" },
      { subject: "Matemática", topic: "Funções", interval: "1 dia", color: "#6366f1" },
    ],
    studyNow: "Estudar agora",
  },
  en: {
    url: "lumeonapp.com/study",
    title: "Study",
    tabs: ["Today", "Plan", "History"],
    nowCycle: "Up next in your cycle",
    subject: "Calculus",
    reason: "Most overdue subject in your cycle",
    next: "After:",
    nextA: "Writing",
    nextB: "Physics",
    weekGoal: "Weekly goal",
    streak: "12 days",
    goalDone: "Goal smashed! 🎯",
    reviewsToday: "Today's reviews",
    reviews: [
      { subject: "Biology", topic: "Cytology", interval: "7 days", color: "#22c55e" },
      { subject: "History", topic: "Cold War", interval: "30 days", color: "#f59e0b" },
      { subject: "Calculus", topic: "Functions", interval: "1 day", color: "#6366f1" },
    ],
    studyNow: "Study now",
  },
  es: {
    url: "lumeonapp.com/estudios",
    title: "Estudios",
    tabs: ["Hoy", "Plan", "Historial"],
    nowCycle: "Ahora en tu ciclo",
    subject: "Matemáticas",
    reason: "Materia más atrasada de tu ciclo",
    next: "Después:",
    nextA: "Redacción",
    nextB: "Física",
    weekGoal: "Meta de la semana",
    streak: "12 días",
    goalDone: "¡Meta lograda! 🎯",
    reviewsToday: "Repasos de hoy",
    reviews: [
      { subject: "Biología", topic: "Citología", interval: "7 días", color: "#22c55e" },
      { subject: "Historia", topic: "Guerra Fría", interval: "30 días", color: "#f59e0b" },
      { subject: "Matemáticas", topic: "Funciones", interval: "1 día", color: "#6366f1" },
    ],
    studyNow: "Estudiar ahora",
  },
};

const FOCUS_T: Record<LpLang, {
  title: string;
  subtitle: string;
  remaining: string;
  blocked: string;
  trade: string;
  coins: string;
  active: string;
}> = {
  pt: {
    title: "Modo Foco",
    subtitle: "Apps que te distraem, bloqueados.",
    remaining: "restantes",
    blocked: "Apps bloqueados",
    trade: "Troque moedas por foco",
    coins: "moedas",
    active: "Foco ativo",
  },
  en: {
    title: "Focus Mode",
    subtitle: "The apps that distract you, blocked.",
    remaining: "left",
    blocked: "Blocked apps",
    trade: "Trade coins for focus",
    coins: "coins",
    active: "Focus on",
  },
  es: {
    title: "Modo Enfoque",
    subtitle: "Las apps que te distraen, bloqueadas.",
    remaining: "restantes",
    blocked: "Apps bloqueadas",
    trade: "Cambia monedas por enfoque",
    coins: "monedas",
    active: "Enfoque activo",
  },
};

/* ================================================================== */
/*  Browser chrome (igual ao DesktopMockupVideo das LPs)               */
/* ================================================================== */

function BrowserChrome({ url, children }: { url: string; children: React.ReactNode }) {
  return (
    <div className="relative rounded-xl overflow-hidden shadow-2xl shadow-black/40">
      <div className="flex items-center gap-2 px-4 py-2.5 bg-[#1a1a2e]">
        <div className="flex gap-1.5">
          <div className="w-3 h-3 rounded-full bg-red-500/70" />
          <div className="w-3 h-3 rounded-full bg-yellow-500/70" />
          <div className="w-3 h-3 rounded-full bg-green-500/70" />
        </div>
        <div className="flex-1 mx-4">
          <div className="h-6 bg-white/5 rounded-md flex items-center px-3">
            <Lock size={10} className="text-green-400 mr-1.5" />
            <span className="text-[11px] text-[#8A8F98]">{url}</span>
          </div>
        </div>
      </div>
      {children}
    </div>
  );
}

/* ================================================================== */
/*  StudyMockup — aba "Hoje" do módulo de Estudos                      */
/* ================================================================== */

export function StudyMockup({ lang = "pt", className }: { lang?: LpLang; className?: string }) {
  const t = STUDY_T[lang];
  // Barra da meta da semana "enchendo" em loop, para dar vida ao demo.
  const [pct, setPct] = useState(28);
  // Índice da revisão que está sendo marcada como concluída (animação).
  const [checked, setChecked] = useState<number | null>(null);

  useEffect(() => {
    const grow = setInterval(() => {
      setPct((p) => (p >= 78 ? 28 : p + 2));
    }, 90);
    return () => clearInterval(grow);
  }, []);

  useEffect(() => {
    let on = true;
    const cycle = () => {
      if (!on) return;
      setChecked(0);
      setTimeout(() => on && setChecked(null), 1800);
    };
    const iv = setInterval(cycle, 4200);
    const first = setTimeout(cycle, 1200);
    return () => {
      on = false;
      clearInterval(iv);
      clearTimeout(first);
    };
  }, []);

  return (
    <BrowserChrome url={t.url}>
      <div className={cn("bg-[#0B0F1A] p-4 sm:p-5", className)}>
        {/* Header */}
        <div className="flex items-center gap-2 mb-4">
          <GraduationCap className="w-5 h-5 text-indigo-400" />
          <h3 className="text-base font-semibold text-zinc-100">{t.title}</h3>
          <span className="flex items-center gap-0.5 text-xs font-bold text-amber-400 ml-1">
            <Flame className="w-3.5 h-3.5" /> 12
          </span>
        </div>

        {/* Sub-tabs */}
        <div className="flex gap-1 p-1 rounded-xl bg-zinc-900/60 border border-zinc-800 mb-4">
          {t.tabs.map((tab, i) => {
            const Icon = [Sun, ListTodo, History][i];
            const active = i === 0;
            return (
              <div
                key={tab}
                className={cn(
                  "relative flex items-center gap-1.5 flex-1 justify-center px-3 py-1.5 rounded-lg text-xs font-medium",
                  active ? "bg-indigo-500/15 text-indigo-300" : "text-zinc-400",
                )}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab}
                {i === 0 && (
                  <span className="ml-0.5 grid place-items-center min-w-[16px] h-[16px] px-1 rounded-full bg-indigo-500 text-white text-[9px] font-bold">
                    3
                  </span>
                )}
              </div>
            );
          })}
        </div>

        {/* Agora no ciclo */}
        <div className="rounded-2xl bg-surface-card border border-indigo-500/30 p-4 mb-3 shadow-[0_0_25px_-8px_rgba(99,102,241,0.5)]">
          <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-300/90 mb-1.5">
            {t.nowCycle}
          </p>
          <div className="flex items-center gap-2.5">
            <span className="w-3 h-3 rounded-full bg-indigo-400 shrink-0 animate-pulse" />
            <span className="text-lg font-bold text-zinc-100">{t.subject}</span>
          </div>
          <p className="text-[11px] text-zinc-500 mt-0.5">{t.reason}</p>
          <div className="mt-2.5 flex items-center gap-1.5 text-[11px] text-zinc-500">
            <span>{t.next}</span>
            {[
              { name: t.nextA, color: "#ec4899" },
              { name: t.nextB, color: "#06b6d4" },
            ].map((q) => (
              <span
                key={q.name}
                className="inline-flex items-center gap-1.5 rounded-md bg-zinc-900/60 border border-zinc-800 px-1.5 py-0.5 text-zinc-400"
              >
                <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: q.color }} />
                {q.name}
              </span>
            ))}
          </div>
        </div>

        {/* Meta da semana */}
        <div className="rounded-2xl bg-surface-card border border-zinc-800 p-4 mb-3">
          <div className="flex items-center justify-between mb-2">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-zinc-200">
              <Target className="w-3.5 h-3.5 text-indigo-400" /> {t.weekGoal}
            </p>
            <span className="flex items-center gap-1 text-[11px] font-bold text-amber-400">
              <Flame className="w-3 h-3" /> {t.streak}
            </span>
          </div>
          <div className="flex items-center justify-between text-[11px] text-zinc-400 mb-1.5">
            <span>
              <span className="font-semibold text-zinc-200">
                {(pct / 100 * 12).toFixed(1).replace(".", lang === "en" ? "." : ",")}h
              </span>{" "}
              / 12h
            </span>
            <span className={cn("font-semibold", pct >= 78 ? "text-emerald-400" : "text-indigo-300")}>
              {pct}%
            </span>
          </div>
          <div className="h-2 rounded-full bg-zinc-800 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-indigo-500 to-violet-400 transition-[width] duration-100 ease-linear"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>

        {/* Revisões de hoje */}
        <h4 className="flex items-center gap-1.5 text-xs font-semibold text-zinc-200 mb-2">
          <RotateCcw className="w-3.5 h-3.5 text-indigo-400" /> {t.reviewsToday}
        </h4>
        <div className="space-y-1.5">
          {t.reviews.map((r, i) => {
            const isChecked = checked === i;
            return (
              <div
                key={r.subject}
                className={cn(
                  "flex items-center gap-2.5 rounded-xl border px-3 py-2 transition-all duration-500",
                  isChecked
                    ? "border-emerald-500/40 bg-emerald-500/5 opacity-60"
                    : "border-zinc-800 bg-zinc-900/40",
                )}
              >
                <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: r.color }} />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium text-zinc-200 truncate">
                    {r.subject} <span className="text-zinc-500">· {r.topic}</span>
                  </p>
                </div>
                <span className="text-[10px] text-zinc-500 shrink-0">{r.interval}</span>
                <span
                  className={cn(
                    "grid place-items-center w-5 h-5 rounded-full border shrink-0 transition-all duration-500",
                    isChecked
                      ? "bg-emerald-500 border-emerald-500 text-white scale-110"
                      : "border-zinc-700 text-transparent",
                  )}
                >
                  <Check className="w-3 h-3" />
                </span>
              </div>
            );
          })}
        </div>

        {/* CTA */}
        <div className="mt-3 w-full flex items-center justify-center gap-2 py-2 rounded-xl text-xs font-semibold bg-indigo-500/15 text-indigo-300">
          <Play className="w-3.5 h-3.5" /> {t.studyNow}
        </div>
      </div>
    </BrowserChrome>
  );
}

/* ================================================================== */
/*  FocusBlockerMockup — Modo Foco (app iOS)                           */
/* ================================================================== */

const BLOCKED_APPS = [
  { name: "Instagram", from: "#f9ce34", via: "#ee2a7b", to: "#6228d7" },
  { name: "TikTok", from: "#25F4EE", via: "#000000", to: "#FE2C55" },
  { name: "YouTube", from: "#FF0000", via: "#CC0000", to: "#990000" },
  { name: "X", from: "#1d1d1f", via: "#000000", to: "#1d1d1f" },
];

const PACKAGES = [
  { min: 15, coins: 4 },
  { min: 30, coins: 8 },
  { min: 60, coins: 16 },
];

const TOTAL = 25 * 60; // 25:00

export function FocusBlockerMockup({ lang = "pt", className }: { lang?: LpLang; className?: string }) {
  const t = FOCUS_T[lang];
  const [left, setLeft] = useState(24 * 60 + 59); // 24:59

  useEffect(() => {
    const iv = setInterval(() => {
      setLeft((s) => (s <= 1 ? 24 * 60 + 59 : s - 1));
    }, 1000);
    return () => clearInterval(iv);
  }, []);

  const mm = String(Math.floor(left / 60)).padStart(2, "0");
  const ss = String(left % 60).padStart(2, "0");
  const frac = left / TOTAL;
  const R = 52;
  const C = 2 * Math.PI * R;
  const offset = C * (1 - frac);

  return (
    <div className={cn("relative mx-auto", className)}>
      {/* Phone frame (igual ao PhoneMockup das LPs) */}
      <div className="relative rounded-[2.5rem] bg-gradient-to-b from-[#303035] via-[#2A2A2E] to-[#1C1C20] p-[5px] shadow-2xl shadow-black/70">
        <div className="absolute inset-0 rounded-[2.5rem] bg-gradient-to-tr from-transparent via-white/[0.06] to-transparent pointer-events-none" />
        <div className="absolute top-[12%] -left-[2px] w-[3px] h-[5%] bg-[#303035] rounded-r-sm" />
        <div className="absolute top-[20%] -left-[2px] w-[3px] h-[8%] bg-[#303035] rounded-r-sm" />
        <div className="absolute top-[30%] -left-[2px] w-[3px] h-[8%] bg-[#303035] rounded-r-sm" />
        <div className="absolute top-[22%] -right-[2px] w-[3px] h-[10%] bg-[#303035] rounded-l-sm" />
        <div className="relative rounded-[2.2rem] bg-[#0B0F1A] overflow-hidden" style={{ aspectRatio: "390/844" }}>
          {/* notch */}
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[42%] h-[3.5%] bg-black rounded-b-2xl z-20" />

          <div className="px-5 pt-8 pb-6 h-full flex flex-col">
            {/* status bar faux */}
            <div className="flex items-center justify-between text-[10px] text-zinc-400 mb-5">
              <span className="font-semibold">9:41</span>
              <span className="flex items-center gap-1">
                <span className="inline-flex items-center gap-0.5 text-amber-400 font-semibold">
                  <Coins className="w-3 h-3" /> 240
                </span>
              </span>
            </div>

            {/* Title */}
            <div className="flex items-center gap-2 mb-1">
              <ShieldCheck className="w-5 h-5 text-primary-400" />
              <h3 className="text-lg font-bold text-white">{t.title}</h3>
            </div>
            <p className="text-[11px] text-[#8A8F98] mb-5">{t.subtitle}</p>

            {/* Timer ring */}
            <div className="relative mx-auto mb-5" style={{ width: 132, height: 132 }}>
              <svg width="132" height="132" viewBox="0 0 132 132" className="-rotate-90">
                <circle cx="66" cy="66" r={R} fill="none" stroke="#1f2937" strokeWidth="8" />
                <circle
                  cx="66"
                  cy="66"
                  r={R}
                  fill="none"
                  stroke="url(#focusGrad)"
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={C}
                  strokeDashoffset={offset}
                  style={{ transition: "stroke-dashoffset 1s linear" }}
                />
                <defs>
                  <linearGradient id="focusGrad" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#8B5CF6" />
                    <stop offset="100%" stopColor="#00E5FF" />
                  </linearGradient>
                </defs>
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-2xl font-bold text-white tabular-nums tracking-tight">
                  {mm}:{ss}
                </span>
                <span className="flex items-center gap-1 text-[10px] text-emerald-400 font-medium mt-0.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  {t.active}
                </span>
              </div>
            </div>

            {/* Blocked apps */}
            <p className="text-[10px] font-semibold uppercase tracking-wide text-[#8A8F98] mb-2">
              {t.blocked}
            </p>
            <div className="grid grid-cols-4 gap-2 mb-5">
              {BLOCKED_APPS.map((app) => (
                <div key={app.name} className="flex flex-col items-center gap-1">
                  <div className="relative w-11 h-11 rounded-[14px] overflow-hidden">
                    <div
                      className="absolute inset-0"
                      style={{ background: `linear-gradient(135deg, ${app.from}, ${app.via}, ${app.to})` }}
                    />
                    <div className="absolute inset-0 bg-black/55 backdrop-blur-[1px] grid place-items-center">
                      <Lock className="w-4 h-4 text-white/90" />
                    </div>
                  </div>
                  <span className="text-[8px] text-zinc-500 truncate max-w-full">{app.name}</span>
                </div>
              ))}
            </div>

            {/* Packages */}
            <p className="text-[10px] text-[#8A8F98] mb-2">{t.trade}</p>
            <div className="grid grid-cols-3 gap-2 mt-auto">
              {PACKAGES.map((p, i) => (
                <div
                  key={p.min}
                  className={cn(
                    "rounded-xl border px-2 py-2.5 text-center",
                    i === 1
                      ? "border-primary-500/50 bg-primary-500/10"
                      : "border-zinc-800 bg-zinc-900/40",
                  )}
                >
                  <p className="text-sm font-bold text-white leading-none">{p.min}</p>
                  <p className="text-[8px] text-zinc-500 mb-1">min</p>
                  <p className="flex items-center justify-center gap-0.5 text-[10px] font-semibold text-amber-400">
                    <Coins className="w-2.5 h-2.5" /> {p.coins}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="absolute bottom-[1%] left-1/2 -translate-x-1/2 w-[32%] h-[0.5%] min-h-[3px] bg-white/25 rounded-full" />
        </div>
      </div>
    </div>
  );
}
