"use client";

import {
  useState,
  useEffect,
  useCallback,
  useRef,
  useMemo,
  Component,
} from "react";
import Link from "next/link";
import Image from "next/image";
import { cn } from "@/lib/utils";
import {
  Sparkles,
  Target,
  DollarSign,
  Utensils,
  CheckSquare,
  Timer,
  Calendar,
  ChevronRight,
  ChevronDown,
  LayoutDashboard,
  Castle,
  Mic,
  AlertTriangle,
  X,
  RefreshCw,
  Trophy,
  Check,
  Shield,
  Lock,
  ArrowRight,
  MessageCircle,
  Zap,
  Heart,
  Pill,
  Gift,
  Star,
  ShieldCheck,
  BadgeCheck,
  KeyRound,
  Dumbbell,
  Rocket,
  Volume2,
  Clock,
  TrendingUp,
  Settings,
} from "lucide-react";
import { loadStripe } from "@stripe/stripe-js";
import {
  EmbeddedCheckoutProvider,
  EmbeddedCheckout,
} from "@stripe/react-stripe-js";
import { LpTracker, lpTrack, lpSetCheckoutOpen } from "@/components/lp/lp-tracker";
import { fbq, PLAN_PRICES } from "@/components/analytics/facebook-pixel";

const stripePromise = loadStripe(process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY!);
type PlanInterval = "monthly" | "quarterly" | "annual";

/* ------------------------------------------------------------------ */
/*  HOOKS                                                               */
/* ------------------------------------------------------------------ */
function useAccordion() {
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const toggle = useCallback(
    (i: number) => setOpenIndex((prev) => (prev === i ? null : i)),
    []
  );
  return { openIndex, toggle };
}

function useInView(threshold = 0.15) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          obs.disconnect();
        }
      },
      { threshold }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [threshold]);
  return { ref, visible };
}

/* ------------------------------------------------------------------ */
/*  FADE IN                                                             */
/* ------------------------------------------------------------------ */
function FadeIn({
  children,
  className,
  delay = 0,
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.opacity = "0";
    el.style.transform = "translateY(32px)";
    const obs = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          obs.disconnect();
          el.animate(
            [
              { opacity: 0, transform: "translateY(32px)" },
              { opacity: 1, transform: "translateY(0px)" },
            ],
            {
              duration: 1000,
              delay,
              easing: "cubic-bezier(0.22, 1, 0.36, 1)",
              fill: "forwards",
            }
          );
        }
      },
      { threshold: 0.01, rootMargin: "0px 0px -50px 0px" }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [delay]);
  return (
    <div
      ref={ref}
      className={className}
      style={{ opacity: 0, transform: "translateY(32px)" }}
    >
      {children}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  ANIMATED GRADIENT TEXT                                              */
/* ------------------------------------------------------------------ */
function AnimatedGradientText({
  children,
  className,
  speed = 2.5,
}: {
  children: React.ReactNode;
  className?: string;
  speed?: number;
}) {
  const spanRef = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = spanRef.current;
    if (!el) return;
    let offset = 0;
    let animId: number;
    const animate = () => {
      offset += speed;
      el.style.backgroundPosition = `${offset}px 0`;
      animId = requestAnimationFrame(animate);
    };
    animate();
    return () => cancelAnimationFrame(animId);
  }, []);
  return (
    <span
      ref={spanRef}
      className={cn("text-transparent bg-clip-text", className)}
      style={{
        backgroundImage:
          "linear-gradient(90deg, #8B5CF6, #00E5FF, #FF2E9F, #FFD700, #8B5CF6, #00E5FF, #FF2E9F, #FFD700, #8B5CF6)",
        backgroundSize: "400% 100%",
        WebkitBackgroundClip: "text",
        WebkitTextFillColor: "transparent",
      }}
    >
      {children}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/*  STARRY BACKGROUND                                                   */
/* ------------------------------------------------------------------ */
function StarryBackground() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let W = window.innerWidth;
    let H = window.innerHeight;
    const resize = () => {
      W = window.innerWidth;
      H = window.innerHeight;
      canvas.width = W;
      canvas.height = H;
    };
    resize();
    window.addEventListener("resize", resize);
    let lastScrollY = window.scrollY;
    let scrollVelocity = 0;
    let smoothVelocity = 0;
    let lastScrollTime = performance.now();
    const onScroll = () => {
      const now = performance.now();
      const dt = Math.max(now - lastScrollTime, 1);
      const dy = window.scrollY - lastScrollY;
      scrollVelocity = (dy / dt) * 16;
      lastScrollY = window.scrollY;
      lastScrollTime = now;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    // Mobile: captura velocidade via touchmove (scroll iOS dispara tarde demais)
    let touchLastY = 0;
    let touchLastT = 0;
    const onTouchStart = (e: TouchEvent) => {
      touchLastY = e.touches[0].clientY;
      touchLastT = performance.now();
    };
    const onTouchMove = (e: TouchEvent) => {
      const now = performance.now();
      const dt = Math.max(now - touchLastT, 1);
      const dy = touchLastY - e.touches[0].clientY;
      scrollVelocity = (dy / dt) * 18;
      touchLastY = e.touches[0].clientY;
      touchLastT = now;
      lastScrollTime = now;
    };
    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: true });
    interface Particle {
      x: number; y: number; vx: number; vy: number;
      size: number; baseOpacity: number; speed: number;
      phase: number; color: string; weight: number; drift: number;
    }
    const colors = ["#FFFFFF","#FFFFFF","#C4B5FD","#8B5CF6","#00E5FF","#FF2E9F"];
    const particles: Particle[] = [];
    const count = window.innerWidth < 768 ? 50 : 100;
    for (let i = 0; i < count; i++) {
      particles.push({
        x: Math.random() * W, y: Math.random() * H, vx: 0, vy: 0,
        size: 0.5 + Math.random() * 2.5,
        baseOpacity: 0.06 + Math.random() * 0.35,
        speed: 0.4 + Math.random() * 1.2,
        phase: Math.random() * Math.PI * 2,
        color: colors[Math.floor(Math.random() * colors.length)],
        weight: 0.3 + Math.random() * 1.5,
        drift: (Math.random() - 0.5) * 0.3,
      });
    }
    let animId: number;
    let time = 0;
    const animate = () => {
      time += 0.012;
      const isScrolling = performance.now() - lastScrollTime < 100;
      if (isScrolling) {
        smoothVelocity += (scrollVelocity - smoothVelocity) * 0.3;
      } else {
        smoothVelocity *= 0.96;
        if (Math.abs(smoothVelocity) < 0.01) smoothVelocity = 0;
      }
      ctx.clearRect(0, 0, W, H);
      for (const p of particles) {
        const isMobile = W < 768;
        const forceScale = isMobile ? 0.04 : 0.015;
        const scrollForceY = -smoothVelocity * p.weight * (isMobile ? 1.2 : 0.6);
        const scrollForceX = smoothVelocity * Math.sin(p.phase) * p.weight * (isMobile ? 0.5 : 0.2);
        p.vx += scrollForceX * forceScale + Math.sin(time * p.speed * 0.7 + p.phase) * 0.02 + p.drift * 0.02;
        p.vy += scrollForceY * forceScale + Math.cos(time * p.speed * 0.5 + p.phase * 1.3) * 0.015;
        p.vx *= 0.97; p.vy *= 0.97;
        const maxV = 4;
        p.vx = Math.max(-maxV, Math.min(maxV, p.vx));
        p.vy = Math.max(-maxV, Math.min(maxV, p.vy));
        p.x += p.vx; p.y += p.vy;
        if (p.x < -10) p.x = W + 10;
        if (p.x > W + 10) p.x = -10;
        if (p.y < -10) p.y = H + 10;
        if (p.y > H + 10) p.y = -10;
        const twinkle = 0.3 + 0.7 * Math.sin(time * p.speed + p.phase);
        const velocityMag = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
        const brightBoost = Math.min(velocityMag * 0.15, 0.4);
        const alpha = Math.min((p.baseOpacity + brightBoost) * twinkle, 1);
        const glowSize = p.size > 1 ? p.size * (4 + velocityMag * 0.4) : 0;
        ctx.globalAlpha = alpha;
        ctx.shadowColor = p.color;
        ctx.shadowBlur = glowSize;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.fill();
        ctx.shadowBlur = 0;
      }
      ctx.globalAlpha = 1;
      animId = requestAnimationFrame(animate);
    };
    animate();
    const onVisibility = () => {
      if (document.hidden) {
        cancelAnimationFrame(animId);
      } else {
        time = 0;
        smoothVelocity = 0;
        animId = requestAnimationFrame(animate);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener("resize", resize);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchmove", onTouchMove);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);
  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 -z-10 pointer-events-none"
      style={{ width: "100%", height: "100%" }}
    />
  );
}

/* ------------------------------------------------------------------ */
/*  MOCKUPS                                                             */
/* ------------------------------------------------------------------ */
function PhoneMockup({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("relative mx-auto", className)}>
      <div className="relative rounded-[2.5rem] bg-gradient-to-b from-[#303035] via-[#2A2A2E] to-[#1C1C20] p-[5px] shadow-2xl shadow-black/70">
        <div className="absolute inset-0 rounded-[2.5rem] bg-gradient-to-tr from-transparent via-white/[0.06] to-transparent pointer-events-none" />
        <div className="absolute top-[12%] -left-[2px] w-[3px] h-[5%] bg-[#303035] rounded-r-sm" />
        <div className="absolute top-[20%] -left-[2px] w-[3px] h-[8%] bg-[#303035] rounded-r-sm" />
        <div className="absolute top-[30%] -left-[2px] w-[3px] h-[8%] bg-[#303035] rounded-r-sm" />
        <div className="absolute top-[22%] -right-[2px] w-[3px] h-[10%] bg-[#303035] rounded-l-sm" />
        <div className="relative rounded-[2.2rem] bg-black overflow-hidden">
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[42%] h-[3.5%] bg-black rounded-b-2xl z-10" />
          {children}
          <div className="absolute bottom-[1%] left-1/2 -translate-x-1/2 w-[32%] h-[0.5%] min-h-[3px] bg-white/25 rounded-full" />
        </div>
      </div>
    </div>
  );
}

function PhoneMockupVideo({ src, className }: { src: string; className?: string }) {
  return (
    <PhoneMockup className={className}>
      <video src={src} autoPlay loop muted playsInline className="w-full h-auto block" />
    </PhoneMockup>
  );
}

function DesktopMockupVideo({ src, className }: { src: string; className?: string }) {
  return (
    <div className={cn("relative rounded-xl overflow-hidden shadow-2xl shadow-black/40", className)}>
      <div className="flex items-center gap-2 px-4 py-2.5 bg-[#1a1a2e]">
        <div className="flex gap-1.5">
          <div className="w-3 h-3 rounded-full bg-red-500/70" />
          <div className="w-3 h-3 rounded-full bg-yellow-500/70" />
          <div className="w-3 h-3 rounded-full bg-green-500/70" />
        </div>
        <div className="flex-1 mx-4">
          <div className="h-6 bg-white/5 rounded-md flex items-center px-3">
            <Lock size={10} className="text-green-400 mr-1.5" />
            <span className="text-[11px] text-[#8A8F98]">lumeonapp.com</span>
          </div>
        </div>
      </div>
      <video src={src} autoPlay loop muted playsInline className="w-full h-auto block" />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  MID CTA                                                             */
/* ------------------------------------------------------------------ */
function MidCta({ text = "Começar agora", sub }: { text?: string; sub?: string }) {
  return (
    <div className="py-10 px-6">
      <div className="max-w-xl mx-auto text-center">
        <a
          href="/cadastro"
          className={cn(
            "inline-flex items-center justify-center font-semibold rounded-xl transition-all duration-200",
            "focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500",
            "active:scale-[0.98]",
            "bg-primary-600 text-white hover:bg-primary-700 shadow-lg shadow-primary-500/25",
            "px-8 py-4 text-lg"
          )}
        >
          {text}
          <ChevronRight size={20} className="ml-2" />
        </a>
        {sub && <p className="mt-3 text-sm text-[#8A8F98]">{sub}</p>}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  LU DEMO — TYPES & INITIAL STATE                                    */
/* ------------------------------------------------------------------ */
type DemoHabit = { id: number; name: string; emoji: string; done: boolean; streak: number; isNew?: boolean };
type DemoEvent  = { id: number; title: string; date: string; time: string; color: string; isNew?: boolean };
type DemoTask   = { id: number; title: string; priority: "high" | "medium" | "low"; done: boolean; isNew?: boolean };
type DemoTx     = { id: number; desc: string; amount: number; category: string; date: string; isNew?: boolean };
type DemoMeal   = { id: number; name: string; items: string; calories: number; protein: number; carbs: number; fat: number; time: string; isNew?: boolean };
type DemoAction = Record<string, unknown> & { type: string };
type LuDemoPhase = "idle" | "listening" | "heard" | "recording" | "processing" | "speaking" | "error" | "error-sr";

const DEMO_INIT_HABITS: DemoHabit[] = [
  { id: 1, name: "Exercício físico", emoji: "💪", done: true,  streak: 15 },
  { id: 2, name: "Vitamina D",       emoji: "☀️", done: true,  streak: 8  },
  { id: 3, name: "Leitura",          emoji: "📚", done: false, streak: 5  },
  { id: 4, name: "Beber água",       emoji: "💧", done: false, streak: 23 },
];
const DEMO_INIT_EVENTS: DemoEvent[] = [
  { id: 1, title: "Reunião de equipe", date: "Hoje",   time: "14:00", color: "blue"   },
  { id: 2, title: "Academia",          date: "Hoje",   time: "18:30", color: "red"    },
  { id: 3, title: "Dentista",          date: "Amanhã", time: "10:00", color: "green"  },
  { id: 4, title: "Treino CrossFit",   date: "Amanhã", time: "07:00", color: "orange" },
];
const DEMO_INIT_TASKS: DemoTask[] = [
  { id: 1, title: "Enviar relatório para o cliente", priority: "high",   done: false },
  { id: 2, title: "Revisar contrato",                priority: "high",   done: false },
  { id: 3, title: "Responder e-mails",               priority: "medium", done: false },
  { id: 4, title: "Fazer compras",                   priority: "low",    done: true  },
];
const DEMO_INIT_TXS: DemoTx[] = [
  { id: 1, desc: "Almoço",          amount: -45.90, category: "Alimentação", date: "Hoje"  },
  { id: 2, desc: "Uber",            amount: -28.50, category: "Transporte",  date: "Hoje"  },
  { id: 3, desc: "Academia",        amount: -89.90, category: "Saúde",       date: "Ontem" },
  { id: 4, desc: "Salário parcial", amount: 2500,   category: "Salário",     date: "Ontem" },
];
const DEMO_INIT_MEALS: DemoMeal[] = [
  { id: 1, name: "Café da manhã", items: "Iogurte + banana + aveia",           calories: 420, protein: 18, carbs: 68, fat: 8,  time: "07:30" },
  { id: 2, name: "Almoço",        items: "Frango grelhado + arroz + brócolis", calories: 650, protein: 52, carbs: 65, fat: 14, time: "12:30" },
];

const DEMO_EVENT_COLORS: Record<string, string> = {
  blue: "bg-blue-500", red: "bg-red-500", green: "bg-green-500",
  orange: "bg-orange-500", purple: "bg-purple-500", pink: "bg-pink-500",
};
const DEMO_PRIORITY: Record<string, { label: string; color: string; bg: string }> = {
  high:   { label: "Alta",  color: "text-red-400",    bg: "bg-red-500/10 border-red-500/20"    },
  medium: { label: "Média", color: "text-yellow-400", bg: "bg-yellow-500/10 border-yellow-500/20" },
  low:    { label: "Baixa", color: "text-green-400",  bg: "bg-green-500/10 border-green-500/20"   },
};
const DEMO_MODULES = [
  { id: "habitos",  label: "Hábitos",  icon: Target,      color: "text-primary-400",
    examples: ["Lu, cria hábito de meditação", "Lu, marca a leitura como feita", "Quantos hábitos fiz hoje?"] },
  { id: "agenda",   label: "Agenda",   icon: Calendar,    color: "text-purple-400",
    examples: ["Lu, cria reunião amanhã às 15h", "O que tenho hoje?", "Lu, cria evento Dentista sexta às 9h"] },
  { id: "tarefas",  label: "Tarefas",  icon: CheckSquare, color: "text-blue-400",
    examples: ["Lu, cria tarefa urgente: entregar proposta", "Lu, conclui o relatório", "Quais são as prioridades?"] },
  { id: "financas", label: "Finanças", icon: DollarSign,  color: "text-green-400",
    examples: ["Lu, gastei R$45 no almoço", "Quanto gastei esse mês?", "Lu, recebi R$500 de freelance"] },
  { id: "refeicoes",label: "Refeições",icon: Utensils,    color: "text-orange-400",
    examples: ["Lu, comi frango com arroz no almoço", "Quantas calorias já consumi?", "Lu, registra lanche: maçã e amendoim"] },
];

// ─── Wake word + audio capture helpers (mirror de use-wake-word + voice-fab) ──

const DEMO_WAKE = new Set(["lu", "luh", "loo", "luu", "lou", "lo", "lua"]);

function demoNorm(t: string) {
  return t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9\s]/g, "").replace(/\s+/g, " ").trim();
}

function demoExtractWake(transcript: string): { matched: boolean; cmd: string } {
  const words = demoNorm(transcript).split(" ");
  let wi = -1;
  if (DEMO_WAKE.has(words[0])) wi = 0;
  else if (words.length >= 2 && DEMO_WAKE.has(words[1]) && words[0].length <= 3) wi = 1;
  else if (words.length >= 3 && DEMO_WAKE.has(words[2]) && words[0].length <= 3 && words[1].length <= 3) wi = 2;
  if (wi === -1) return { matched: false, cmd: "" };
  const cmd = transcript.trim().split(/\s+/).slice(wi + 1).join(" ").trim();
  return { matched: true, cmd };
}

// MediaRecorder + SpeechRecognition VAD — mesma lógica do voice-fab
function demoListenForSpeech(onResult: (b: Blob) => void, onEmpty: () => void): () => void {
  let done = false;
  let hardTo: ReturnType<typeof setTimeout> | null = null;
  let silTo: ReturnType<typeof setTimeout> | null = null;
  let mr: MediaRecorder | null = null;
  const chunks: Blob[] = [];
  let hasVoice = false;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let recog: any = null;

  const finish = async (withAudio: boolean) => {
    if (done) return; done = true;
    if (hardTo) clearTimeout(hardTo);
    if (silTo) clearTimeout(silTo);
    try { recog?.abort(); } catch {}
    if (!withAudio || !chunks.length) { try { mr?.stop(); } catch {}; onEmpty(); return; }
    try { mr?.stop(); } catch {}
    await new Promise(r => setTimeout(r, 100));
    const blob = new Blob(chunks, { type: chunks[0]?.type ?? "audio/webm" });
    if (blob.size < 1000) { onEmpty(); return; }
    onResult(blob);
  };
  const resetSil = () => {
    if (silTo) clearTimeout(silTo);
    silTo = setTimeout(() => { if (!done && hasVoice) finish(true); }, 3000);
  };

  navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
  }).then(stream => {
    if (done) { stream.getTracks().forEach(t => t.stop()); return; }
    const mime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
      ? "audio/webm;codecs=opus"
      : MediaRecorder.isTypeSupported("audio/mp4")
      ? "audio/mp4"
      : "";
    mr = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
    mr.ondataavailable = e => { if (e.data.size > 0) chunks.push(e.data); };
    mr.onstop = () => stream.getTracks().forEach(t => t.stop());
    mr.start(250);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const SRC = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SRC) {
      recog = new SRC();
      recog.continuous = true; recog.interimResults = true; recog.lang = "pt-BR";
      recog.onresult = () => {
        hasVoice = true; resetSil();
        if (hardTo) clearTimeout(hardTo);
        hardTo = setTimeout(() => finish(hasVoice), 12000);
      };
      recog.onerror = () => {};
      recog.onend = () => { if (!done) finish(hasVoice); };
      try { recog.start(); } catch {}
    }
  }).catch(() => onEmpty());

  hardTo = setTimeout(() => finish(hasVoice), 12000);
  return () => {
    if (done) return; done = true;
    if (hardTo) clearTimeout(hardTo);
    if (silTo) clearTimeout(silTo);
    try { recog?.abort(); } catch {}
    try { mr?.stop(); } catch {}
  };
}

// ─────────────────────────────────────────────────────────────────────────────

function LuDemo() {
  const [module,  setModule]  = useState("habitos");
  const [habits,  setHabits]  = useState<DemoHabit[]>(DEMO_INIT_HABITS);
  const [events,  setEvents]  = useState<DemoEvent[]>(DEMO_INIT_EVENTS);
  const [tasks,   setTasks]   = useState<DemoTask[]>(DEMO_INIT_TASKS);
  const [txs,     setTxs]     = useState<DemoTx[]>(DEMO_INIT_TXS);
  const [meals,   setMeals]   = useState<DemoMeal[]>(DEMO_INIT_MEALS);
  const [phase,          setPhase]          = useState<LuDemoPhase>("idle");
  const [lastTranscript, setLastTranscript] = useState("");
  const [lastResponse,   setLastResponse]   = useState("");
  const nextId          = useRef(100);
  const audioRef        = useRef<HTMLAudioElement | null>(null);
  const audioCtxRef     = useRef<AudioContext | null>(null);
  const audioSrcRef     = useRef<AudioBufferSourceNode | null>(null);
  const recognitionRef  = useRef<SpeechRecognition | null>(null);
  const cancelRef       = useRef<(() => void) | null>(null);
  const phaseRef        = useRef<LuDemoPhase>("idle");
  phaseRef.current      = phase;
  const moduleRef       = useRef(module);
  moduleRef.current     = module;
  // iOS Safari: SpeechRecognition é instável — detecta uma vez no mount
  const isIOSRef        = useRef(false);
  useEffect(() => {
    isIOSRef.current = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  }, []);

  const getState = useCallback(() => {
    const mod = moduleRef.current;
    if (mod === "habitos")   return habits.map(h => ({ name: h.name, done: h.done }));
    if (mod === "agenda")    return events.map(e => ({ title: e.title, date: e.date, time: e.time }));
    if (mod === "tarefas")   return tasks.map(t => ({ title: t.title, priority: t.priority, done: t.done }));
    if (mod === "financas") {
      const spent   = Math.round(txs.filter(t => t.amount < 0).reduce((s, t) => s + Math.abs(t.amount), 0) * 100) / 100;
      const income  = Math.round(txs.filter(t => t.amount > 0).reduce((s, t) => s + t.amount, 0) * 100) / 100;
      return { transactions: txs.slice(0, 4).map(t => ({ desc: t.desc, amount: t.amount, category: t.category, date: t.date })), spent, income, balance: Math.round((income - spent) * 100) / 100, budget: 1000 };
    }
    if (mod === "refeicoes") return { meals: meals.map(m => ({ name: m.name, calories: m.calories })), totalKcal: meals.reduce((s, m) => s + m.calories, 0), goal: 2200 };
    return {};
  }, [habits, events, tasks, txs, meals]);

  const applyAction = useCallback((action: DemoAction) => {
    const id = nextId.current++;
    const clearNewHabits = () => setTimeout(() => setHabits(p => p.map(x => ({ ...x, isNew: false }))), 2500);
    const clearNewEvents = () => setTimeout(() => setEvents(p => p.map(x => ({ ...x, isNew: false }))), 2500);
    const clearNewTasks  = () => setTimeout(() => setTasks(p => p.map(x => ({ ...x, isNew: false }))), 2500);
    const clearNewTxs    = () => setTimeout(() => setTxs(p => p.map(x => ({ ...x, isNew: false }))), 2500);
    const clearNewMeals  = () => setTimeout(() => setMeals(p => p.map(x => ({ ...x, isNew: false }))), 2500);
    const t = action.type;

    // Hábitos
    if (t === "habit" || t === "create_habit") {
      const name  = String(action.name  ?? "Novo hábito");
      const emoji = String(action.icon  ?? action.emoji ?? "✨");
      setHabits(prev => [...prev, { id, name, emoji, done: false, streak: 0, isNew: true }]);
      clearNewHabits();
    } else if (t === "toggle_habit" || t === "mark_habit") {
      const n = String(action.habitName ?? "").toLowerCase();
      setHabits(prev => prev.map(h => h.name.toLowerCase().includes(n) ? { ...h, done: true } : h));
    } else if (t === "undo_habit" || t === "unmark_habit") {
      const n = String(action.habitName ?? "").toLowerCase();
      setHabits(prev => prev.map(h => h.name.toLowerCase().includes(n) ? { ...h, done: false } : h));

    // Agenda
    } else if (t === "event" || t === "create_event") {
      const title = String(action.title ?? "Novo evento");
      const date  = String(action.date ?? "Hoje");
      const time  = action.startTime ?? action.time;
      const timeStr = time ? String(time) : "";
      const color = String(action.color ?? "blue");
      setEvents(prev => [...prev, { id, title, date, time: timeStr, color, isNew: true }]);
      clearNewEvents();

    // Tarefas
    } else if (t === "task" || t === "create_task") {
      const title    = String(action.title ?? "Nova tarefa");
      const priRaw   = String(action.priority ?? "medium");
      const priority = (["high","medium","low"].includes(priRaw) ? priRaw : "medium") as "high"|"medium"|"low";
      setTasks(prev => [...prev, { id, title, priority, done: false, isNew: true }]);
      clearNewTasks();
    } else if (t === "complete_task") {
      const n = String(action.taskTitle ?? "").toLowerCase();
      setTasks(prev => prev.map(tk => tk.title.toLowerCase().includes(n) ? { ...tk, done: true } : tk));

    // Finanças
    } else if (t === "expense" || t === "add_expense") {
      const amt  = -Math.abs(Number(action.amount) || 0);
      const desc = String(action.note ?? action.description ?? "Gasto");
      const cat  = String(action.categoryHint ?? action.category ?? "Outros");
      setTxs(prev => [{ id, desc, amount: amt, category: cat, date: "Agora", isNew: true }, ...prev]);
      clearNewTxs();
    } else if (t === "income" || t === "add_income") {
      const amt  = Math.abs(Number(action.amount) || 0);
      const desc = String(action.note ?? action.description ?? "Receita");
      const cat  = String(action.categoryHint ?? action.category ?? "Outros");
      setTxs(prev => [{ id, desc, amount: amt, category: cat, date: "Agora", isNew: true }, ...prev]);
      clearNewTxs();

    // Refeições
    } else if (t === "meal" || t === "add_meal") {
      const mealMap: Record<string, string> = { breakfast: "Café da manhã", lunch: "Almoço", dinner: "Jantar", snack: "Lanche" };
      const mealKey = String(action.mealType ?? "snack");
      const name    = mealMap[mealKey] ?? mealKey;
      const items   = String(action.description ?? action.items ?? "");
      setMeals(prev => [...prev, {
        id, name, items,
        calories: Number(action.calories) || 0,
        protein:  Number(action.protein)  || 0,
        carbs:    Number(action.carbs)    || 0,
        fat:      Number(action.fat)      || 0,
        time: new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }),
        isNew: true,
      }]);
      clearNewMeals();
    }
  }, []);

  // ── refs para dependências circulares ──
  const startWakeRef = useRef<() => void>(() => {});
  const processRef   = useRef<(blob: Blob | null, text?: string) => Promise<void>>(async () => {});

  const resume = useCallback(() => {
    setPhase("listening");
    startWakeRef.current();
  }, []);
  const resumeRef = useRef(resume);
  resumeRef.current = resume;

  // ── processApi: envia áudio ou texto para /api/voice/demo ──
  const processApi = useCallback(async (blob: Blob | null, textCmd?: string) => {
    setPhase("processing");
    if (audioRef.current) { audioRef.current.pause(); audioRef.current = null; }
    try {
      let res: Response;
      if (blob) {
        const fd = new FormData();
        fd.append("audio", blob, `audio.${blob.type.includes("mp4") ? "mp4" : "webm"}`);
        fd.append("state", JSON.stringify(getState()));
        fd.append("module", moduleRef.current);
        res = await fetch("/api/voice/demo", { method: "POST", body: fd });
      } else {
        res = await fetch("/api/voice/demo", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ command: textCmd, module: moduleRef.current, state: getState() }),
        });
      }
      const data = await res.json();
      if (data.transcription) setLastTranscript(data.transcription);
      else if (textCmd)       setLastTranscript(textCmd);
      if (data.error) { setLastResponse(data.error); resumeRef.current(); return; }
      setLastResponse(data.text ?? "");
      if (Array.isArray(data.actions)) data.actions.forEach((a: DemoAction) => applyAction(a));
      if (data.audioBase64) {
        setPhase("speaking");
        const ctx = audioCtxRef.current;
        if (ctx && ctx.state !== "closed") {
          // iOS: usa Web Audio API (AudioContext já desbloqueado no tap)
          try {
            if (ctx.state === "suspended") await ctx.resume();
            const bytes = atob(data.audioBase64);
            const arr = new Uint8Array(bytes.length);
            for (let i = 0; i < bytes.length; i++) arr[i] = bytes.charCodeAt(i);
            ctx.decodeAudioData(arr.buffer, (decoded) => {
              if (audioSrcRef.current) { try { audioSrcRef.current.stop(); } catch {} }
              const src = ctx.createBufferSource();
              src.buffer = decoded;
              src.connect(ctx.destination);
              src.onended = () => resumeRef.current();
              audioSrcRef.current = src;
              src.start(0);
            }, () => resumeRef.current());
          } catch { resumeRef.current(); }
        } else {
          // Outros browsers: HTMLAudioElement
          const audio = new Audio(`data:audio/mp3;base64,${data.audioBase64}`);
          audioRef.current = audio;
          audio.onended = () => resumeRef.current();
          audio.onerror = () => resumeRef.current();
          audio.play().catch(() => resumeRef.current());
        }
      } else {
        resumeRef.current();
      }
    } catch {
      setLastResponse("Ops, erro ao processar. Tente novamente!");
      resumeRef.current();
    }
  }, [getState, applyAction]);
  processRef.current = processApi;

  // ── startWakeWord: SpeechRecognition escutando "Lu" continuamente ──
  const startWakeWord = useCallback(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const SRC = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SRC) { setPhase("error"); return; }
    if (recognitionRef.current) {
      try { recognitionRef.current.onend = null; recognitionRef.current.abort(); } catch {}
    }
    const ios = isIOSRef.current;
    const r: SpeechRecognition = new SRC();
    // iOS: continuous=false + interimResults=false é mais estável no WebKit
    r.continuous      = !ios;
    r.interimResults  = !ios; // no iOS só resultado final — evita bugs do WebKit
    r.lang            = "pt-BR";
    r.maxAlternatives = ios ? 1 : 3;
    let cooldown = false;
    let lastInterimMatch = { matched: false, cmd: "" };
    let serviceErrCount = 0;

    r.onstart = () => {};

    const fireWake = (cmd: string) => {
      cooldown = true;
      setPhase("heard");
      try { r.onend = null; r.abort(); } catch {}
      recognitionRef.current = null;
      if (cmd.length >= 3) {
        setTimeout(() => processRef.current(null, cmd), 150);
      } else {
        setTimeout(() => {
          setPhase("recording");
          const cancel = demoListenForSpeech(
            blob => processRef.current(blob),
            ()   => { setPhase("listening"); startWakeRef.current(); },
          );
          cancelRef.current = cancel;
        }, 300);
      }
    };

    r.onresult = (event: SpeechRecognitionEvent) => {
      if (cooldown) return;
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        let best = { matched: false, cmd: "" };
        for (let j = 0; j < result.length; j++) {
          const ex = demoExtractWake(result[j].transcript);
          if (ex.matched && ex.cmd.length > best.cmd.length) best = ex;
        }
        if (best.matched && result.isFinal) {
          fireWake(best.cmd);
          return;
        }
        if (best.matched) {
          // Interim match — feedback visual + salva para fallback no onend
          // NÃO dispara aqui: o transcript ainda pode estar incompleto
          // ("você" antes de "você está me ouvindo"). Aguarda isFinal.
          setPhase("heard");
          if (best.cmd.length >= lastInterimMatch.cmd.length) lastInterimMatch = best;
          return;
        }
        // resultado final sem match — limpa interim
        if (result.isFinal) {
          lastInterimMatch = { matched: false, cmd: "" };
          if (phaseRef.current === "heard") setPhase("listening");
        }
      }
    };

    r.onerror = (ev: SpeechRecognitionErrorEvent) => {
      if (ev.error === "not-allowed") {
        setPhase("error");
      } else if (ev.error === "service-not-allowed") {
        serviceErrCount++;
        if (serviceErrCount >= 1) setPhase("error-sr");
      }
      // no-speech / aborted / network / audio-capture — onend reinicia
    };

    r.onend = () => {
      if (cooldown) return;
      // SR encerrou antes do isFinal mas tínhamos um match interim — dispara agora
      if (lastInterimMatch.matched) {
        fireWake(lastInterimMatch.cmd);
        return;
      }
      if (phaseRef.current === "listening" || phaseRef.current === "heard") {
        setPhase("listening");
        setTimeout(() => startWakeRef.current(), 300);
      }
    };

    // Feedback imediato — não espera onstart (iOS Safari não dispara de forma confiável)
    setPhase("listening");
    try { r.start(); recognitionRef.current = r; }
    catch { setPhase("error"); }
  }, []);
  startWakeRef.current = startWakeWord;

  // ── unlockAudio: cria AudioContext durante o tap e mantém vivo para TTS ──
  const unlockAudio = useCallback(() => {
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const AC = window.AudioContext || (window as any).webkitAudioContext;
      if (!AC) return;
      // Reutiliza ctx existente ou cria novo
      if (!audioCtxRef.current || audioCtxRef.current.state === "closed") {
        audioCtxRef.current = new AC() as AudioContext;
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === "suspended") ctx.resume();
      // Toca buffer silencioso para desbloquear
      const buf = ctx.createBuffer(1, 1, 22050);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(ctx.destination);
      src.start(0);
      // NÃO fecha o ctx — será reutilizado pelo TTS
    } catch {}
  }, []);

  // ── activate / deactivate ──
  const activate = useCallback(() => {
    unlockAudio(); // desbloqueia AudioContext enquanto ainda estamos no contexto do tap
    if (!navigator.mediaDevices?.getUserMedia) {
      startWakeWord();
      return;
    }
    navigator.mediaDevices.getUserMedia({ audio: true })
      .then((stream) => {
        stream.getTracks().forEach(t => t.stop());
        startWakeWord();
      })
      .catch((err: unknown) => {
        const name = err instanceof Error ? err.name : "";
        if (name === "NotSupportedError") {
          startWakeWord();
        } else {
          setPhase("error");
        }
      });
  }, [startWakeWord, unlockAudio]);
  const deactivate = useCallback(() => {
    if (recognitionRef.current) { try { recognitionRef.current.onend = null; recognitionRef.current.abort(); } catch {} recognitionRef.current = null; }
    cancelRef.current?.(); cancelRef.current = null;
    if (audioSrcRef.current) { try { audioSrcRef.current.stop(); } catch {} audioSrcRef.current = null; }
    if (audioRef.current) { audioRef.current.pause(); audioRef.current = null; }
    setPhase("idle");
  }, []);

  // ── cleanup no unmount ──
  useEffect(() => {
    return () => {
      if (recognitionRef.current) { try { recognitionRef.current.onend = null; recognitionRef.current.abort(); } catch {} }
      cancelRef.current?.();
      if (audioRef.current) audioRef.current.pause();
    };
  }, []);

  const currentMod = DEMO_MODULES.find(m => m.id === module)!;
  const totalKcal   = meals.reduce((s, m) => s + m.calories, 0);

  return (
    <div className="max-w-5xl mx-auto">
      {/* Module tabs */}
      <p className="text-center text-sm text-[#8A8F98] mb-3">Explore cada categoria — Lu cuida de tudo no Lumeon:</p>
      <div className="flex flex-wrap gap-2 justify-center mb-5">
        {DEMO_MODULES.map(m => {
          const Icon = m.icon;
          return (
            <button key={m.id} onClick={() => setModule(m.id)}
              className={cn(
                "flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium border transition-all duration-200",
                module === m.id
                  ? "bg-primary-600 text-white border-transparent shadow-lg shadow-primary-500/25"
                  : "bg-surface-card text-[#8A8F98] border-slate-700/60 hover:border-primary-500/40 hover:text-white"
              )}>
              <Icon size={14} className={module === m.id ? "text-white" : m.color} />
              {m.label}
            </button>
          );
        })}
      </div>

      <div className="grid lg:grid-cols-2 gap-4">
        {/* ---- Left: Mini App UI ---- */}
        <div className="rounded-2xl border border-slate-700/60 bg-surface-card overflow-hidden flex flex-col">
          {/* Browser chrome */}
          <div className="flex items-center gap-2 px-3 py-2 bg-surface-elevated border-b border-slate-700/40 shrink-0">
            <div className="flex gap-1.5">
              <div className="w-2.5 h-2.5 rounded-full bg-red-500/60" />
              <div className="w-2.5 h-2.5 rounded-full bg-yellow-500/60" />
              <div className="w-2.5 h-2.5 rounded-full bg-green-500/60" />
            </div>
            <div className="flex-1 flex justify-center">
              <span className="text-[11px] text-[#8A8F98]">lumeonapp.com — {currentMod.label}</span>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto min-h-[300px] max-h-[420px]">

            {/* ── HÁBITOS ── */}
            {module === "habitos" && (() => {
              const done = habits.filter(h => h.done).length;
              return (
                <div className="p-4">
                  <div className="flex items-center justify-between mb-3">
                    <div>
                      <p className="text-sm font-semibold">Hoje</p>
                      <p className="text-xs text-[#8A8F98]">{done}/{habits.length} hábitos · 🔥 23 dias</p>
                    </div>
                    <span className="text-xs font-medium text-primary-400 bg-primary-500/10 px-2 py-0.5 rounded-full">Nível 8</span>
                  </div>
                  <div className="h-1.5 bg-slate-700 rounded-full mb-4 overflow-hidden">
                    <div className="h-full bg-gradient-to-r from-primary-500 to-cyan-400 rounded-full transition-all duration-700"
                      style={{ width: `${(done / habits.length) * 100}%` }} />
                  </div>
                  <div className="space-y-2">
                    {habits.map(h => (
                      <div key={h.id} className={cn(
                        "flex items-center gap-3 p-3 rounded-xl border transition-all duration-500",
                        h.done ? "bg-primary-500/10 border-primary-500/20" : "bg-surface-elevated/50 border-slate-700/40",
                        h.isNew && "ring-2 ring-cyan-400/50 scale-[1.02]"
                      )}>
                        <div className={cn("w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0",
                          h.done ? "bg-primary-500 border-primary-500" : "border-slate-500")}>
                          {h.done && <Check size={10} className="text-white" />}
                        </div>
                        <span className="text-sm">{h.emoji}</span>
                        <span className={cn("text-sm flex-1 min-w-0 truncate", h.done && "line-through text-white/40")}>{h.name}</span>
                        {h.isNew && <span className="text-[10px] bg-cyan-400/20 text-cyan-400 px-2 py-0.5 rounded-full font-semibold shrink-0">+Novo!</span>}
                        {h.done && !h.isNew && <span className="text-[10px] text-primary-400 font-medium shrink-0">+5 XP</span>}
                        {!h.done && !h.isNew && <span className="text-[10px] text-[#8A8F98] shrink-0">🔥{h.streak}</span>}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}

            {/* ── AGENDA ── */}
            {module === "agenda" && (() => {
              const grouped: Record<string, DemoEvent[]> = {};
              events.forEach(e => { (grouped[e.date] = grouped[e.date] || []).push(e); });
              return (
                <div className="p-4 space-y-4">
                  {Object.entries(grouped).map(([date, evs]) => (
                    <div key={date}>
                      <p className="text-xs font-semibold text-[#8A8F98] uppercase tracking-wider mb-2">{date}</p>
                      <div className="space-y-2">
                        {evs.map(e => (
                          <div key={e.id} className={cn(
                            "flex items-center gap-3 p-3 rounded-xl border bg-surface-elevated/50 border-slate-700/40 transition-all duration-500",
                            e.isNew && "ring-2 ring-cyan-400/50 scale-[1.02]"
                          )}>
                            <div className={cn("w-2 h-8 rounded-full shrink-0", DEMO_EVENT_COLORS[e.color] ?? "bg-primary-500")} />
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium truncate">{e.title}</p>
                              <p className="text-xs text-[#8A8F98]">{e.time}</p>
                            </div>
                            {e.isNew && <span className="text-[10px] bg-cyan-400/20 text-cyan-400 px-2 py-0.5 rounded-full font-semibold shrink-0">+Novo!</span>}
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              );
            })()}

            {/* ── TAREFAS ── */}
            {module === "tarefas" && (() => {
              const pending = tasks.filter(t => !t.done);
              const done    = tasks.filter(t => t.done);
              return (
                <div className="p-4">
                  <p className="text-xs text-[#8A8F98] mb-3">{pending.length} pendentes · {done.length} concluídas</p>
                  <div className="space-y-2">
                    {[...pending, ...done].map(t => {
                      const p = DEMO_PRIORITY[t.priority];
                      return (
                        <div key={t.id} className={cn(
                          "flex items-center gap-3 p-3 rounded-xl border transition-all duration-500",
                          t.done ? "opacity-40 border-slate-700/20 bg-surface-elevated/20" : "bg-surface-elevated/50 border-slate-700/40",
                          t.isNew && "ring-2 ring-cyan-400/50 scale-[1.02]"
                        )}>
                          <div className={cn("w-5 h-5 rounded border-2 flex items-center justify-center shrink-0",
                            t.done ? "bg-primary-500 border-primary-500" : "border-slate-500")}>
                            {t.done && <Check size={10} className="text-white" />}
                          </div>
                          <span className={cn("text-sm flex-1 min-w-0 truncate", t.done && "line-through")}>{t.title}</span>
                          {t.isNew && <span className="text-[10px] bg-cyan-400/20 text-cyan-400 px-2 py-0.5 rounded-full font-semibold shrink-0">+Novo!</span>}
                          {!t.done && <span className={cn("text-[10px] font-medium px-2 py-0.5 rounded-full border shrink-0", p.bg, p.color)}>{p.label}</span>}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })()}

            {/* ── FINANÇAS ── */}
            {module === "financas" && (() => {
              const spent = Math.abs(txs.filter(t => t.amount < 0).reduce((s, t) => s + t.amount, 0));
              return (
                <div className="p-4">
                  <div className="mb-4 p-3 rounded-xl bg-green-500/5 border border-green-500/20">
                    <p className="text-xs text-[#8A8F98] mb-0.5">Saldo disponível</p>
                    <p className="text-xl font-bold">R$ 4.200,00</p>
                    <div className="mt-2">
                      <div className="flex justify-between text-[10px] text-[#8A8F98] mb-1">
                        <span>Gasto: R${spent.toFixed(2).replace(".",",")}</span>
                        <span>Meta: R$3.000,00</span>
                      </div>
                      <div className="h-1.5 bg-slate-700 rounded-full overflow-hidden">
                        <div className="h-full bg-gradient-to-r from-green-500 to-emerald-400 rounded-full transition-all duration-700"
                          style={{ width: `${Math.min((spent/3000)*100,100)}%` }} />
                      </div>
                    </div>
                  </div>
                  <p className="text-xs text-[#8A8F98] font-medium mb-2">Transações recentes</p>
                  <div className="space-y-2">
                    {txs.slice(0,5).map(t => (
                      <div key={t.id} className={cn(
                        "flex items-center gap-3 p-2.5 rounded-xl border border-slate-700/40 bg-surface-elevated/50 transition-all duration-500",
                        t.isNew && "ring-2 ring-cyan-400/50 scale-[1.02]"
                      )}>
                        <div className={cn("w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0",
                          t.amount < 0 ? "bg-red-500/20 text-red-400" : "bg-green-500/20 text-green-400")}>
                          {t.amount < 0 ? "−" : "+"}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium truncate">{t.desc}</p>
                          <p className="text-[10px] text-[#8A8F98]">{t.category} · {t.date}</p>
                        </div>
                        <span className={cn("text-sm font-semibold shrink-0", t.amount < 0 ? "text-red-400" : "text-green-400")}>
                          {t.amount < 0 ? "-" : "+"}R${Math.abs(t.amount).toFixed(2).replace(".",",")}
                        </span>
                        {t.isNew && <span className="text-[10px] bg-cyan-400/20 text-cyan-400 px-1.5 py-0.5 rounded-full font-semibold shrink-0">Novo!</span>}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}

            {/* ── REFEIÇÕES ── */}
            {module === "refeicoes" && (
              <div className="p-4">
                <div className="mb-4">
                  <div className="flex justify-between mb-1">
                    <span className="text-sm font-medium">Calorias hoje</span>
                    <span className="text-sm text-orange-400 font-medium">{totalKcal} / 2.200 kcal</span>
                  </div>
                  <div className="h-2 bg-slate-700 rounded-full overflow-hidden mb-3">
                    <div className="h-full bg-gradient-to-r from-orange-500 to-orange-400 rounded-full transition-all duration-700"
                      style={{ width: `${Math.min((totalKcal/2200)*100,100)}%` }} />
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center">
                    {[
                      { label: "Proteína", val: meals.reduce((s,m)=>s+m.protein,0), goal: 150, color: "text-blue-400" },
                      { label: "Carbs",    val: meals.reduce((s,m)=>s+m.carbs,0),   goal: 220, color: "text-yellow-400" },
                      { label: "Gordura",  val: meals.reduce((s,m)=>s+m.fat,0),     goal: 65,  color: "text-orange-400" },
                    ].map(({ label, val, goal, color }) => (
                      <div key={label} className="p-2 rounded-lg bg-surface-elevated/50">
                        <p className={cn("text-sm font-bold", color)}>{val}g</p>
                        <p className="text-[10px] text-[#8A8F98]">{label}/{goal}g</p>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="space-y-2">
                  {meals.map(m => (
                    <div key={m.id} className={cn(
                      "p-3 rounded-xl border border-slate-700/40 bg-surface-elevated/50 transition-all duration-500",
                      m.isNew && "ring-2 ring-cyan-400/50 scale-[1.02]"
                    )}>
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-sm font-medium">{m.name}</span>
                        <div className="flex items-center gap-1.5">
                          {m.isNew && <span className="text-[10px] bg-cyan-400/20 text-cyan-400 px-1.5 py-0.5 rounded-full font-semibold">Novo!</span>}
                          <span className="text-xs text-orange-400 font-medium">{m.calories} kcal</span>
                        </div>
                      </div>
                      <p className="text-xs text-[#8A8F98]">{m.items}</p>
                      <p className="text-[10px] text-[#8A8F98] mt-1">{m.time} · P:{m.protein}g C:{m.carbs}g G:{m.fat}g</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* ---- Right: Lu VoiceFab-style ---- */}
        <div className="rounded-2xl border border-[#FF2E9F]/30 bg-surface-card overflow-hidden flex flex-col">
          {/* Header */}
          <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-700/40 bg-[#FF2E9F]/5 shrink-0">
            <div className="relative w-9 h-9 shrink-0">
              {(phase === "recording" || phase === "speaking") && (
                <div className="absolute inset-0 rounded-full bg-[#FF2E9F]/30 animate-ping" />
              )}
              <div className="relative w-9 h-9 rounded-full bg-[#FF2E9F]/20 border border-[#FF2E9F]/40 flex items-center justify-center">
                <Mic size={16} className="text-[#FF2E9F]" />
              </div>
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-white">Lu</p>
              <p className="text-[10px] text-[#8A8F98]">
                {phase === "idle" && "Assistente de voz com IA · toque para ativar"}
                {phase === "listening" && "Aguardando wake word..."}
                {phase === "heard" && "Wake word detectada!"}
                {phase === "recording" && "🔴 Ouvindo você..."}
                {phase === "processing" && "Processando..."}
                {phase === "speaking" && "Respondendo em voz..."}
                {phase === "error"    && "Microfone bloqueado"}
                {phase === "error-sr" && "Reconhecimento de voz bloqueado"}
              </p>
            </div>
            {phase === "speaking" && <Volume2 size={14} className="text-[#FF2E9F] shrink-0 animate-pulse" />}
          </div>

          {/* Orb + conteúdo */}
          <div className="flex-1 flex flex-col items-center justify-between p-5 gap-4">

            {/* Orb central */}
            <div className="flex flex-col items-center gap-3 flex-1 justify-center">
              {phase === "idle" && (
                <div className="flex items-center gap-1.5 bg-primary-500/10 border border-primary-500/30 rounded-full px-3 py-1 animate-[pulse_2.5s_ease-in-out_infinite]">
                  <span className="w-1.5 h-1.5 rounded-full bg-primary-400 animate-[ping_1.5s_ease-out_infinite]" />
                  <span className="text-[11px] font-semibold text-primary-300 tracking-wide">Teste aqui!</span>
                </div>
              )}
              <button
                onClick={phase === "idle" || phase === "error" || phase === "error-sr" ? activate : deactivate}
                className={cn(
                  "relative w-28 h-28 rounded-full flex items-center justify-center transition-all duration-[400ms] ease-out overflow-hidden",
                  phase === "idle"                            && "border-2 border-slate-600/60 bg-surface-elevated cursor-pointer hover:scale-105 active:scale-95",
                  phase === "listening"                       && "voice-orb-listening cursor-pointer",
                  phase === "heard"                           && "voice-orb-recording cursor-pointer",
                  phase === "recording"                       && "voice-orb-recording cursor-pointer",
                  phase === "processing"                      && "voice-orb-processing",
                  phase === "speaking"                        && "voice-orb-speaking cursor-pointer",
                  (phase === "error" || phase === "error-sr") && "border-2 border-red-500/60 bg-red-500/5 cursor-pointer hover:scale-105",
                )}
              >
                {/* Outer glow ring */}
                <div className={cn(
                  "absolute inset-0 rounded-full transition-all duration-500",
                  phase === "listening"  && "voice-ring-listening",
                  phase === "heard"      && "voice-ring-recording",
                  phase === "recording"  && "voice-ring-recording",
                  phase === "processing" && "voice-ring-processing",
                  phase === "speaking"   && "voice-ring-speaking",
                )} />

                {/* Inner content — escalado 2.3× para caber no w-28 */}
                <div className="relative flex items-center justify-center" style={{ transform: "scale(2.3)" }}>
                  {/* Idle: texto dentro do orb */}
                  {phase === "idle" && (
                    <span className="text-[4.5px] text-[#8A8F98] font-medium text-center leading-tight px-1">Clique aqui para<br />ativar a Lu</span>
                  )}
                  {/* Error: ícone de mic */}
                  {(phase === "error" || phase === "error-sr") && (
                    <Mic size={16} className="transition-colors duration-300 text-red-400" />
                  )}

                  {/* Listening: ripple rings + heartbeat */}
                  {phase === "listening" && (<>
                    <div className="voice-listen-ring voice-listen-ring-1" />
                    <div className="voice-listen-ring voice-listen-ring-2" />
                    <div className="w-2.5 h-2.5 rounded-full bg-emerald-400 voice-listen-core" />
                  </>)}

                  {/* Heard / Recording: audio waves */}
                  {(phase === "heard" || phase === "recording") && (
                    <div className="voice-wave-container">
                      <div className="voice-wave voice-wave-1" />
                      <div className="voice-wave voice-wave-2" />
                      <div className="voice-wave voice-wave-3" />
                      <div className="voice-wave voice-wave-4" />
                      <div className="voice-wave voice-wave-5" />
                    </div>
                  )}

                  {/* Processing: orbital dots */}
                  {phase === "processing" && (<>
                    <div className="voice-orbit-container">
                      <div className="voice-orbit-dot voice-orbit-dot-1" />
                      <div className="voice-orbit-dot voice-orbit-dot-2" />
                      <div className="voice-orbit-dot voice-orbit-dot-3" />
                    </div>
                    <div className="absolute w-2 h-2 rounded-full bg-primary-400 voice-pulse-core" />
                  </>)}

                  {/* Speaking: radial pulse rings */}
                  {phase === "speaking" && (<>
                    <div className="voice-speak-pulse voice-speak-pulse-1" />
                    <div className="voice-speak-pulse voice-speak-pulse-2" />
                    <div className="voice-speak-pulse voice-speak-pulse-3" />
                    <div className="absolute w-3 h-3 rounded-full bg-primary-300 voice-speak-core" />
                  </>)}
                </div>
              </button>

              <p className={cn("text-sm font-medium text-center transition-all duration-300",
                phase === "idle"                              && "text-[#8A8F98]",
                phase === "listening"                         && "text-primary-400",
                phase === "heard"                             && "text-[#00E5FF]",
                phase === "recording"                         && "text-[#FF2E9F]",
                phase === "processing"                        && "text-yellow-400",
                phase === "speaking"                          && "text-green-400",
                (phase === "error" || phase === "error-sr")   && "text-red-400",
              )}>
                {phase === "idle"       && ""}
                {phase === "listening"  && "Diga \"Lu, [seu pedido]\" de uma vez · toque para parar"}
                {phase === "heard"      && "Acordando..."}
                {phase === "recording"  && "Ouvindo você... · toque para parar"}
                {phase === "processing" && "Processando..."}
                {phase === "speaking"   && "Lu está falando... · toque para parar"}
                {phase === "error"      && "Microfone bloqueado"}
                {phase === "error-sr"   && "Reconhecimento de voz bloqueado"}
              </p>

              {phase === "idle" && (
                <p className="text-[10px] text-[#8A8F98] text-center max-w-[220px] leading-relaxed">
                  Diga tudo de uma vez: "Lu, cria hábito de meditação"
                </p>
              )}
              {phase === "error" && (
                <div className="flex flex-col items-center gap-2 max-w-[240px]">
                  <p className="text-[10px] text-[#8A8F98] text-center leading-relaxed">
                    No iPhone: <span className="text-white">Ajustes → Privacidade → Microfone → Safari</span>
                  </p>
                  <button onClick={activate} className="text-[11px] text-primary-400 underline underline-offset-2">
                    Tentar novamente
                  </button>
                </div>
              )}
              {phase === "error-sr" && (
                <div className="flex flex-col items-center gap-2 max-w-[260px]">
                  <p className="text-[10px] text-[#8A8F98] text-center leading-relaxed">
                    Ative o Reconhecimento de Fala no iPhone:<br/>
                    <span className="text-white">Ajustes → Privacidade e Segurança → Reconhecimento de Fala</span><br/>
                    e habilite o Safari
                  </p>
                  <button onClick={activate} className="text-[11px] text-primary-400 underline underline-offset-2">
                    Tentar novamente
                  </button>
                </div>
              )}
            </div>

            {/* Balões de conversa */}
            {(lastTranscript || lastResponse) && (
              <div className="w-full space-y-2">
                {lastTranscript && (
                  <div className="flex justify-end">
                    <div className="max-w-[85%] bg-primary-600 text-white text-sm px-3 py-2 rounded-xl rounded-tr-sm leading-relaxed">
                      {lastTranscript}
                    </div>
                  </div>
                )}
                {lastResponse && (
                  <div className="flex items-start gap-2">
                    <div className="w-6 h-6 rounded-full bg-[#FF2E9F]/20 border border-[#FF2E9F]/30 flex items-center justify-center shrink-0 mt-0.5">
                      <Mic size={10} className="text-[#FF2E9F]" />
                    </div>
                    <div className="max-w-[85%] bg-surface-elevated border border-slate-700/40 text-white text-sm px-3 py-2 rounded-xl rounded-tl-sm leading-relaxed">
                      {lastResponse}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Exemplos — apenas sugestões, sem interação */}
            <div className="w-full">
              <p className="text-[10px] text-[#8A8F98] mb-1 font-medium">Só sugestões — peça o que quiser, do seu jeito:</p>
              <div className="space-y-1.5">
                {currentMod.examples.map(ex => (
                  <div key={ex} className="w-full flex items-center gap-2 px-3 py-2 bg-surface-elevated/50 border border-slate-700/40 rounded-lg text-xs text-[#8A8F98]">
                    <Mic size={10} className="shrink-0 text-[#FF2E9F]/50" />
                    {ex}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  CHECKOUT COMPONENTS (unchanged from v12)                            */
/* ------------------------------------------------------------------ */
const PLAN_LABEL: Record<PlanInterval, string> = {
  monthly: "Mensal — R$29,90/mês",
  quarterly: "Trimestral — R$24,90/mês",
  annual: "Anual — R$19,90/mês",
};

interface EBState { hasError: boolean }
class CheckoutErrorBoundary extends Component<{ children: React.ReactNode; onError: () => void }, EBState> {
  constructor(props: { children: React.ReactNode; onError: () => void }) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError(): EBState { return { hasError: true }; }
  componentDidCatch(error: Error) {
    console.error("[lp-e] ErrorBoundary:", error);
    this.props.onError();
  }
  render() {
    if (this.state.hasError) return null;
    return this.props.children;
  }
}

function fetchSecretForPlan(plan: PlanInterval, trial?: boolean): Promise<string> {
  const utms = (() => {
    try {
      const raw = document.cookie.match(/lumeon_attr=([^;]*)/)?.[1];
      if (raw) return JSON.parse(decodeURIComponent(raw)) ?? {};
    } catch {}
    return {};
  })();
  const lpSessionId = typeof localStorage !== "undefined" ? (localStorage.getItem("lp_session_id") ?? undefined) : undefined;
  return fetch("/api/stripe/embedded-checkout", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ plan, utms, lpSessionId, ...(trial ? { trial: true } : {}) }),
  }).then(async (res) => {
    if (!res.ok) { const body = await res.text().catch(() => ""); throw new Error(`${res.status} ${body}`); }
    const data = await res.json();
    if (!data.clientSecret) throw new Error("clientSecret ausente");
    return data.clientSecret as string;
  });
}

async function redirectToHostedCheckout(plan: PlanInterval, trial?: boolean): Promise<void> {
  const utms = (() => {
    try {
      const raw = document.cookie.match(/lumeon_attr=([^;]*)/)?.[1];
      if (raw) return JSON.parse(decodeURIComponent(raw)) ?? {};
    } catch {}
    return {};
  })();
  const lpSessionId = typeof localStorage !== "undefined" ? (localStorage.getItem("lp_session_id") ?? undefined) : undefined;
  const fbp = document.cookie.match(/_fbp=([^;]*)/)?.[1];
  const fbc = document.cookie.match(/_fbc=([^;]*)/)?.[1];
  const res = await fetch("/api/stripe/embedded-checkout", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ plan, utms, lpSessionId, hosted: true, ...(trial ? { trial: true } : {}), ...(fbp ? { fbp } : {}), ...(fbc ? { fbc } : {}) }),
  });
  if (!res.ok) throw new Error("Falha ao criar checkout");
  const data = await res.json();
  if (!data.url) throw new Error("URL ausente");
  if (data.sessionId) {
    fbq("track", "InitiateCheckout", { value: PLAN_PRICES[plan] ?? 29.9, currency: "BRL", content_name: `Lumeon Pro - ${plan}`, num_items: 1 }, { eventID: `initcheckout_${data.sessionId}` });
  }
  window.location.href = data.url;
}

/* ------------------------------------------------------------------ */
/*  TRIAL STEPS BLOCK                                                   */
/* ------------------------------------------------------------------ */
function TrialStepsBlock({ className }: { className?: string }) {
  const steps = [
    { num: "1", title: "Hoje", desc: "Ativa com cartão", color: "text-primary-400", bg: "bg-primary-500/10 border-primary-500/30" },
    { num: "2", title: "Dias 1–7", desc: "Acesso 100%, cobrança zero", color: "text-green-400", bg: "bg-green-500/10 border-green-500/30" },
    { num: "3", title: "Antes do 7º dia", desc: "Cancele = R$0", color: "text-cyan-400", bg: "bg-cyan-500/10 border-cyan-500/30" },
    { num: "4", title: "Faz sentido continuar?", desc: "O plano começa naturalmente", color: "text-yellow-400", bg: "bg-yellow-500/10 border-yellow-500/30" },
  ];
  return (
    <div className={cn("rounded-xl border border-slate-700/60 bg-surface-card/50 p-5", className)}>
      <p className="text-xs font-semibold text-[#8A8F98] uppercase tracking-wider mb-4 text-center">Como funciona seu teste de 7 dias</p>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {steps.map((s) => (
          <div key={s.num} className={cn("rounded-lg border p-3 text-center", s.bg)}>
            <div className={cn("text-lg font-bold", s.color)}>{s.num}</div>
            <p className="text-sm font-semibold text-white mt-1">{s.title}</p>
            <p className="text-xs text-[#8A8F98] mt-0.5">{s.desc}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  ADOPTION METRICS                                                    */
/* ------------------------------------------------------------------ */
function AnimatedCounter({ target, prefix = "+", suffix = "", duration = 1800 }: { target: number; prefix?: string; suffix?: string; duration?: number }) {
  const [count, setCount] = useState(0);
  const [started, setStarted] = useState(false);
  const counterRef = useRef<HTMLSpanElement>(null);
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const el = counterRef.current;
    if (!el) return;
    const obs = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { setIsVisible(true); obs.disconnect(); }
    }, { threshold: 0.3 });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    if (isVisible && !started) {
      setStarted(true);
      const start = Date.now();
      const step = () => {
        const elapsed = Date.now() - start;
        const progress = Math.min(elapsed / duration, 1);
        const eased = 1 - Math.pow(1 - progress, 3);
        setCount(Math.round(eased * target));
        if (progress < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    }
  }, [isVisible, started, target, duration]);

  const formatted = count.toLocaleString("pt-BR");
  return <span ref={counterRef}>{prefix}{formatted}{suffix}</span>;
}

function AdoptionMetrics() {
  const metrics = [
    { target: 1200, label: "hábitos registrados por mês", color: "text-primary-400", prefix: "+" },
    { target: 600, label: "refeições analisadas pela IA", color: "text-green-400", prefix: "+" },
    { target: 47, label: "dias de streak médio dos usuários", color: "text-cyan-400", prefix: "" },
  ];
  return (
    <div className="grid grid-cols-3 gap-4 max-w-2xl mx-auto mb-10">
      {metrics.map((m) => (
        <div key={m.label} className="text-center p-4 rounded-xl bg-surface-card border border-slate-700/40">
          <div className={cn("text-2xl sm:text-3xl font-bold", m.color)}>
            <AnimatedCounter target={m.target} prefix={m.prefix} />
          </div>
          <p className="text-xs text-[#8A8F98] mt-1">{m.label}</p>
        </div>
      ))}
    </div>
  );
}

/* ================================================================== */
/*  LANDING CLIENT D — MAIN COMPONENT                                  */
/* ================================================================== */
export function LandingClientI() {
  const [showSticky, setShowSticky] = useState(false);
  const [billingCycle, setBillingCycle] = useState<PlanInterval>("monthly");
  const [selectedCheckoutPlan, setSelectedCheckoutPlan] = useState<PlanInterval | null>(null);
  const pendingSecretRef = useRef<Promise<string> | null>(null);

  useEffect(() => {
    const sid = typeof localStorage !== "undefined" ? localStorage.getItem("lp_session_id") : null;
    const eventID = `vc_${sid || "direct"}_${Date.now()}`;
    fbq("track", "ViewContent", { content_name: "Lumeon Landing Page I", content_category: "SaaS", currency: "BRL" }, { eventID });
  }, []);

  const handleCheckout = useCallback((ctaId = "unknown", overridePlan?: PlanInterval) => {
    const plan = overridePlan ?? billingCycle;
    if (overridePlan) setBillingCycle(overridePlan);
    lpTrack("cta_click", { cta: ctaId, plan });
    lpSetCheckoutOpen(true);
    lpTrack("checkout_open", { plan });
    sessionStorage.setItem("fb_plan", plan);
    sessionStorage.setItem("fb_is_trial", plan === "monthly" ? "1" : "0");
    redirectToHostedCheckout(plan, plan === "monthly").catch(() => lpSetCheckoutOpen(false));
  }, [billingCycle]);

  const handleCloseCheckout = useCallback(() => {
    pendingSecretRef.current = null;
    setSelectedCheckoutPlan(null);
    lpSetCheckoutOpen(false);
    lpTrack("checkout_abandon");
  }, []);

  useEffect(() => {
    const onScroll = () => setShowSticky(window.scrollY > 500);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Inject keyframes
  useEffect(() => {
    const style = document.createElement("style");
    style.textContent = `
      @keyframes pricingGlow { 0%,100%{box-shadow:0 0 20px rgba(139,92,246,0.1)} 50%{box-shadow:0 0 30px rgba(139,92,246,0.25),0 0 60px rgba(139,92,246,0.1)} }
      @keyframes floatSlow { 0%,100%{transform:translateY(0px)} 50%{transform:translateY(-10px)} }
      @keyframes luPulse { 0%,100%{box-shadow:0 0 0 0 rgba(255,46,159,0.4)} 50%{box-shadow:0 0 0 12px rgba(255,46,159,0)} }
      .scrollbar-hide::-webkit-scrollbar{display:none}
      .scrollbar-hide{-ms-overflow-style:none;scrollbar-width:none}
    `;
    document.head.appendChild(style);
    return () => { document.head.removeChild(style); };
  }, []);

  const faq = useAccordion();

  // Exit-intent popup state
  const [showExitIntent, setShowExitIntent] = useState(false);
  const exitShownRef = useRef(false);
  useEffect(() => {
    const onMouseLeave = (e: MouseEvent) => {
      if (e.clientY <= 0 && !exitShownRef.current) {
        exitShownRef.current = true;
        setShowExitIntent(true);
        lpTrack("exit_intent_show");
      }
    };
    document.addEventListener("mouseleave", onMouseLeave);
    return () => document.removeEventListener("mouseleave", onMouseLeave);
  }, []);

  return (
    <div className="min-h-screen text-[#EDEDED] overflow-x-hidden relative" style={{ scrollBehavior: "smooth" }}>
      <LpTracker page="lp-i" />
      <StarryBackground />


      {/* Nav — login (visível em mobile e desktop) */}
      <div className="fixed top-4 right-4 sm:right-6 z-50 flex items-center">
        <a href="/login" className="text-xs text-[#8A8F98] hover:text-white transition-colors px-3.5 py-1.5 rounded-full border border-white/10 bg-[#0B0F1A]/70 backdrop-blur-md hover:bg-white/5">
          Já tenho conta
        </a>
      </div>

      {/* Floating WhatsApp contact — easy to reach (checklist: easy contact) */}
      <a
        href="https://wa.me/5511940887781?text=Oi%2C%20tenho%20uma%20d%C3%BAvida%20sobre%20o%20Lumeon"
        target="_blank"
        rel="noopener noreferrer"
        className="fixed bottom-6 right-6 z-50 w-14 h-14 bg-green-500 hover:bg-green-600 rounded-full flex items-center justify-center shadow-lg shadow-green-500/30 transition-all hover:scale-105 active:scale-95 lg:bottom-8 lg:right-8"
        aria-label="Fale conosco no WhatsApp"
      >
        <MessageCircle size={24} className="text-white" />
      </a>

      {/* ============================================================ */}
      {/*  HERO                                                          */}
      {/* ============================================================ */}
      <section id="hero" className="relative pt-16 pb-8 px-6">
        <div className="relative z-10 max-w-6xl mx-auto">
          <div className="flex flex-col lg:flex-row items-center gap-10 lg:gap-16">

            {/* Left — copy */}
            <div className="w-full lg:w-[48%] text-center lg:text-left">
              <FadeIn>
                <div className="inline-flex items-center gap-2 px-4 py-2 bg-primary-500/10 border border-primary-500/30 rounded-full text-primary-400 text-sm mb-6">
                  <Sparkles size={16} />
                  <span>Para quem já desinstalou 11 apps de hábitos</span>
                </div>
              </FadeIn>

              <FadeIn delay={80}>
                <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold leading-tight mb-5">
                  Organize sua vida inteira{" "}
                  <AnimatedGradientText>num lugar só. Em 2 minutos.</AnimatedGradientText>
                </h1>
              </FadeIn>

              <FadeIn delay={120}>
                <p className="text-xl sm:text-2xl text-[#C4B5FD] font-medium mb-6 max-w-xl mx-auto lg:mx-0 leading-relaxed">
                  Hábitos, finanças, nutrição, tarefas e treinos conectados — com uma assistente no WhatsApp que te cobra quando você some.
                </p>
              </FadeIn>

              <FadeIn delay={160}>
                <div className="text-base text-[#8A8F98] mb-6 max-w-xl mx-auto lg:mx-0 space-y-3 leading-relaxed">
                  <p>Chega de alternar entre 7 apps que não se falam. O Lumeon junta tudo e te manda lembrete no WhatsApp na hora certa — remédio, compromisso, hábito esquecido. Nos dias em que você some, ele não some.</p>
                  <p>Tirou foto do almoço? Calorias estimadas. Completou um hábito? XP sobe. Gastou no cartão? Já aparece categorizado. <span className="text-white font-medium">Tudo se conecta. E quando a motivação cai, o sistema segura.</span></p>
                </div>
              </FadeIn>

              <FadeIn delay={220}>
                <button
                  onClick={() => handleCheckout("hero_cta")}
                  className={cn(
                    "inline-flex items-center justify-center font-semibold rounded-xl transition-all duration-200",
                    "focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500 active:scale-[0.98]",
                    "bg-primary-600 text-white hover:bg-primary-700 shadow-lg shadow-primary-500/25",
                    "px-8 py-4 text-lg mb-4"
                  )}
                >
                  <Gift size={20} className="mr-2" />
                  Organizar minha vida agora
                </button>
                <p className="text-sm text-[#EDEDED] mt-2 leading-relaxed max-w-md mx-auto lg:mx-0">
                  Seu cartão reserva o acesso — a cobrança só acontece no 8º dia.<br />
                  Cancele antes e não paga nada. Simples assim.
                </p>
              </FadeIn>

              {/* Trust microcopy */}
              <FadeIn delay={280}>
                <div className="flex flex-wrap items-center justify-center lg:justify-start gap-x-5 gap-y-2 mt-4 text-xs text-[#8A8F98]">
                  <span className="flex items-center gap-1.5"><Check size={13} className="text-primary-400" /> 7 dias grátis — risco zero</span>
                  <span className="flex items-center gap-1.5"><Check size={13} className="text-primary-400" /> Cancela em 2 cliques, sem interrogatório</span>
                  <span className="flex items-center gap-1.5"><Check size={13} className="text-primary-400" /> 14 dias de garantia total</span>
                </div>
              </FadeIn>

              {/* Social proof strip — real photos for credibility */}
              <FadeIn delay={340}>
                <div className="flex items-center gap-3 mt-6 justify-center lg:justify-start">
                  <div className="flex -space-x-2">
                    {[
                      { src: "/testimonials/avatar-gabriel.jpg", alt: "Gabriel" },
                      { src: "/testimonials/avatar-jonas.jpg", alt: "Jonas" },
                      { src: "/testimonials/avatar-lucas.jpg", alt: "Lucas" },
                      { src: "/testimonials/avatar-mariana.jpg", alt: "Mariana" },
                      { src: "/testimonials/avatar-pedro.jpg", alt: "Pedro" },
                    ].map((u) => (
                      <Image key={u.alt} src={u.src} alt={u.alt} width={28} height={28}
                        className="w-7 h-7 rounded-full border-2 border-[#0B0F1A] object-cover"
                        onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
                      />
                    ))}
                  </div>
                  <span className="text-sm text-[#8A8F98]">+130 pessoas organizando a rotina — streak medio de 47 dias</span>
                </div>
              </FadeIn>
            </div>

            {/* Right — product video */}
            <FadeIn delay={300} className="w-full lg:w-[52%]">
              <DesktopMockupVideo src="/screenshots/dashboard-desktop.mp4" />
            </FadeIn>
          </div>

          {/* Trust logos */}
          <FadeIn delay={400}>
            <div className="mt-8 pt-8 border-t border-slate-700/40">
              <p className="text-xs text-[#8A8F98] text-center mb-5">Integrado com as ferramentas que você já usa</p>
              <div className="flex flex-wrap items-center justify-center gap-x-10 gap-y-5">
                {[
                  { src: "/logos/pluggy.png", name: "Pluggy", sub: "Open Finance — Banco Central", h: 35, rounded: false },
                  { src: "/logos/google-calendar.png", name: "Google Calendar", sub: "Agenda bidirecional", h: 32, rounded: false },
                  { src: "/logos/whatsapp.png", name: "WhatsApp", sub: "Notificações nativas", h: 32, rounded: false },
                  { src: "/logos/stripe.png", name: "Stripe", sub: "Pagamento seguro", h: 29, rounded: true },
                ].map(({ src, name, sub, h, rounded }) => (
                  <div key={name} className="flex flex-col items-center gap-1.5 opacity-60 hover:opacity-100 transition-opacity">
                    <div className="h-[35px] flex items-center">
                      <Image src={src} alt={name} width={h * 3} height={h} className={`object-contain${rounded ? " rounded-md" : ""}`} style={{ height: h, width: "auto" }} unoptimized />
                    </div>
                    <span className="text-[10px] text-[#8A8F98]">{sub}</span>
                  </div>
                ))}
              </div>
            </div>
          </FadeIn>
        </div>
      </section>

      {/* ============================================================ */}
      {/*  PAIN AGITATION                                               */}
      {/* ============================================================ */}
      <section id="pain" className="py-12 sm:py-20 px-6">
        <div className="max-w-4xl mx-auto">
          <FadeIn>
            <h2 className="text-2xl sm:text-3xl md:text-4xl font-bold text-center mb-4">
              Você já viveu esse ciclo. Provavelmente essa semana.
            </h2>
          </FadeIn>

          <div className="hidden sm:grid sm:grid-cols-4 gap-8 mb-12 mt-10">
            {[
              { icon: Rocket, color: "text-green-400", bg: "bg-green-500/10", border: "border-green-500/30", title: "Segunda", desc: "Baixa o app novo. Configura tudo. Define 8 hábitos ambiciosos. Pensa \"dessa vez vai.\"" },
              { icon: AlertTriangle, color: "text-yellow-400", bg: "bg-yellow-500/10", border: "border-yellow-500/30", title: "Quarta", desc: "Esqueceu de abrir. Perdeu o streak. A motivação já era." },
              { icon: X, color: "text-red-400", bg: "bg-red-500/10", border: "border-red-500/30", title: "Sexta", desc: "O app te manda uma notificação passivo-agressiva. Você sente culpa e deleta." },
              { icon: RefreshCw, color: "text-zinc-400", bg: "bg-zinc-500/10", border: "border-zinc-500/30", title: "Repeat...", desc: "Próxima segunda, outro app. Mesma promessa. Mesmo desfecho. E a voz na sua cabeça: \"talvez eu que não sirvo pra isso.\"" },
            ].map(({ icon: Icon, color, bg, border, title, desc }, i) => (
              <FadeIn key={i} delay={i * 80}>
                <div className="flex flex-col items-center text-center">
                  <div className={cn("w-16 h-16 rounded-full flex items-center justify-center border mb-4", bg, border)}>
                    <Icon size={28} className={color} />
                  </div>
                  <h3 className="font-semibold text-lg mb-2">{title}</h3>
                  <p className="text-base text-[#8A8F98]">{desc}</p>
                </div>
              </FadeIn>
            ))}
          </div>

          {/* Mobile: timeline vertical */}
          <div className="sm:hidden relative mb-10 mt-10">
            <div className="absolute left-[27px] top-8 bottom-8 w-0.5 bg-gradient-to-b from-green-500/40 via-yellow-500/40 via-red-500/40 to-zinc-500/40" />
            <div className="space-y-0">
              {[
                { icon: Rocket, color: "text-green-400", bg: "bg-green-500/10", border: "border-green-500/30", title: "Segunda", desc: "Baixa o app novo. Configura tudo. Define 8 hábitos ambiciosos. Pensa \"dessa vez vai.\"" },
                { icon: AlertTriangle, color: "text-yellow-400", bg: "bg-yellow-500/10", border: "border-yellow-500/30", title: "Quarta", desc: "Esqueceu de abrir. Perdeu o streak. A motivação já era." },
                { icon: X, color: "text-red-400", bg: "bg-red-500/10", border: "border-red-500/30", title: "Sexta", desc: "O app te manda uma notificação passivo-agressiva. Você sente culpa e deleta." },
                { icon: RefreshCw, color: "text-zinc-400", bg: "bg-zinc-500/10", border: "border-zinc-500/30", title: "Repeat...", desc: "Próxima segunda, outro app. Mesma promessa. Mesmo desfecho. E a voz na sua cabeça: \"talvez eu que não sirvo pra isso.\"" },
              ].map(({ icon: Icon, color, bg, border, title, desc }, i) => (
                <FadeIn key={i} delay={i * 70}>
                  <div className="flex items-start gap-4 py-4">
                    <div className={cn("relative z-10 w-14 h-14 rounded-full flex items-center justify-center border shrink-0", bg, border)}>
                      <Icon size={24} className={color} />
                    </div>
                    <div className="flex-1 pt-1">
                      <h3 className="font-semibold text-base mb-1">{title}</h3>
                      <p className="text-sm text-[#8A8F98] leading-relaxed">{desc}</p>
                    </div>
                  </div>
                </FadeIn>
              ))}
            </div>
          </div>

          <FadeIn>
            <div className="text-center max-w-2xl mx-auto">
              <p className="text-xl sm:text-2xl font-semibold">
                Esse ciclo não é fraqueza sua. É o que acontece quando nenhum app te{" "}
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-primary-400 to-[#00E5FF]">puxa de volta.</span>
              </p>
            </div>
          </FadeIn>
        </div>
      </section>

      {/* ============================================================ */}
      {/*  FOUNDER STORY — real, vulnerável, primeira pessoa            */}
      {/* ============================================================ */}
      <section id="founder" className="py-12 sm:py-20 px-6 relative overflow-hidden">
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[400px] bg-primary-500/5 rounded-full blur-3xl" />
        </div>

        <div className="relative z-10 max-w-3xl mx-auto">
          <FadeIn>
            <div className="flex items-center gap-3 mb-10">
              <div className="h-px flex-1 bg-gradient-to-r from-transparent to-slate-700/60" />
              <span className="text-xs font-semibold tracking-widest text-[#8A8F98] uppercase">Por que o Lumeon existe</span>
              <div className="h-px flex-1 bg-gradient-to-l from-transparent to-slate-700/60" />
            </div>
          </FadeIn>

          <div className="flex flex-col sm:flex-row gap-8 sm:gap-12">
            <FadeIn>
              <div className="flex sm:flex-col items-center sm:items-center gap-4 sm:gap-3 shrink-0">
                <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl overflow-hidden border border-primary-500/30 shrink-0">
                  <Image src="/tales-pioli.jpg" alt="Tales Pioli — Fundador do Lumeon" width={80} height={80} className="w-full h-full object-cover object-top" />
                </div>
                <div className="sm:text-center">
                  <p className="font-semibold text-white text-sm">Tales Pioli</p>
                  <p className="text-xs text-[#8A8F98]">Fundador, 22 anos</p>
                </div>
              </div>
            </FadeIn>

            <div className="flex-1 space-y-5 text-base leading-relaxed text-[#8A8F98]">
              <FadeIn>
                <p>Ano passado eu passei 8 meses sem trabalhar. Acordava depois do meio-dia, passava a tarde no celular, jogava videogame até de madrugada. Todo dia antes de dormir eu pensava <span className="text-white italic">&ldquo;amanhã eu começo.&rdquo;</span> E o dia seguinte era igual ao anterior.</p>
              </FadeIn>

              <FadeIn delay={60}>
                <p>Quando finalmente decidi me levantar, fui com tudo. Correr todo dia, trabalhar 12 horas, meditar, comer direito. E funcionou — por 2 meses. Aí eu falhava um dia, perdia o ritmo, e em duas semanas estava estagnado de novo. <span className="text-white font-medium">Esse ciclo se repetiu tantas vezes que eu comecei a achar que o problema era eu.</span></p>
              </FadeIn>

              <FadeIn delay={120}>
                <p>Tentei listar tudo no bloco de notas do celular. Tentei um grupo no WhatsApp com amigos onde todo mundo mandava a lista do dia de manhã — em 3 semanas eu parei de mandar. Tentei o Google Agenda — colocava o compromisso, recebia a notificação e simplesmente <span className="text-white italic">ignorava</span>. Até que parava de colocar. Sempre o mesmo padrão.</p>
              </FadeIn>

              <FadeIn delay={180}>
                <div className="border-l-2 border-primary-500/50 pl-4 py-1 my-2">
                  <p className="text-white font-medium">E aí eu entendi: o problema nunca foi eu desistir. Foi que nada me impedia de sumir. Nenhum app, nenhuma lista, nenhum grupo — nada insistia comigo quando eu parava de aparecer.</p>
                </div>
              </FadeIn>

              <FadeIn delay={240}>
                <p>Eu já programava há meses. Então parei o que estava fazendo e comecei a construir o que eu queria que existisse: algo que não me deixasse sumir. Que continuasse ali me cobrando, me puxando de volta, mesmo nos dias em que eu não queria abrir nada.</p>
              </FadeIn>

              <FadeIn delay={300}>
                <p>4 meses depois, o Lumeon existia. Hoje eu uso todo dia. Já perdi a conta de quantas vezes ignorei a primeira notificação de remédio no WhatsApp — mas a segunda me fez levantar e ir tomar. <span className="text-white font-medium">Pela primeira vez em muito tempo, eu confio que amanhã vai ser produtivo — porque eu sei que mesmo se eu vacilar, o Lumeon não vai me deixar esquecer.</span></p>
              </FadeIn>

              <FadeIn delay={360}>
                <p className="text-white font-medium">O Lumeon não é um app que eu lancei. É o que eu queria que existisse quando eu mais precisava — e não existia.</p>
              </FadeIn>
            </div>
          </div>
        </div>
      </section>

      {/* ============================================================ */}
      {/*  MECANISMO ÚNICO — POR QUE O LUMEON FUNCIONA                  */}
      {/* ============================================================ */}
      <section id="mechanism" className="py-12 sm:py-20 px-6">
        <div className="max-w-5xl mx-auto">
          <FadeIn>
            <div className="text-center mb-10">
              <h2 className="text-2xl sm:text-3xl md:text-4xl font-bold mb-4">
                Três motivos fazem você{" "}
                <AnimatedGradientText>abandonar todo app.</AnimatedGradientText>
              </h2>
              <p className="text-lg text-[#8A8F98] max-w-2xl mx-auto">
                O Lumeon foi feito pra sobreviver a cada um deles.
              </p>
            </div>
          </FadeIn>

          <div className="grid md:grid-cols-3 gap-6">
            {[
              {
                icon: LayoutDashboard,
                color: "text-primary-400",
                bg: "bg-primary-500/10",
                border: "border-primary-500/30",
                title: "Fragmentação",
                problem: "Você registra treino num app, refeição em outro, gastos em um terceiro. Nenhum sabe que os outros existem.",
                solution: "No Lumeon, quando você registra o treino, o gasto de energia já atualiza suas calorias do dia. Quando completa um hábito, o dashboard muda em tempo real. Tudo se enxerga.",
              },
              {
                icon: MessageCircle,
                color: "text-green-400",
                bg: "bg-green-500/10",
                border: "border-green-500/30",
                title: "Esquecimento",
                problem: "Nenhum app te busca de volta quando você para de abrir. Você some — e ele deixa.",
                solution: "A Lu manda no WhatsApp: \"Faz 2 dias que você não marca hábitos. Quer que eu registre algo?\" Não é notificação push que você ignora — é mensagem no chat que você já tá olhando.",
              },
              {
                icon: Shield,
                color: "text-yellow-400",
                bg: "bg-yellow-500/10",
                border: "border-yellow-500/30",
                title: "Frustração",
                problem: "Você mantém 14 dias perfeitos. No dia 15 falha. Abre o app e vê tudo zerado. Desiste.",
                solution: "No Lumeon, um dia ruim ativa um escudo — seu streak continua protegido. O XP que você acumulou nunca desaparece. Um dia difícil é um dia difícil, não o fim do seu progresso.",
              },
            ].map(({ icon: Icon, color, bg, border, title, problem, solution }, i) => (
              <FadeIn key={i} delay={i * 100}>
                <div className="p-6 rounded-2xl bg-surface-card border border-slate-700/60 hover:border-primary-500/30 transition-colors h-full">
                  <div className={cn("w-12 h-12 rounded-xl flex items-center justify-center border mb-4", bg, border)}>
                    <Icon size={22} className={color} />
                  </div>
                  <h3 className="font-bold text-lg mb-2">{title}</h3>
                  <p className="text-sm text-red-400/80 mb-3">{problem}</p>
                  <p className="text-sm text-[#8A8F98] leading-relaxed">{solution}</p>
                </div>
              </FadeIn>
            ))}
          </div>

          <FadeIn delay={300}>
            <p className="text-center text-[#8A8F98] text-sm mt-8 max-w-lg mx-auto">
              O resultado: nos dias bons, o Lumeon acelera. Nos dias ruins, ele segura. Nos dias em que você some — ele te puxa de volta.
            </p>
          </FadeIn>
        </div>
      </section>

      {/* ============================================================ */}
      {/*  COMO FUNCIONA — 3 PASSOS                                     */}
      {/* ============================================================ */}
      <section id="how-it-works" className="py-12 sm:py-20 px-6">
        <div className="max-w-5xl mx-auto">
          <FadeIn>
            <div className="text-center mb-12">
              <div className="inline-flex items-center gap-2 px-4 py-2 bg-primary-500/10 border border-primary-500/30 rounded-full text-primary-400 text-sm mb-6">
                <Clock size={16} />
                Você começa a usar hoje
              </div>
              <h2 className="text-2xl sm:text-3xl md:text-4xl font-bold mb-4">
                De &ldquo;mais um app&rdquo; pra &ldquo;meu sistema&rdquo; em uma tarde
              </h2>
              <p className="text-[#8A8F98] text-lg max-w-xl mx-auto">
                Começa com 2 módulos. Adiciona o resto quando quiser. Nada é obrigatório.
              </p>
            </div>
          </FadeIn>

          <div className="grid md:grid-cols-3 gap-6 relative">
            <div className="hidden md:block absolute top-10 left-[calc(33%+16px)] right-[calc(33%+16px)] h-0.5 bg-gradient-to-r from-primary-500/40 to-primary-500/40" />

            {[
              {
                step: "01",
                icon: Settings,
                color: "text-primary-400",
                bg: "bg-primary-500/10",
                border: "border-primary-500/30",
                title: "Escolhe o que faz sentido pra você",
                desc: "Quer só rastrear hábitos e tarefas? Começa por aí. Quer finanças e nutrição também? Ativa depois. Em 2 minutos você já tá usando.",
              },
              {
                step: "02",
                icon: TrendingUp,
                color: "text-cyan-400",
                bg: "bg-cyan-500/10",
                border: "border-cyan-500/30",
                title: "Vive seu dia — o Lumeon acompanha",
                desc: "Tirou foto do almoço? Calorias estimadas. Marcou um hábito? XP sobe e o streak cresce. Gastou no cartão? Já aparece categorizado. Tudo se conecta sozinho.",
              },
              {
                step: "03",
                icon: Zap,
                color: "text-yellow-400",
                bg: "bg-yellow-500/10",
                border: "border-yellow-500/30",
                title: "Quando você some, o Lumeon não some",
                desc: "Esqueceu o remédio? WhatsApp te cobra. Parou de marcar hábitos? A Lu pergunta se tá tudo bem. Perdeu um dia? Escudo ativado, streak protegido. O sistema funciona justamente nos dias em que você não funciona.",
              },
            ].map(({ step, icon: Icon, color, bg, border, title, desc }, i) => (
              <FadeIn key={i} delay={i * 100}>
                <div className="relative p-6 rounded-2xl bg-surface-card border border-slate-700/60 hover:border-primary-500/30 transition-colors">
                  <div className="absolute top-4 right-4 text-4xl font-bold text-white/5 select-none">{step}</div>
                  <div className={cn("w-12 h-12 rounded-xl flex items-center justify-center border mb-4", bg, border)}>
                    <Icon size={22} className={color} />
                  </div>
                  <h3 className="font-bold text-base mb-2">{title}</h3>
                  <p className="text-sm text-[#8A8F98] leading-relaxed">{desc}</p>
                </div>
              </FadeIn>
            ))}
          </div>
        </div>
      </section>



      {/* ============================================================ */}
      {/*  FEATURES — 5 PILARES (Hábitos, Finanças, WhatsApp, Nutrição, Dashboard) */}
      {/* ============================================================ */}
      <section id="features" className="py-12 sm:py-20 px-6">
        <div className="max-w-6xl mx-auto">
          <FadeIn>
            <div className="text-center mb-12 sm:mb-16">
              <h2 className="text-2xl sm:text-3xl md:text-4xl font-bold mb-4">
                11 módulos. Um sistema.<br />
                <AnimatedGradientText>Você escolhe por onde começar.</AnimatedGradientText>
              </h2>
              <p className="text-[#8A8F98] text-lg max-w-xl mx-auto">Nenhum é obrigatório. Todos se conectam. A maioria começa com 2 e vai adicionando.</p>
            </div>
          </FadeIn>

          <div className="space-y-16 sm:space-y-24">

            {/* 1. Hábitos */}
            <FadeIn>
              <div className="flex flex-col lg:flex-row-reverse items-center gap-10">
                <div className="w-full lg:w-[45%]">
                  <div className="w-12 h-12 rounded-xl flex items-center justify-center mb-4 bg-primary-500/10">
                    <Target size={24} className="text-primary-400" />
                  </div>
                  <h3 className="text-2xl font-bold mb-3">Mantenha qualquer habito — usuarios com streak medio de 47 dias</h3>
                  <p className="text-[#8A8F98] leading-relaxed">
                    Cada hábito marcado te dá XP. Complete todos do dia e ganha bônus. Falhou um dia? O escudo protege seu streak — você não perde semanas de progresso por causa de uma quarta-feira ruim. No final do mês, você vê com dados reais quais hábitos está mantendo e quais estão caindo. Sem achismo, sem culpa.
                  </p>
                </div>
                <div className="w-full lg:w-[55%]">
                  <DesktopMockupVideo src="/screenshots/month-desktop.mp4" />
                </div>
              </div>
            </FadeIn>

            {/* 2. Finanças */}
            <FadeIn>
              <div className="flex flex-col lg:flex-row items-center gap-10">
                <div className="w-full lg:w-[45%]">
                  <div className="w-12 h-12 rounded-xl flex items-center justify-center mb-4 bg-green-500/10">
                    <DollarSign size={24} className="text-green-400" />
                  </div>
                  <h3 className="text-2xl font-bold mb-3">Saiba pra onde seu dinheiro vai — em 10 segundos, sem planilha</h3>
                  <p className="text-[#8A8F98] leading-relaxed mb-4">
                    Conecte seus bancos e o Lumeon puxa tudo automaticamente. A IA categoriza cada gasto — delivery, transporte, assinatura — sem você digitar nada. Em 10 segundos você sabe onde gastou esse mês, em vez de 40 minutos brigando com planilha. Não quer conectar o banco? Funciona com lançamento manual também.
                  </p>
                  <div className="p-3 rounded-xl bg-green-500/5 border border-green-500/20 text-sm text-[#8A8F98]">
                    🔒 Read-only · Banco Central · Dados nunca compartilhados
                  </div>
                </div>
                <div className="w-full lg:w-[55%]">
                  <DesktopMockupVideo src="/screenshots/finance-desktop.mp4" />
                </div>
              </div>
            </FadeIn>

            {/* 3. WhatsApp Bidirecional (PROMOVIDO a pilar) */}
            <FadeIn>
              <div className="flex flex-col lg:flex-row-reverse items-center gap-16">
                <div className="w-full lg:w-[60%]">
                  <div className="w-12 h-12 rounded-xl flex items-center justify-center mb-4 bg-green-500/10">
                    <MessageCircle size={24} className="text-green-400" />
                  </div>
                  <h3 className="text-2xl font-bold mb-3">Controle tudo pelo WhatsApp — 3 segundos pra registrar qualquer coisa</h3>
                  <p className="text-[#8A8F98] leading-relaxed mb-4">
                    Manda &ldquo;Lu, marca meditação&rdquo; e pronto — registrado em 3 segundos. Quer criar um compromisso? Manda um áudio. Quer saber como foi seu dia? Pergunta. A Lu responde no mesmo chat onde você já conversa com todo mundo. Nos dias preguiçosos, você não precisa abrir nada — só o WhatsApp que já tá aberto.
                  </p>
                  <div className="flex flex-wrap gap-2 text-xs">
                    {["✅ Marcar hábito", "💧 Registrar água", "📝 Criar tarefa", "📊 Ver resumo", "🎯 Check-in"].map((tag) => (
                      <span key={tag} className="px-3 py-1.5 bg-green-500/10 border border-green-500/20 rounded-full text-green-400">{tag}</span>
                    ))}
                  </div>
                </div>
                <div className="w-full lg:w-[40%] max-w-[220px] mx-auto">
                  <PhoneMockupVideo src="/screenshots/whatsapp-mobile.mp4" />
                </div>
              </div>
            </FadeIn>

            {/* MidCTA #1 */}
            <FadeIn>
              <div className="py-4 px-6 rounded-2xl bg-gradient-to-r from-primary-500/10 to-green-500/10 border border-primary-500/20">
                <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
                  <div>
                    <p className="font-semibold">Sua rotina nunca sobreviveu à segunda semana. O Lumeon sobrevive.</p>
                    <p className="text-sm text-[#8A8F98]">130 pessoas já estão no sistema. Preço de fundador por tempo limitado.</p>
                  </div>
                  <button
                    onClick={() => { lpTrack("mid_cta_1", "click"); handleCheckout("mid_cta_1"); }}
                    className="shrink-0 px-6 py-3 bg-primary-600 text-white font-semibold rounded-xl hover:bg-primary-700 transition-colors flex items-center gap-2"
                  >
                    Experimentar por 7 dias <ArrowRight size={16} />
                  </button>
                </div>
              </div>
            </FadeIn>

            {/* 4. Nutrição */}
            <FadeIn>
              <div className="flex flex-col lg:flex-row items-center gap-10">
                <div className="w-full lg:w-[45%]">
                  <div className="w-12 h-12 rounded-xl flex items-center justify-center mb-4 bg-orange-500/10">
                    <Utensils size={24} className="text-orange-400" />
                  </div>
                  <h3 className="text-2xl font-bold mb-3">Saiba o que esta comendo — foto do prato e macros em 5 segundos</h3>
                  <p className="text-[#8A8F98] leading-relaxed mb-4">
                    Tira uma foto do prato e a IA estima calorias e macros antes de você terminar de mastigar. Comprou algo no mercado? Escaneia o código de barras. Nada de pesar comida, nada de tabela nutricional. E se hoje você não quiser registrar nada — tudo bem. O módulo existe pra dar noção sobre o que você come, não pra criar obsessão.
                  </p>
                  <div className="flex flex-wrap gap-2 text-xs">
                    {["📸 Foto do prato", "🔍 Código de barras", "🏷️ Rótulo", "✍️ Texto", "🤖 Plano IA"].map((tag) => (
                      <span key={tag} className="px-3 py-1.5 bg-orange-500/10 border border-orange-500/20 rounded-full text-orange-400">{tag}</span>
                    ))}
                  </div>
                </div>
                <div className="w-full lg:w-[55%]">
                  <DesktopMockupVideo src="/screenshots/meals-desktop.mp4" />
                </div>
              </div>
            </FadeIn>

            {/* 5. Dashboard */}
            <FadeIn>
              <div className="flex flex-col lg:flex-row-reverse items-start gap-10">
                <div className="w-full lg:w-[45%] lg:pt-6">
                  <div className="w-12 h-12 rounded-xl flex items-center justify-center mb-4 bg-primary-500/10">
                    <LayoutDashboard size={24} className="text-primary-400" />
                  </div>
                  <h3 className="text-2xl font-bold mb-3">Veja seu dia inteiro em 10 segundos</h3>
                  <p className="text-[#8A8F98] leading-relaxed mb-4">
                    Abre o Lumeon e sabe na hora: quantos hábitos fez, quanto gastou, quantas calorias comeu, quanto de água bebeu. Registrou uma refeição? Já aparece aqui. Completou um hábito? XP sobe em tempo real. É um raio-x do seu dia — atualizado ao vivo, sem precisar checar 5 apps diferentes.
                  </p>
                  <div className="flex items-center gap-2 text-sm text-primary-400">
                    <Zap size={14} />
                    <span className="font-medium">Cada módulo alimenta o dashboard automaticamente.</span>
                  </div>
                </div>
                <div className="w-full lg:w-[55%]">
                  <DesktopMockupVideo src="/screenshots/dashboard-desktop.mp4" />
                </div>
              </div>
            </FadeIn>

            {/* MidCTA #2 */}
            <FadeIn>
              <div className="py-4 px-6 rounded-2xl bg-gradient-to-r from-orange-500/10 to-primary-500/10 border border-orange-500/20">
                <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
                  <div>
                    <p className="font-semibold">Enquanto você lê isso, alguém acabou de tirar foto do almoço e já sabe exatamente o que comeu.</p>
                    <p className="text-sm text-[#8A8F98]">IA de nutrição + 11 módulos integrados. Tudo por menos de R$1/dia.</p>
                  </div>
                  <button
                    onClick={() => { lpTrack("mid_cta_2", "click"); handleCheckout("mid_cta_2"); }}
                    className="shrink-0 px-6 py-3 bg-primary-600 text-white font-semibold rounded-xl hover:bg-primary-700 transition-colors flex items-center gap-2"
                  >
                    Ver isso funcionando na pratica <ArrowRight size={16} />
                  </button>
                </div>
              </div>
            </FadeIn>

          </div>

          {/* Secondary features grid */}
          <FadeIn>
            <div className="mt-16 pt-12 border-t border-slate-700/40">
              <p className="text-center text-[#8A8F98] text-sm mb-8">E mais 6 módulos integrados, tudo opcional:</p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                {[
                  { icon: Calendar, color: "text-purple-400", bg: "bg-purple-500/10", title: "Nunca perca um compromisso", desc: "Sincroniza com Google Calendar. Crie eventos mandando áudio no WhatsApp." },
                  { icon: Dumbbell, color: "text-red-400", bg: "bg-red-500/10", title: "Treine com plano da IA", desc: "Planos personalizados, timer de descanso, e XP por treino completado." },
                  { icon: Castle, color: "text-primary-400", bg: "bg-primary-500/10", title: "Veja seu progresso ganhar forma", desc: "Quarto 3D que evolui com você. Personagens, itens e decorações desbloqueados por consistência." },
                  { icon: Timer, color: "text-cyan-400", bg: "bg-cyan-500/10", title: "Descubra pra onde seu tempo vai", desc: "Timer de trabalho vs descanso. No final do dia, saiba exatamente quanto produziu." },
                  { icon: CheckSquare, color: "text-blue-400", bg: "bg-blue-500/10", title: "Organize o que precisa fazer", desc: "Tarefas com prioridade, recorrência e drag-drop. Integradas ao timer e ao dia." },
                  { icon: Pill, color: "text-pink-400", bg: "bg-pink-500/10", title: "Nunca esqueça um remédio", desc: "Configure horários e a Lu te cobra no WhatsApp até você tomar." },
                ].map(({ icon: Icon, color, bg, title, desc }) => (
                  <div key={title} className={cn("p-4 rounded-xl border border-slate-700/60 hover:border-primary-500/20 transition-colors", bg.replace("/10", "/5"))}>
                    <div className={cn("w-9 h-9 rounded-lg flex items-center justify-center mb-3", bg)}>
                      <Icon size={18} className={color} />
                    </div>
                    <h4 className="font-semibold text-sm mb-1">{title}</h4>
                    <p className="text-xs text-[#8A8F98] leading-relaxed">{desc}</p>
                  </div>
                ))}
              </div>
            </div>
          </FadeIn>
        </div>
      </section>

      {/* ============================================================ */}
      {/*  LU DEMO — INTERACTIVE                                         */}
      {/* ============================================================ */}
      <section id="lu-demo" className="py-12 sm:py-20 px-6">
        <div className="max-w-3xl mx-auto">
          <FadeIn>
            <div className="text-center mb-10">
              <div className="inline-flex items-center gap-2 px-4 py-2 bg-[#FF2E9F]/10 border border-[#FF2E9F]/30 rounded-full text-[#FF2E9F] text-sm mb-6">
                <Mic size={16} />
                Demonstração real
              </div>
              <h2 className="text-2xl sm:text-3xl md:text-4xl font-bold mb-4">
                Experimente a Lu — ao vivo.
              </h2>
              <p className="text-[#8A8F98] text-lg max-w-xl mx-auto">
                Ative o microfone, diga <span className="text-white font-medium">"Lu, faça alguma coisa"</span> e ouça a resposta em voz. No app, ela acessa seus dados de verdade.
              </p>
            </div>
          </FadeIn>

          <FadeIn delay={100}>
            <LuDemo />
          </FadeIn>

          <FadeIn delay={200}>
            <div className="mt-10 text-center">
              <button
                onClick={() => document.getElementById("pricing")?.scrollIntoView({ behavior: "smooth" })}
                className="inline-flex items-center gap-2 px-6 py-3 bg-primary-600 text-white font-semibold rounded-xl hover:bg-primary-700 transition-colors shadow-lg shadow-primary-500/25 active:scale-[0.98]"
              >
                <Gift size={16} />
                Quero a Lu no meu WhatsApp
                <ArrowRight size={16} />
              </button>
              <p className="mt-2 text-xs text-[#8A8F98]">7 dias grátis — no app ela usa seus dados reais</p>
            </div>
          </FadeIn>
        </div>
      </section>


      {/* ============================================================ */}
      {/*  COMPARISON (merged consolidation + table)                    */}
      {/* ============================================================ */}
      <section id="compare" className="py-12 sm:py-20 px-6">
        <div className="max-w-6xl mx-auto">
          <FadeIn>
            <h2 className="text-2xl sm:text-3xl md:text-4xl font-bold text-center mb-4">
              1 sistema vs 7 apps que não se falam
            </h2>
            <p className="text-lg text-[#8A8F98] text-center mb-4 max-w-2xl mx-auto">
              O problema nao e o custo de cada app. E manter 7 ferramentas que nao compartilham contexto para organizar uma unica rotina.
            </p>
            <p className="text-sm text-[#8A8F98] text-center mb-12 max-w-2xl mx-auto">
              O custo real e <span className="text-white font-medium">cognitivo</span>: alternar entre apps, manter 7 senhas, 7 notificacoes diferentes, 7 interfaces que nao se falam. No Lumeon, um dado alimenta o outro automaticamente.
            </p>
          </FadeIn>

          {/* Price comparison */}
          <FadeIn>
            <div className="flex flex-col items-center gap-6 mb-12">
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 w-full max-w-4xl">
                {[
                  { label: "Habitica", price: "Grátis*", module: "Hábitos", icon: Target, color: "text-primary-400" },
                  { label: "Mobills", price: "~R$25/mês", module: "Finanças", icon: DollarSign, color: "text-green-400" },
                  { label: "MyFitnessPal", price: "~R$45/mês", module: "Nutrição", icon: Utensils, color: "text-orange-400" },
                  { label: "TickTick", price: "~R$30/mês", module: "Tarefas", icon: CheckSquare, color: "text-blue-400" },
                  { label: "Focus Timer", price: "~R$15/mês", module: "Produtividade", icon: Timer, color: "text-cyan-400" },
                  { label: "Google Calendar", price: "Grátis*", module: "Calendário", icon: Calendar, color: "text-purple-400" },
                ].map(({ label, price, module, icon: Icon, color }) => (
                  <div key={label} className="p-4 rounded-xl bg-surface-elevated/60 border border-slate-600/60 text-center opacity-60">
                    <Icon size={22} className={cn("mx-auto mb-2", color)} />
                    <p className="text-xs text-[#8A8F98] line-through decoration-red-400/60 mb-0.5">{label}</p>
                    <p className="text-[10px] text-red-400/70 mb-1">{price}</p>
                    <p className="text-sm font-medium">{module}</p>
                  </div>
                ))}
              </div>

              <div className="px-6 py-3 rounded-xl bg-red-500/10 border border-red-500/30 text-sm">
                <span className="text-red-400 font-semibold">Total fragmentado: ~R$115+/mês</span>
                <span className="text-[#8A8F98]"> · E nenhum deles se fala</span>
              </div>

              <div className="px-8 py-5 rounded-2xl bg-gradient-to-r from-primary-500/10 to-[#00E5FF]/10 border border-primary-500/30">
                <div className="flex items-center gap-3 mb-1">
                  <Image src="/logo-lumeon.png" alt="Lumeon" width={120} height={30} className="h-5 w-auto" />
                  <span className="text-primary-400 font-semibold">— A partir de R$19,90/mês</span>
                </div>
                <p className="text-xs text-[#8A8F98]">12 módulos integrados. Um dado alimenta o outro. Tudo num sistema só.</p>
              </div>
            </div>
          </FadeIn>

          {/* Comparison table — desktop */}
          <FadeIn>
            <div className="hidden md:block overflow-x-auto rounded-2xl border border-slate-700/60">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-surface-elevated">
                    <th className="text-left p-4 font-semibold text-[#8A8F98]">Funcionalidade</th>
                    <th className="p-4 font-semibold text-primary-300 bg-primary-500/15 text-base">Lumeon</th>
                    <th className="p-4 font-semibold text-[#8A8F98]">Habitica</th>
                    <th className="p-4 font-semibold text-[#8A8F98]">TickTick</th>
                    <th className="p-4 font-semibold text-[#8A8F98]">MyFitnessPal</th>
                    <th className="p-4 font-semibold text-[#8A8F98]">Notion</th>
                    <th className="p-4 font-semibold text-[#8A8F98]">Mobills</th>
                  </tr>
                </thead>
                <tbody>
                  {comparisonRows.map(({ feat, lumeon, habitica, ticktick, mfp, notion, mobills }, i) => (
                    <tr key={i} className={cn("border-t border-slate-700/40", i % 2 === 0 && "bg-surface-card/30")}>
                      <td className="p-4 font-medium">{feat}</td>
                      <td className="p-4 text-center bg-primary-500/[0.08]"><CellValue v={lumeon} highlight /></td>
                      <td className="p-4 text-center"><CellValue v={habitica} /></td>
                      <td className="p-4 text-center"><CellValue v={ticktick} /></td>
                      <td className="p-4 text-center"><CellValue v={mfp} /></td>
                      <td className="p-4 text-center"><CellValue v={notion} /></td>
                      <td className="p-4 text-center"><CellValue v={mobills} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </FadeIn>
        </div>
      </section>

      {/* ============================================================ */}
      {/*  GAMIFICAÇÃO + COMPOUND EFFECT (merged)                        */}
      {/* ============================================================ */}
      <section id="rewards" className="py-12 sm:py-20 px-6 relative overflow-hidden">
        <div className="relative z-10 max-w-5xl mx-auto">
          <FadeIn>
            <div className="text-center mb-10 sm:mb-16">
              <div className="inline-flex items-center gap-2 px-4 py-2 bg-yellow-500/10 border border-yellow-500/30 rounded-full text-yellow-400 text-sm mb-6">
                <Trophy size={16} />
                Diferencial exclusivo
              </div>
              <h2 className="text-2xl sm:text-3xl md:text-4xl font-bold mb-4">
                Seu progresso vira algo que você{" "}
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-yellow-400 to-orange-400">
                  pode ver e sentir.
                </span>
              </h2>
              <p className="text-lg text-[#8A8F98] max-w-2xl mx-auto">
                XP sobe, nível muda, quarto evolui. Não é decoração — é a prova visual de que você tá diferente de 30 dias atrás.
              </p>
            </div>
          </FadeIn>

          {/* Timeline: Day 1 → 90 */}
          <div className="relative mb-12">
            <div className="hidden md:block absolute top-8 left-[10%] right-[10%] h-0.5 bg-gradient-to-r from-primary-500/30 via-primary-400/50 to-primary-500/30" />
            <div className="md:hidden absolute left-8 top-0 bottom-0 w-0.5 bg-gradient-to-b from-primary-500/30 via-primary-400/50 to-primary-500/30" />
            <div className="grid md:grid-cols-4 gap-8 md:gap-4">
              {[
                { day: "Dia 1", title: "Seus primeiros XP", desc: "Criou 3 hábitos, fez check-in, registrou o almoço. Nível 1 desbloqueado. O Lumeon já tá aprendendo sua rotina.", color: "text-green-400", dot: "bg-green-400" },
                { day: "Dia 7", title: "Primeiro streak", desc: "7 dias seguidos. A Lu já sabe em que horário te mandar lembrete. Bônus de streak ativado.", color: "text-primary-400", dot: "bg-primary-400" },
                { day: "Dia 30", title: "Nível 5. Dados de verdade.", desc: "Gráficos mostram quais hábitos você manteve e quais abandonou. Você vê padrões que nunca percebeu.", color: "text-cyan-400", dot: "bg-cyan-400" },
                { day: "Dia 90", title: "Nível 15+. Outra pessoa.", desc: "Quarto decorado com suas conquistas. A Lu já sabe que você treina segunda e quarta, gasta mais em delivery na sexta. Sua rotina funciona — e você tem os dados pra provar.", color: "text-yellow-400", dot: "bg-yellow-400" },
              ].map(({ day, title, desc, color, dot }, i) => (
                <FadeIn key={i} delay={i * 80}>
                  <div className="relative flex md:flex-col items-start md:items-center md:text-center gap-4 md:gap-0 pl-16 md:pl-0">
                    <div className={cn("md:hidden absolute left-[22px] top-0 w-5 h-5 rounded-full shadow-lg", dot)} />
                    <div className={cn("hidden md:block w-5 h-5 rounded-full shadow-lg mb-6", dot)} />
                    <div>
                      <span className={cn("text-sm font-semibold", color)}>{day}</span>
                      <h3 className="text-lg font-semibold mt-1 mb-2">{title}</h3>
                      <p className="text-sm text-[#8A8F98]">{desc}</p>
                    </div>
                  </div>
                </FadeIn>
              ))}
            </div>
          </div>

          {/* Gamification rewards strip */}
          <FadeIn>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { emoji: "⚡", label: "XP & 30 Níveis", color: "border-yellow-500/20 bg-yellow-500/5" },
                { emoji: "🔥", label: "Streaks protegidos", color: "border-orange-500/20 bg-orange-500/5" },
                { emoji: "🏰", label: "Quarto 3D & Loja", color: "border-primary-500/20 bg-primary-500/5" },
                { emoji: "🪙", label: "Coins & Escudos", color: "border-cyan-500/20 bg-cyan-500/5" },
              ].map(({ emoji, label, color }) => (
                <div key={label} className={cn("p-4 rounded-xl border text-center transition-colors hover:brightness-110", color)}>
                  <span className="text-2xl mb-2 block">{emoji}</span>
                  <p className="font-semibold text-sm">{label}</p>
                </div>
              ))}
            </div>
          </FadeIn>

          <FadeIn delay={200}>
            <div className="mt-10 text-center">
              <button
                onClick={() => handleCheckout("compound_cta")}
                className={cn(
                  "inline-flex items-center justify-center font-semibold rounded-xl transition-all duration-200",
                  "focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500 active:scale-[0.98]",
                  "bg-surface-card text-white hover:bg-surface-elevated border border-primary-500/40 hover:border-primary-500/60",
                  "px-8 py-3.5 text-base"
                )}
              >
                <Rocket size={18} className="mr-2 text-primary-400" />
                Comece o Dia 1 hoje
              </button>
              <p className="text-xs text-[#8A8F98] mt-2">Preço de fundador — garanta antes que mude.</p>
            </div>
          </FadeIn>
        </div>
      </section>

      {/* ============================================================ */}
      {/*  SOCIAL PROOF — PLACEHOLDER                                   */}
      {/* ============================================================ */}
      <section id="proof" className="py-12 sm:py-20 px-6">
        <div className="max-w-6xl mx-auto">
          <FadeIn>
            <h2 className="text-2xl sm:text-3xl md:text-4xl font-bold text-center mb-4">
              Essas pessoas já mudaram a rotina delas
            </h2>
          </FadeIn>

          {/* Adoption metrics */}
          <FadeIn delay={50}>
            <AdoptionMetrics />
          </FadeIn>

          {/* Vídeos de depoimento — lado a lado no desktop */}
          <div className="grid lg:grid-cols-2 gap-6 mb-10 max-w-5xl mx-auto">
            <FadeIn>
              <div className="relative rounded-2xl overflow-hidden border border-primary-500/30 bg-surface-card shadow-xl shadow-primary-500/10">
                <video
                  src="/depoimento-gabriel.mp4"
                  controls
                  playsInline
                  preload="metadata"
                  poster="/thumbnails/depoimento-gabriel.jpg"
                  className="w-full"
                  style={{ display: "block" }}
                />
                <div className="px-5 py-4 border-t border-slate-700/40">
                  <div className="flex items-center justify-between mb-2">
                    <div>
                      <p className="text-sm font-semibold text-white">Gabriel</p>
                      <p className="text-[10px] text-[#8A8F98]">Empreendedor, 26 anos — SP</p>
                    </div>
                    <div className="flex gap-0.5">
                      {[1,2,3,4,5].map(s => <Star key={s} size={13} className="text-yellow-400 fill-yellow-400" />)}
                    </div>
                  </div>
                  <p className="text-xs text-[#8A8F98] italic leading-relaxed">&ldquo;Coloco meus compromissos na agenda apenas mandando audio no WhatsApp e ele sempre me avisa com antecedencia. Uso todo dia desde o primeiro.&rdquo;</p>
                </div>
              </div>
            </FadeIn>
            <FadeIn delay={80}>
              <div className="relative rounded-2xl overflow-hidden border border-primary-500/30 bg-surface-card shadow-xl shadow-primary-500/10">
                <video
                  src="/depoimento-jonas.mp4"
                  controls
                  playsInline
                  preload="metadata"
                  poster="/thumbnails/depoimento-jonas.jpg"
                  className="w-full"
                  style={{ display: "block" }}
                />
                <div className="px-5 py-4 border-t border-slate-700/40">
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <div>
                        <p className="text-sm font-semibold text-white">Jonas</p>
                        <p className="text-[10px] text-[#8A8F98]">Estudante de Engenharia, 23 anos — GO</p>
                      </div>
                      <div className="flex gap-0.5">
                        {[1,2,3,4,5].map(s => <Star key={s} size={13} className="text-yellow-400 fill-yellow-400" />)}
                      </div>
                    </div>
                    <p className="text-xs text-[#8A8F98] italic leading-relaxed">&ldquo;Demorava um dia inteiro para preencher as minhas planilhas do financeiro... Hoje o Lumeon faz tudo no automatico pra mim! Economizei 4h por semana.&rdquo;</p>
                  </div>
                </div>
              </div>
            </FadeIn>
          </div>

          {/* Screenshots de depoimentos WhatsApp */}
          <FadeIn delay={120}>
            <p className="text-center text-[#8A8F98] text-sm mb-6 mt-4">O que dizem no WhatsApp:</p>
            <div className="grid md:grid-cols-2 gap-6 max-w-4xl mx-auto">
              {[
                { src: "/testimonials/whatsapp-1.png", quote: "Até a agenda eu controlo pelo WhatsApp agora.", name: "Lucas M.", time: "Streak de 34 dias" },
                { src: "/testimonials/whatsapp-2.png", quote: "Finalmente tenho noção de onde meu dinheiro vai.", name: "Mariana S.", time: "Categoriza gastos há 2 meses" },
              ].map(({ src, quote, name, time }) => (
                <div key={name} className="rounded-2xl border border-slate-700/60 bg-surface-card overflow-hidden">
                  <div className="aspect-[9/16] max-h-[400px] bg-surface-elevated flex items-center justify-center overflow-hidden">
                    <Image src={src} alt={`Depoimento ${name}`} width={360} height={640} className="w-full h-full object-cover" unoptimized />
                  </div>
                  <div className="p-4">
                    <p className="text-sm text-white italic mb-2">&ldquo;{quote}&rdquo;</p>
                    <p className="text-xs text-[#8A8F98]">{name}{time ? ` · ${time}` : ""}</p>
                  </div>
                </div>
              ))}
            </div>
          </FadeIn>
        </div>
      </section>

      {/* ============================================================ */}
      {/*  PRICING — value stack + 3 cards + urgency                     */}
      {/* ============================================================ */}
      <section id="pricing" className="py-12 sm:py-20 px-6">
        <div className="max-w-6xl mx-auto">
          <FadeIn>
            <h2 className="text-2xl sm:text-3xl md:text-4xl font-bold text-center mb-3">
              12 apps numa assinatura só.{" "}
              <AnimatedGradientText>Por menos que o preço de um.</AnimatedGradientText>
            </h2>
            <p className="text-center text-[#8A8F98] mb-10 mt-2">
              Preço de fundador. Garantido enquanto sua assinatura estiver ativa.
            </p>
          </FadeIn>

          {/* Value Stack */}
          <FadeIn>
            <div className="max-w-3xl mx-auto mb-10 rounded-2xl border border-slate-700/60 bg-surface-card overflow-hidden">
              <div className="px-5 py-4 bg-surface-elevated border-b border-slate-700/40">
                <p className="font-semibold text-center">Tudo isso dentro do Lumeon:</p>
              </div>
              <div className="divide-y divide-slate-700/30">
                {[
                  { item: "Hábitos gamificados com XP, streaks e 30 níveis", price: "~R$25/mês", icon: Target, color: "text-primary-400" },
                  { item: "Finanças + Open Finance com IA categorizando gastos", price: "~R$25/mês", icon: DollarSign, color: "text-green-400" },
                  { item: "Nutrição com IA — foto, código de barras, rótulo, plano alimentar", price: "~R$35/mês", icon: Utensils, color: "text-orange-400" },
                  { item: "Tarefas com prioridade, subtarefas e recorrência", price: "~R$15/mês", icon: CheckSquare, color: "text-blue-400" },
                  { item: "Treinos com IA, biblioteca de exercícios e planos personalizados", price: "~R$20/mês", icon: Dumbbell, color: "text-red-400" },
                  { item: "WhatsApp bidirecional — comandos + notificações inteligentes", price: "Não existe", icon: MessageCircle, color: "text-green-400" },
                  { item: "Assistente de voz \"Lu\" com IA em tempo real", price: "Não existe", icon: Mic, color: "text-[#FF2E9F]" },
                  { item: "Dashboard customizável com 18+ widgets", price: "Incluso", icon: LayoutDashboard, color: "text-primary-400" },
                  { item: "Agenda integrada com Google Calendar", price: "Incluso", icon: Calendar, color: "text-purple-400" },
                  { item: "Pomodoro & Foco + Quarto 3D + Social", price: "Incluso", icon: Timer, color: "text-cyan-400" },
                ].map(({ item, price, icon: Icon, color }) => (
                  <div key={item} className="flex items-center gap-3 px-5 py-3">
                    <Icon size={16} className={cn("shrink-0", color)} />
                    <span className="flex-1 text-sm">{item}</span>
                    <span className="text-xs text-[#8A8F98] shrink-0 text-right w-24">{price}</span>
                  </div>
                ))}
              </div>
              <div className="px-5 py-4 bg-red-500/5 border-t border-red-500/20">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-red-400">Total se comprasse separado:</span>
                  <span className="text-lg font-bold text-red-400 line-through">+R$120/mês</span>
                </div>
              </div>
              <div className="px-5 py-4 bg-primary-500/5 border-t border-primary-500/20">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-primary-400">No Lumeon, tudo isso por:</span>
                  <span className="text-lg font-bold text-primary-400">A partir de R$19,90/mês</span>
                </div>
              </div>
            </div>
          </FadeIn>

          {/* 3 pricing cards */}
          <div className="grid md:grid-cols-3 gap-6 max-w-5xl mx-auto">
            {/* Monthly */}
            <FadeIn>
              <div className="rounded-2xl border border-slate-700/60 bg-surface-card p-6 relative flex flex-col h-full">
                <p className="text-xs text-[#8A8F98] font-medium mb-4">Sem compromisso</p>
                <h3 className="text-lg font-bold mb-3">Mensal</h3>
                <div className="flex items-baseline gap-2 mb-1">
                  <span className="text-3xl font-bold">R$29,90</span>
                  <span className="text-[#8A8F98] text-sm">/mês</span>
                </div>
                <div className="flex items-center gap-2 mt-1 mb-1">
                  <Gift size={14} className="text-primary-400" />
                  <p className="text-sm text-primary-400 font-medium">7 dias grátis inclusos</p>
                </div>
                <p className="text-xs text-[#8A8F98] mb-2">Cancele antes do 7o dia e paga R$0.</p>
                <p className="text-[10px] text-[#8A8F98] mb-6">Acesso completo a todos os 12 modulos.</p>

                <div className="mt-auto">
                  <button
                    onClick={() => handleCheckout("pricing_cta_monthly", "monthly")}
                    className={cn(
                      "w-full inline-flex items-center justify-center font-semibold rounded-xl transition-all duration-200",
                      "focus:outline-none focus:ring-2 focus:ring-offset-2 active:scale-[0.98]",
                      "px-6 py-3 text-sm",
                      "bg-primary-600 text-white hover:bg-primary-700 shadow-lg shadow-primary-500/25 focus:ring-primary-500"
                    )}
                  >
                    <Gift size={16} className="mr-2" />
                    Começar agora — grátis por 7 dias
                  </button>
                  <p className="text-center text-[10px] text-[#8A8F98] mt-2">Cancelamento em 2 cliques, sem falar com ninguém.</p>
                </div>
              </div>
            </FadeIn>

            {/* Quarterly — highlighted */}
            <FadeIn delay={80}>
              <div className="rounded-2xl border-2 border-primary-500/50 bg-surface-card p-6 relative flex flex-col h-full shadow-lg shadow-primary-500/10 animate-[pricingGlow_3s_ease-in-out_infinite]">
                <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-0.5 bg-green-500 text-white text-[10px] font-bold rounded-full whitespace-nowrap">Mais escolhido</div>
                <p className="text-xs text-[#8A8F98] font-medium mb-4">3 meses = hábito formado</p>
                <h3 className="text-lg font-bold mb-3">Trimestral</h3>
                <div className="flex items-baseline gap-2 mb-1">
                  <span className="text-3xl font-bold">R$24,90</span>
                  <span className="text-[#8A8F98] text-sm">/mês</span>
                  <span className="text-sm text-[#8A8F98] line-through">R$29,90</span>
                </div>
                <div className="flex items-center gap-2 mt-1 mb-1">
                  <span className="text-xs bg-green-500/20 text-green-400 px-2 py-0.5 rounded-full font-semibold">Economize R$14,80</span>
                </div>
                <p className="text-xs text-[#8A8F98] mb-4">R$74,90 a cada 3 meses · R$0,83/dia</p>
                <div className="p-2.5 rounded-lg bg-green-500/5 border border-green-500/20 mb-6">
                  <p className="text-xs text-green-400 text-center font-medium">14 dias de garantia incondicional — não gostou, devolvemos sem perguntas.</p>
                </div>

                <div className="mt-auto">
                  <button
                    onClick={() => handleCheckout("pricing_cta_quarterly", "quarterly")}
                    className={cn(
                      "w-full inline-flex items-center justify-center font-semibold rounded-xl transition-all duration-200",
                      "focus:outline-none focus:ring-2 focus:ring-offset-2 active:scale-[0.98]",
                      "px-6 py-3 text-sm",
                      "bg-primary-600 text-white hover:bg-primary-700 shadow-lg shadow-primary-500/25 focus:ring-primary-500"
                    )}
                  >
                    <ArrowRight size={16} className="mr-2" />
                    Começar agora
                  </button>
                  <p className="text-center text-[10px] text-[#8A8F98] mt-2">Reembolso em até 48h. Sem formulário.</p>
                </div>
              </div>
            </FadeIn>

            {/* Annual */}
            <FadeIn delay={160}>
              <div className="rounded-2xl border border-slate-700/60 bg-surface-card p-6 relative flex flex-col h-full">
                <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-0.5 bg-yellow-500 text-black text-[10px] font-bold rounded-full whitespace-nowrap">Melhor valor</div>
                <p className="text-xs text-[#8A8F98] font-medium mb-4">Pra quem não quer pensar nisso por 1 ano</p>
                <h3 className="text-lg font-bold mb-3">Anual</h3>
                <div className="flex items-baseline gap-2 mb-1">
                  <span className="text-3xl font-bold">R$19,90</span>
                  <span className="text-[#8A8F98] text-sm">/mês</span>
                </div>
                <div className="flex items-center gap-2 mt-1 mb-1">
                  <span className="text-xs bg-green-500/20 text-green-400 px-2 py-0.5 rounded-full font-semibold">4 meses grátis vs mensal</span>
                </div>
                <p className="text-xs text-[#8A8F98] mb-4">R$238,80/ano · R$0,66/dia</p>
                <div className="p-2.5 rounded-lg bg-green-500/5 border border-green-500/20 mb-6">
                  <p className="text-xs text-green-400 text-center font-medium">14 dias de garantia incondicional — não gostou, devolvemos sem perguntas.</p>
                </div>

                <div className="mt-auto">
                  <button
                    onClick={() => handleCheckout("pricing_cta_annual", "annual")}
                    className={cn(
                      "w-full inline-flex items-center justify-center font-semibold rounded-xl transition-all duration-200",
                      "focus:outline-none focus:ring-2 focus:ring-offset-2 active:scale-[0.98]",
                      "px-6 py-3 text-sm",
                      "bg-primary-600 text-white hover:bg-primary-700 shadow-lg shadow-primary-500/25 focus:ring-primary-500"
                    )}
                  >
                    <ArrowRight size={16} className="mr-2" />
                    Começar agora
                  </button>
                  <p className="text-center text-[10px] text-[#8A8F98] mt-2">Novos usuários vão pagar mais. Esse preço é só pra quem entra agora.</p>
                </div>
              </div>
            </FadeIn>
          </div>

          {/* Urgency — Founder Pricing */}
          <FadeIn delay={200}>
            <div className="max-w-3xl mx-auto mt-10 rounded-2xl border border-primary-500/30 bg-primary-500/5 p-6">
              <div className="flex items-start gap-4">
                <Lock size={22} className="text-primary-400 shrink-0 mt-0.5" />
                <div className="flex-1">
                  <h4 className="font-bold mb-2">Preço de fundador — só para os primeiros 200 assinantes.</h4>
                  <p className="text-sm text-[#8A8F98] leading-relaxed mb-4">
                    O Lumeon está em fase de lançamento. Quem assina agora trava o preço atual pra sempre — mesmo quando subir para novos usuários. Quando bater 200, o preço muda.
                  </p>
                  {/* Progress bar */}
                  <div className="flex items-center justify-between text-xs text-[#8A8F98] mb-2">
                    <span>130 de 200 vagas preenchidas</span>
                    <span className="text-primary-400 font-semibold">65%</span>
                  </div>
                  <div className="h-2 bg-slate-700 rounded-full overflow-hidden">
                    <div className="h-full bg-gradient-to-r from-primary-500 to-primary-400 rounded-full" style={{ width: "65%" }} />
                  </div>
                </div>
              </div>
            </div>
          </FadeIn>

          {/* Inline testimonial */}
          <FadeIn delay={250}>
            <p className="text-center text-sm text-[#8A8F98] italic mt-8 max-w-lg mx-auto">
              &ldquo;Já tentei Notion, Habitica, TickTick... Lumeon é o primeiro que uso todo dia.&rdquo; — Pedro R.
            </p>
          </FadeIn>

          {/* Trial steps block */}
          <FadeIn delay={300}>
            <TrialStepsBlock className="mt-10 max-w-3xl mx-auto" />
          </FadeIn>

          {/* Contact near pricing (checklist: easy to contact near pricing) */}
          <FadeIn delay={350}>
            <div className="mt-8 text-center">
              <p className="text-sm text-[#8A8F98]">
                Tem alguma duvida antes de comecar?{" "}
                <a href="https://wa.me/5511940887781?text=Oi%2C%20tenho%20uma%20d%C3%BAvida%20sobre%20o%20Lumeon" target="_blank" rel="noopener noreferrer" className="text-green-400 hover:text-green-300 underline underline-offset-2 font-medium">
                  Fale com a gente no WhatsApp
                </a>
                {" "}ou mande e-mail para{" "}
                <a href="mailto:tales@lumeonapp.com" className="text-primary-400 hover:text-primary-300 underline underline-offset-2 font-medium">
                  tales@lumeonapp.com
                </a>
              </p>
            </div>
          </FadeIn>
        </div>
      </section>

      {/* ============================================================ */}
      {/*  GUARANTEE — restructured                                      */}
      {/* ============================================================ */}
      <section className="py-12 px-6">
        <div className="max-w-2xl mx-auto">
          <FadeIn>
            <div className="rounded-2xl border border-green-500/30 bg-green-500/5 p-8">
              <div className="text-center mb-6">
                <div className="w-16 h-16 rounded-full bg-green-500/10 border border-green-500/30 flex items-center justify-center mx-auto mb-5">
                  <ShieldCheck size={32} className="text-green-400" />
                </div>
                <h3 className="text-xl font-bold">Não gostou? Devolvemos seu dinheiro. Sem drama.</h3>
              </div>

              {/* Block 1 — Monthly trial */}
              <div className="space-y-3 text-left max-w-lg mx-auto mb-5">
                <div className="p-4 rounded-xl bg-surface-card border border-slate-700/40">
                  <div className="flex items-center gap-2 mb-2">
                    <Gift size={16} className="text-primary-400 shrink-0" />
                    <p className="text-sm font-semibold">Plano Mensal — 7 dias grátis</p>
                  </div>
                  <p className="text-sm text-[#8A8F98] leading-relaxed">Seu cartão reserva o acesso completo. Durante 7 dias, zero cobrança. Cancele a qualquer momento antes do 7º dia e não paga nada.</p>
                  <p className="text-sm text-white font-medium mt-2">Para cancelar: Perfil &rarr; Configurações &rarr; Assinatura &rarr; Cancelar.</p>
                  <p className="text-xs text-[#8A8F98] mt-1">Feito em 2 cliques, sem precisar falar com suporte. Ou mande mensagem no WhatsApp: +55 11 94088-7781.</p>
                  <p className="text-xs text-primary-400 mt-2 font-medium">Por que fazemos isso? Porque quem usa o Lumeon por 7 dias não quer sair.</p>
                </div>

                {/* Block 2 — Quarterly/Annual */}
                <div className="p-4 rounded-xl bg-surface-card border border-slate-700/40">
                  <div className="flex items-center gap-2 mb-2">
                    <ShieldCheck size={16} className="text-green-400 shrink-0" />
                    <p className="text-sm font-semibold">Trimestral e Anual — 14 dias de garantia</p>
                  </div>
                  <p className="text-sm text-[#8A8F98] leading-relaxed">14 dias completos após a compra. Pediu reembolso até o 14º dia: devolvemos em 48h. Sem formulário, sem justificativa, sem burocracia.</p>
                </div>
              </div>

              <div className="flex items-center justify-center gap-6 text-sm text-[#8A8F98]">
                <span className="flex items-center gap-1.5"><BadgeCheck size={14} className="text-green-400" /> Reembolso em 48h</span>
                <span className="flex items-center gap-1.5"><BadgeCheck size={14} className="text-green-400" /> 2 cliques para cancelar</span>
              </div>

              {/* Block 3 — Security (separate) */}
              <div className="mt-5 pt-5 border-t border-green-500/20">
                <p className="text-xs text-[#8A8F98] text-center font-semibold uppercase tracking-wider mb-3">Segurança</p>
                <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-[#8A8F98]">
                  <span className="flex items-center gap-1.5"><Lock size={12} className="text-green-400" /> SSL/HTTPS</span>
                  <span className="flex items-center gap-1.5"><Shield size={12} className="text-green-400" /> Dados criptografados</span>
                  <span className="flex items-center gap-1.5"><KeyRound size={12} className="text-green-400" /> Pluggy read-only (Banco Central)</span>
                </div>
              </div>
            </div>
          </FadeIn>
        </div>
      </section>

      {/* ============================================================ */}
      {/*  FAQ — expanded                                               */}
      {/* ============================================================ */}
      <section id="faq" className="py-12 sm:py-20 px-6">
        <div className="max-w-3xl mx-auto">
          <FadeIn>
            <h2 className="text-2xl sm:text-3xl md:text-4xl font-bold text-center mb-12">Perguntas frequentes</h2>
          </FadeIn>

          <div className="space-y-3">
            {[
              {
                q: "Por que precisam do meu cartão para um trial gratuito?",
                a: "O cartão reserva seu acesso 100% completo ao Lumeon Pro — todas as features, sem limitação. Não cobramos nada nos primeiros 7 dias. Queremos que você teste o produto real, não uma versão demo recortada. Se cancelar antes do 7º dia: R$0. Se continuar: R$29,90/mês começa no 8º dia. Cancelamento em 2 cliques, sem falar com suporte."
              },
              {
                q: "Como cancelo exatamente? Preciso falar com alguém?",
                a: "Não precisa falar com ninguém. No app: Perfil → Configurações → Assinatura → Cancelar plano. Feito em 2 cliques. Após cancelar, seu acesso continua até o fim do período pago. Se cancelou no trial (antes do 7º dia): acesso encerra e você não paga nada."
              },
              {
                q: "Como funciona o trial de 7 dias?",
                a: "Você entra com o cartão no momento da assinatura do plano mensal. Mas não há cobrança nos primeiros 7 dias. Se cancelar antes, não paga nada. Se quiser continuar, a cobrança começa automaticamente no 8º dia. Para os planos trimestral e anual, a cobrança é imediata, mas você tem 14 dias de garantia para pedir reembolso."
              },
              {
                q: "Isso é só mais um app de produtividade?",
                a: "Não. Apps de produtividade resolvem um pedaço do problema. O Lumeon é um sistema integrado que conecta hábitos, finanças, nutrição, tarefas, treinos, calendário e produtividade num único lugar. Quando você registra uma refeição, isso alimenta seu dashboard. Quando completa um hábito, ganha XP que muda seu nível e seu quarto 3D. Tudo conversa entre si."
              },
              {
                q: "Preciso usar todos os módulos?",
                a: "Não. O Lumeon é modular. A maioria dos usuários começa com 2 módulos — hábitos + tarefas, ou hábitos + finanças. Em menos de 10 minutos você já está usando. O resto você adiciona no seu tempo. Nenhum módulo é obrigatório."
              },
              {
                q: "Eu já tentei me organizar antes e não funcionou.",
                a: "Exatamente por isso o Lumeon existe. Apps fragmentados exigem disciplina em 5 lugares diferentes. O Lumeon centraliza tudo e usa gamificação para que a consistência seja recompensada — não só cobrada. Streaks, XP, níveis e escudos criam um sistema que funciona com a sua psicologia, não contra ela."
              },
              {
                q: "Funciona sem conectar meu banco?",
                a: "Sim. Open Finance é opcional. Você pode usar o módulo de finanças só com lançamentos manuais, ou nem usar finanças por enquanto. O sistema funciona completo com os outros módulos independentemente."
              },
              {
                q: "Não confio em colocar meus dados financeiros.",
                a: "Seus dados são acessados via Pluggy, regulada pelo Banco Central. Conexão read-only — ninguém pode movimentar sua conta. Nenhuma senha bancária é armazenada. Mesma tecnologia usada por Nubank e XP. Criptografia em trânsito (HTTPS) e em repouso. Não vendemos nem compartilhamos dados."
              },
              {
                q: "Como funciona a IA de nutrição?",
                a: "4 formas: foto do prato, código de barras, foto do rótulo ou texto. A IA estima calorias, proteínas, carboidratos e gorduras em segundos. É uma estimativa útil para acompanhamento diário — não substitui orientação clínica, mas resolve o problema de registrar refeições sem pesagem ou tabelas."
              },
              {
                q: "Funciona no celular?",
                a: "Sim. O Lumeon funciona no navegador do celular com interface totalmente otimizada para mobile. Todas as funcionalidades disponíveis no desktop também funcionam no mobile. Os lembretes chegam via WhatsApp, então você nunca perde nada mesmo sem abrir o app."
              },
              {
                q: "Não quero mais uma fonte de notificação.",
                a: "As notificações do Lumeon via WhatsApp são totalmente configuráveis. Você escolhe quais receber, em quais horários, e pode desligar qualquer uma a qualquer momento. O sistema usa inteligência de timing — só notifica quando faz sentido, nos horários que você definiu. E se preferir não receber nenhuma, funciona perfeitamente sem elas."
              },
              {
                q: "Como falo com voces se tiver duvida?",
                a: "WhatsApp: +55 11 94088-7781 (mesmo numero da Lu). E-mail: tales@lumeonapp.com. Respondemos em horario comercial, geralmente em menos de 2 horas. Se preferir, use o botao verde no canto inferior direito desta pagina."
              },
              {
                q: "Nao quero obsessao com comida.",
                a: "O modulo de nutricao do Lumeon foi pensado para dar nocao, nao culpa. Voce nao precisa registrar todas as refeicoes, nao precisa pesar alimentos, e a IA nao moraliza escolhas. E uma ferramenta de clareza: te mostra um panorama geral para voce tomar decisoes melhores, no seu ritmo. Se um dia voce nao registrar nada, nao acontece nada."
              },
            ].map(({ q, a }, i) => (
              <FadeIn key={i} delay={i * 30}>
                <div className="rounded-xl border border-slate-700/60 bg-surface-card overflow-hidden">
                  <button onClick={() => faq.toggle(i)} className="w-full flex items-center justify-between p-5 text-left hover:bg-surface-elevated/50 transition-colors">
                    <span className="font-medium pr-4">{q}</span>
                    <ChevronDown size={20} className={cn("shrink-0 text-[#8A8F98] transition-transform duration-300", faq.openIndex === i && "rotate-180")} />
                  </button>
                  <div className={cn("overflow-hidden transition-all duration-300", faq.openIndex === i ? "max-h-[500px] opacity-100" : "max-h-0 opacity-0")}>
                    <p className="px-5 pb-5 text-[#8A8F98] leading-relaxed">{a}</p>
                  </div>
                </div>
              </FadeIn>
            ))}
          </div>
        </div>
      </section>

      {/* ============================================================ */}
      {/*  FINAL CTA                                                     */}
      {/* ============================================================ */}
      <section id="cta-final" className="py-16 sm:py-24 px-6 relative overflow-hidden">
        <div className="absolute top-[20%] left-[15%] w-1.5 h-1.5 rounded-full bg-primary-400/40 animate-[floatSlow_6s_ease-in-out_infinite] pointer-events-none" />
        <div className="absolute top-[30%] right-[20%] w-1 h-1 rounded-full bg-[#00E5FF]/30 animate-[floatSlow_8s_ease-in-out_infinite_1s] pointer-events-none" />
        <div className="absolute bottom-[25%] left-[25%] w-2 h-2 rounded-full bg-primary-400/20 animate-[floatSlow_7s_ease-in-out_infinite_2s] pointer-events-none" />

        <div className="relative z-10 max-w-3xl mx-auto text-center">
          <FadeIn>
            <p className="text-lg text-[#8A8F98] mb-6 max-w-2xl mx-auto">
              Você já tentou com post-it, planilha, 3 apps diferentes e pura força de vontade.
            </p>
            <h2 className="text-2xl sm:text-4xl md:text-5xl font-bold mb-4 max-w-3xl mx-auto">
              A diferença entre quem organiza a vida e quem fica tentando é ter algo que{" "}
              <AnimatedGradientText>não te deixa sumir.</AnimatedGradientText>
            </h2>
          </FadeIn>

          <FadeIn delay={100}>
            <button
              onClick={() => handleCheckout("final_cta")}
              className={cn(
                "inline-flex items-center justify-center font-semibold rounded-xl transition-all duration-200",
                "focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500 active:scale-[0.98]",
                "bg-primary-600 text-white hover:bg-primary-700 shadow-lg shadow-primary-500/25",
                "px-10 py-4 text-lg mt-6"
              )}
            >
              <ArrowRight size={20} className="mr-2" />
              Organizar minha vida agora
            </button>
            <p className="mt-3 text-sm text-[#8A8F98]">
              7 dias gratis no plano mensal. 14 dias de garantia nos demais. Cancele quando quiser.
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs sm:text-sm text-[#8A8F98]">
              <span className="flex items-center gap-1.5"><Check size={14} className="text-primary-400" /> 12 modulos num sistema so</span>
              <span className="flex items-center gap-1.5"><Check size={14} className="text-primary-400" /> WhatsApp que te puxa de volta</span>
              <span className="flex items-center gap-1.5"><Check size={14} className="text-primary-400" /> Preco de fundador travado</span>
            </div>
          </FadeIn>
        </div>
      </section>

      {/* ============================================================ */}
      {/*  EXIT-INTENT POPUP                                              */}
      {/* ============================================================ */}
      {showExitIntent && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" />
          <div className="relative max-w-md w-full rounded-2xl bg-surface-card border border-primary-500/30 p-8 shadow-2xl shadow-primary-500/20" onClick={(e) => e.stopPropagation()}>
            <button onClick={() => setShowExitIntent(false)} className="absolute top-4 right-4 text-[#8A8F98] hover:text-white transition-colors">
              <X size={20} />
            </button>
            <div className="text-center">
              <div className="w-14 h-14 rounded-full bg-primary-500/10 border border-primary-500/30 flex items-center justify-center mx-auto mb-4">
                <Gift size={28} className="text-primary-400" />
              </div>
              <h3 className="text-xl font-bold mb-2">Antes de ir...</h3>
              <p className="text-[#8A8F98] mb-4 leading-relaxed">
                Sua rotina merece 7 dias de teste. Sem cobranca, sem compromisso — cancele a qualquer momento antes do 7o dia.
              </p>
              <button
                onClick={() => { setShowExitIntent(false); handleCheckout("exit_intent_cta"); }}
                className="w-full px-6 py-3.5 bg-primary-600 text-white font-semibold rounded-xl hover:bg-primary-700 transition-colors shadow-lg shadow-primary-500/25 active:scale-[0.98] flex items-center justify-center gap-2"
              >
                <Gift size={18} />
                Testar 7 dias sem pagar nada
              </button>
              <p className="text-xs text-[#8A8F98] mt-3">Cartao necessario. Cancele antes do 7o dia = R$0.</p>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/*  FOOTER                                                        */}
      {/* ============================================================ */}
      <footer className="py-8 px-6 border-t border-slate-700/60 mb-20 lg:mb-0">
        <div className="max-w-6xl mx-auto flex flex-col items-center gap-4 md:flex-row md:justify-between">
          <Image src="/logo-lumeon.png" alt="Lumeon" width={160} height={48} className="h-7 w-auto opacity-60" />
          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-sm text-[#8A8F98]">
            <a href="#features" className="hover:text-white transition-colors">Como funciona</a>
            <a href="#pricing" className="hover:text-white transition-colors">Precos</a>
            <a href="#faq" className="hover:text-white transition-colors">FAQ</a>
            <a href="#lu-demo" className="hover:text-white transition-colors">Demo da Lu</a>
            <a href="/login" className="hover:text-white transition-colors">Entrar</a>
            <Link href="/privacidade" className="hover:text-white transition-colors">Privacidade</Link>
            <Link href="/termos" className="hover:text-white transition-colors">Termos</Link>
          </div>
          <p className="text-xs sm:text-sm text-[#8A8F98] flex items-center gap-1">
            2026 Lumeon · Feito com <Heart size={12} className="text-primary-400" /> no Brasil
          </p>
        </div>
      </footer>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  DATA                                                                */
/* ------------------------------------------------------------------ */
const comparisonRows = [
  { feat: "Hábitos gamificados",         lumeon: true,  habitica: true,     ticktick: "Básico", mfp: false,    notion: false,    mobills: false },
  { feat: "Finanças Open Finance",        lumeon: true,  habitica: false,    ticktick: false,    mfp: false,    notion: false,    mobills: "Básico" },
  { feat: "Nutrição com IA",             lumeon: true,  habitica: false,    ticktick: false,    mfp: "Básico", notion: false,    mobills: false },
  { feat: "Treinos personalizados",      lumeon: true,  habitica: false,    ticktick: false,    mfp: false,    notion: false,    mobills: false },
  { feat: "Ambiente virtual 3D",         lumeon: true,  habitica: "Básico", ticktick: false,    mfp: false,    notion: false,    mobills: false },
  { feat: "Assistente de voz",           lumeon: true,  habitica: false,    ticktick: false,    mfp: false,    notion: false,    mobills: false },
  { feat: "WhatsApp integrado",          lumeon: true,  habitica: false,    ticktick: false,    mfp: false,    notion: false,    mobills: false },
  { feat: "Tarefas + Subtarefas",        lumeon: true,  habitica: true,     ticktick: true,     mfp: false,    notion: true,     mobills: false },
  { feat: "Agenda unificada",            lumeon: true,  habitica: false,    ticktick: true,     mfp: false,    notion: "Básico", mobills: false },
  { feat: "Dashboard unificado",         lumeon: true,  habitica: false,    ticktick: false,    mfp: false,    notion: "Básico", mobills: false },
  { feat: "Tudo integrado num só app",   lumeon: true,  habitica: false,    ticktick: false,    mfp: false,    notion: false,    mobills: false },
];

function CellValue({ v, highlight }: { v: boolean | string; highlight?: boolean }) {
  if (v === true) return <Check size={18} className={cn("mx-auto", highlight ? "text-primary-400" : "text-green-400")} />;
  if (v === false) return <X size={18} className="mx-auto text-zinc-600" />;
  return <span className="text-yellow-400 text-xs font-medium">{v}</span>;
}
