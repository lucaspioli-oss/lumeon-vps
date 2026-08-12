"use client";

import type { LpPricing } from "@/lib/lp-pricing";
import { useState, useEffect, useCallback, useRef, useMemo, Component } from "react";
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
  Rocket,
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
  Ticket,
  Star,
  ShieldCheck,
  BadgeCheck,
  KeyRound,
  Dumbbell,
  Smartphone,
  MonitorSmartphone,
  GraduationCap,
  Coins,
  RotateCcw,
} from "lucide-react";
import { loadStripe } from "@stripe/stripe-js";
import { EmbeddedCheckoutProvider, EmbeddedCheckout } from "@stripe/react-stripe-js";
import { LpTracker, lpTrack, lpSetCheckoutOpen } from "@/components/lp/lp-tracker";
import { StudyMockup, FocusBlockerMockup } from "@/components/lp/lp-feature-mockups";
import { fbq, PLAN_PRICES } from "@/components/analytics/facebook-pixel";

// Stable reference — created once outside any component
const stripePromise = loadStripe(process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY!);

type PlanInterval = "monthly" | "quarterly" | "annual";

/* ------------------------------------------------------------------ */
/*  HOOKS                                                              */
/* ------------------------------------------------------------------ */
function useAccordion() {
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const toggle = useCallback(
    (i: number) => setOpenIndex((prev) => (prev === i ? null : i)),
    [],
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
      ([entry]) => { if (entry.isIntersecting) { setVisible(true); obs.disconnect(); } },
      { threshold },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [threshold]);
  return { ref, visible };
}

/* ------------------------------------------------------------------ */
/*  ANIMATED COUNTER                                                   */
/* ------------------------------------------------------------------ */
function AnimatedNumber({ target, duration = 2000, suffix = "" }: { target: number; duration?: number; suffix?: string }) {
  const [value, setValue] = useState(0);
  const ref = useRef<HTMLSpanElement>(null);
  const started = useRef(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const obs = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && !started.current) {
        started.current = true;
        const start = performance.now();
        const animate = (now: number) => {
          const elapsed = now - start;
          const progress = Math.min(elapsed / duration, 1);
          const eased = 1 - Math.pow(1 - progress, 3);
          setValue(Math.round(target * eased));
          if (progress < 1) requestAnimationFrame(animate);
        };
        requestAnimationFrame(animate);
      }
    }, { threshold: 0.5 });
    obs.observe(el);
    return () => obs.disconnect();
  }, [target, duration]);

  return <span ref={ref}>{value}{suffix}</span>;
}

/* ------------------------------------------------------------------ */
/*  FADE-IN — Web Animations API (direct DOM, zero CSS dependency)     */
/* ------------------------------------------------------------------ */
function FadeIn({ children, className, delay = 0 }: { children: React.ReactNode; className?: string; delay?: number }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    // Force initial hidden state on DOM directly
    el.style.opacity = "0";
    el.style.transform = "translateY(40px)";

    const obs = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          obs.disconnect();
          // Web Animations API — direct browser call, no CSS needed
          el.animate(
            [
              { opacity: 0, transform: "translateY(40px)" },
              { opacity: 1, transform: "translateY(0px)" },
            ],
            {
              duration: 1200,
              delay,
              easing: "cubic-bezier(0.22, 1, 0.36, 1)",
              fill: "forwards",
            },
          );
        }
      },
      { threshold: 0.01, rootMargin: "0px 0px -60px 0px" },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [delay]);

  // SSR: render hidden. Client useEffect takes over immediately.
  return (
    <div ref={ref} className={className} style={{ opacity: 0, transform: "translateY(40px)" }}>
      {children}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  ANIMATED GRADIENT TEXT                                              */
/* ------------------------------------------------------------------ */
function AnimatedGradientText({ children, className, speed }: { children: React.ReactNode; className?: string; speed?: number }) {
  const spanRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = spanRef.current;
    if (!el) return;
    // Auto-scale speed: shorter text = slower to avoid frantic look
    const textLen = el.textContent?.length || 20;
    const autoSpeed = textLen < 15 ? 1.5 : textLen < 25 ? 2.5 : 4;
    const pxPerFrame = speed ?? autoSpeed;
    let offset = 0;
    let animId: number;
    const animate = () => {
      offset += pxPerFrame;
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
        backgroundImage: "linear-gradient(90deg, #8B5CF6, #00E5FF, #FF2E9F, #FFD700, #8B5CF6, #00E5FF, #FF2E9F, #FFD700, #8B5CF6)",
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
/*  INTERACTIVE STARRY BACKGROUND — scroll velocity + inertia physics  */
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
    const resize = () => { W = window.innerWidth; H = window.innerHeight; canvas.width = W; canvas.height = H; };
    resize();
    window.addEventListener("resize", resize);

    // Scroll velocity tracking
    let lastScrollY = window.scrollY;
    let scrollVelocity = 0;   // current measured velocity
    let smoothVelocity = 0;   // smoothed with inertia (decays)
    let lastScrollTime = performance.now();

    const onScroll = () => {
      const now = performance.now();
      const dt = Math.max(now - lastScrollTime, 1);
      const dy = window.scrollY - lastScrollY;
      scrollVelocity = (dy / dt) * 16; // normalize to ~px per frame
      lastScrollY = window.scrollY;
      lastScrollTime = now;
    };
    window.addEventListener("scroll", onScroll, { passive: true });

    // Mobile: captura velocidade via touchmove
    let lastTouchY = 0;
    let lastTouchTime = 0;
    const onTouchMove = (e: TouchEvent) => {
      const now = performance.now();
      const touchY = e.touches[0].clientY;
      const dt = Math.max(now - lastTouchTime, 1);
      const dy = lastTouchY - touchY; // invertido: arrasta pra cima = scroll pra baixo
      scrollVelocity = (dy / dt) * 16;
      lastTouchY = touchY;
      lastTouchTime = now;
      lastScrollTime = now;
    };
    const onTouchStart = (e: TouchEvent) => {
      lastTouchY = e.touches[0].clientY;
      lastTouchTime = performance.now();
    };
    window.addEventListener("touchmove", onTouchMove, { passive: true });
    window.addEventListener("touchstart", onTouchStart, { passive: true });

    // Particle types
    interface Particle {
      x: number; y: number;
      vx: number; vy: number;
      size: number;
      baseOpacity: number;
      speed: number; phase: number;
      color: string;
      weight: number; // how much scroll affects this particle (mass inverse)
      drift: number;  // natural horizontal drift
    }

    const colors = ["#FFFFFF", "#FFFFFF", "#C4B5FD", "#8B5CF6", "#00E5FF", "#FF2E9F", "#FFD700"];
    const particles: Particle[] = [];
    const isMobile = window.innerWidth < 768;
    const particleCount = isMobile ? 55 : 120;
    for (let i = 0; i < particleCount; i++) {
      particles.push({
        x: Math.random() * W,
        y: Math.random() * H,
        vx: 0, vy: 0,
        size: 0.5 + Math.random() * 3,
        baseOpacity: 0.08 + Math.random() * 0.4,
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

      // Inertia: smooth velocity decays toward 0 but jumps when scrolling
      const isScrolling = (performance.now() - lastScrollTime) < 100;
      if (isScrolling) {
        smoothVelocity += (scrollVelocity - smoothVelocity) * 0.3;
      } else {
        smoothVelocity *= 0.96; // friction / inertia decay
        if (Math.abs(smoothVelocity) < 0.01) smoothVelocity = 0;
      }

      ctx.clearRect(0, 0, W, H);

      for (const p of particles) {
        // Scroll force pushes particles UP when scrolling down (parallax)
        // Reduced acceleration — gentler reaction to scroll
        const scrollForceY = -smoothVelocity * p.weight * 0.6;
        // Scroll also adds horizontal scatter based on particle phase
        const scrollForceX = smoothVelocity * Math.sin(p.phase) * p.weight * 0.2;

        // Apply forces to velocity (lower multiplier = less acceleration)
        p.vx += scrollForceX * 0.015;
        p.vy += scrollForceY * 0.015;

        // Natural gentle float
        p.vx += Math.sin(time * p.speed * 0.7 + p.phase) * 0.02 + p.drift * 0.02;
        p.vy += Math.cos(time * p.speed * 0.5 + p.phase * 1.3) * 0.015;

        // Friction (air resistance)
        p.vx *= 0.97;
        p.vy *= 0.97;

        // Clamp max velocity (lower = gentler movement)
        const maxV = 4;
        p.vx = Math.max(-maxV, Math.min(maxV, p.vx));
        p.vy = Math.max(-maxV, Math.min(maxV, p.vy));

        // Update position
        p.x += p.vx;
        p.y += p.vy;

        // Wrap around screen
        if (p.x < -10) p.x = W + 10;
        if (p.x > W + 10) p.x = -10;
        if (p.y < -10) p.y = H + 10;
        if (p.y > H + 10) p.y = -10;

        // Twinkle - faster when scroll is active
        const twinkleSpeed = 1 + Math.abs(smoothVelocity) * 0.3;
        const twinkle = 0.3 + 0.7 * Math.sin(time * p.speed * twinkleSpeed + p.phase);
        // Brightness boost when particles are moving fast
        const velocityMag = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
        const brightBoost = Math.min(velocityMag * 0.15, 0.4);

        const alpha = Math.min((p.baseOpacity + brightBoost) * twinkle, 1);

        // Draw particle with GPU-accelerated glow via shadowBlur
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

    // Pausa animação quando aba fica em background (evita salto brusco ao retornar)
    const onVisibility = () => {
      if (document.hidden) {
        cancelAnimationFrame(animId);
      } else {
        time = 0; // reset time para evitar salto
        smoothVelocity = 0;
        animId = requestAnimationFrame(animate);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener("resize", resize);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("touchstart", onTouchStart);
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
/*  PHONE MOCKUP                                                       */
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

function PhoneMockupImg({ src, alt, className }: { src: string; alt: string; className?: string }) {
  return (
    <PhoneMockup className={className}>
      <Image src={src} alt={alt} width={390} height={844} className="w-full h-auto" quality={90} />
    </PhoneMockup>
  );
}

function PhoneMockupVideo({ src, className }: { src: string; className?: string }) {
  return (
    <PhoneMockup className={className}>
      <video src={src} autoPlay loop muted playsInline className="w-full h-auto block" />
    </PhoneMockup>
  );
}

/* ------------------------------------------------------------------ */
/*  DESKTOP MOCKUP                                                     */
/* ------------------------------------------------------------------ */
function DesktopMockup({ src, alt, className }: { src: string; alt: string; className?: string }) {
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
      <Image src={src} alt={alt} width={1440} height={900} className="w-full h-auto block" quality={90} />
    </div>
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
      <video
        src={src}
        autoPlay
        loop
        muted
        playsInline
        className="w-full h-auto block"
      />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  MID-PAGE CTA                                                       */
/* ------------------------------------------------------------------ */
function MidCta({ text = "Começar agora", sub }: { text?: string; sub?: string }) {
  return (
    <div className="py-12 px-6">
      <div className="max-w-xl mx-auto text-center">
        <Link
          href="/cadastro"
          className={cn(
            "inline-flex items-center justify-center font-semibold rounded-xl transition-all duration-200",
            "focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500",
            "active:scale-[0.98]",
            "bg-primary-600 text-white hover:bg-primary-700 shadow-lg shadow-primary-500/25",
            "px-8 py-4 text-lg",
          )}
        >
          {text}
          <ChevronRight size={20} className="ml-2" />
        </Link>
        <p className="mt-3 text-sm text-[#8A8F98]">{sub || "Setup em 2 minutos. Cancele quando quiser."}</p>
      </div>
    </div>
  );
}

/* ================================================================== */
/*  LANDING CLIENT 12                                                  */
/* ------------------------------------------------------------------ */
/*  FETCH SECRET — iniciado ANTES do Stripe pedir, evita timeout      */
/* ------------------------------------------------------------------ */
function isMobile(): boolean {
  if (typeof window === "undefined") return false;
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || window.innerWidth < 768;
}

function getUtms(): Record<string, string> {
  try {
    const raw = document.cookie.match(/lumeon_attr=([^;]*)/)?.[1];
    if (raw) return JSON.parse(decodeURIComponent(raw)) ?? {};
  } catch {}
  return {};
}

// No mobile: redireciona para Stripe hosted checkout (mais confiável em Android)
async function redirectToHostedCheckout(plan: PlanInterval, trial?: boolean): Promise<void> {
  const utms = getUtms();
  const lpSessionId = typeof localStorage !== "undefined" ? (localStorage.getItem("lp_session_id") ?? undefined) : undefined;
  const fbp = document.cookie.match(/_fbp=([^;]*)/)?.[1];
  const fbc = document.cookie.match(/_fbc=([^;]*)/)?.[1];
  const res = await fetch("/api/stripe/embedded-checkout", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ plan, utms, lpSessionId, lpPage: "lp_a", hosted: true, ...(trial ? { trial: true } : {}), ...(fbp ? { fbp } : {}), ...(fbc ? { fbc } : {}) }),
  });
  if (!res.ok) throw new Error("Falha ao criar checkout");
  const data = await res.json();
  if (!data.url) throw new Error("URL ausente na resposta");
  // Pixel InitiateCheckout com eventID para dedup com CAPI
  if (data.sessionId) {
    fbq("track", "InitiateCheckout", { value: PLAN_PRICES[plan] ?? 29.9, currency: "BRL", content_name: `Lumeon Pro - ${plan}`, num_items: 1 }, { eventID: `initcheckout_${data.sessionId}` });
  }
  window.location.href = data.url;
}

function fetchSecretForPlan(plan: PlanInterval, email?: string, trial?: boolean): Promise<string> {
  console.log("[lp12-embedded] iniciando fetch do clientSecret, plan:", plan);
  const utms = getUtms();
  const lpSessionId = typeof localStorage !== "undefined" ? (localStorage.getItem("lp_session_id") ?? undefined) : undefined;
  return fetch("/api/stripe/embedded-checkout", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ plan, ...(email ? { email } : {}), utms, lpSessionId, lpPage: "lp_a", ...(trial ? { trial: true } : {}) }),
  }).then(async (res) => {
    console.log("[lp12-embedded] fetchClientSecret response status:", res.status);
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new Error(`Checkout session error: ${res.status} ${body}`);
    }
    const data = await res.json();
    if (!data.clientSecret) throw new Error("clientSecret ausente na resposta");
    console.log("[lp12-embedded] clientSecret recebido");
    return data.clientSecret as string;
  });
}

/* ------------------------------------------------------------------ */
/*  ERROR BOUNDARY — captura falhas de render do Embedded Checkout    */
/* ------------------------------------------------------------------ */
interface EBState { hasError: boolean }
class CheckoutErrorBoundary extends Component<{ children: React.ReactNode; onError: () => void }, EBState> {
  constructor(props: { children: React.ReactNode; onError: () => void }) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError(): EBState {
    return { hasError: true };
  }
  componentDidCatch(error: Error) {
    console.error("[lp12-embedded] ErrorBoundary caught render error:", error);
    this.props.onError();
  }
  render() {
    // se houve erro, o pai já mostrará o fallback
    if (this.state.hasError) return null;
    return this.props.children;
  }
}

/* ------------------------------------------------------------------ */
/*  CHECKOUT EMBED — provider + embed isolados                        */
/*  Recebe a promise já em voo — Stripe nunca espera, nunca timeouta  */
/* ------------------------------------------------------------------ */
function CheckoutEmbed({ plan, secretPromise, onError }: {
  plan: PlanInterval;
  secretPromise: Promise<string>;
  onError: () => void;
}) {
  useEffect(() => {
    console.log("[lp12-embedded] CheckoutEmbed mounted, plan:", plan);
    return () => console.log("[lp12-embedded] CheckoutEmbed unmounted, plan:", plan);
  }, [plan]);

  // fetchClientSecret retorna a promise já iniciada — resposta quase imediata
  const fetchClientSecret = useCallback(async (): Promise<string> => {
    console.log("[lp12-embedded] fetchClientSecret chamado pelo Stripe, plan:", plan);
    try {
      return await secretPromise;
    } catch (err) {
      console.error("[lp12-embedded] erro ao obter clientSecret:", err);
      onError();
      throw err;
    }
  }, [secretPromise, onError, plan]);

  const options = useMemo(() => {
    console.log("[lp12-embedded] options criado para plan:", plan);
    return { fetchClientSecret };
  }, [fetchClientSecret]);

  return (
    <EmbeddedCheckoutProvider stripe={stripePromise} options={options}>
      <EmbeddedCheckout />
    </EmbeddedCheckoutProvider>
  );
}

/* ------------------------------------------------------------------ */
/*  STRIPE INLINE CHECKOUT — wrapper com header, error e retry        */
/* ------------------------------------------------------------------ */
const PLAN_LABEL: Record<PlanInterval, string> = {
  monthly: "Mensal — R$29,90/mês",
  quarterly: "Trimestral — R$24,90/mês",
  annual: "Anual — R$19,90/mês",
};

function StripeInlineCheckout({ plan, initialSecretPromise, onClose }: {
  plan: PlanInterval;
  initialSecretPromise: Promise<string>;
  onClose: () => void;
}) {
  const [secretPromise, setSecretPromise] = useState<Promise<string>>(initialSecretPromise);
  const [hasError, setHasError] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);

  // Scroll suave ao montar — com delay para não disputar com o render do Stripe
  useEffect(() => {
    const timer = setTimeout(() => {
      containerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 150);
    return () => clearTimeout(timer);
  }, []); // [] = roda só uma vez após mount, sem criar re-render

  const handleError = useCallback(() => {
    console.error("[lp12-embedded] erro capturado, exibindo fallback");
    setHasError(true);
  }, []);

  const handleRetry = useCallback(() => {
    console.log("[lp12-embedded] retry — nova promise + remount CheckoutEmbed");
    setSecretPromise(fetchSecretForPlan(plan));
    setHasError(false);
    setRetryKey((k) => k + 1);
  }, [plan]);

  return (
    <div ref={containerRef} className="mt-8 max-w-lg mx-auto rounded-2xl border border-primary-500/30 bg-surface-card overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-6 py-4 border-b border-slate-700/60">
        <div>
          <h3 className="text-sm font-semibold text-white">Finalizar assinatura</h3>
          <p className="text-xs text-[#8A8F98] mt-0.5">{PLAN_LABEL[plan]}</p>
        </div>
        <button
          onClick={onClose}
          className="flex items-center gap-1.5 text-xs text-[#8A8F98] hover:text-white transition-colors px-3 py-1.5 rounded-lg hover:bg-slate-700/40"
        >
          <X size={14} />
          Cancelar
        </button>
      </div>

      {/* Fallback de erro */}
      {hasError && (
        <div className="p-10 text-center">
          <div className="w-12 h-12 rounded-full bg-red-500/10 border border-red-500/30 flex items-center justify-center mx-auto mb-4">
            <AlertTriangle size={24} className="text-red-400" />
          </div>
          <p className="text-white font-medium mb-1">Erro ao carregar o checkout</p>
          <p className="text-[#8A8F98] text-sm mb-6">Verifique sua conexão e tente novamente.</p>
          <div className="flex items-center justify-center gap-3">
            <button
              onClick={handleRetry}
              className="flex items-center gap-2 px-5 py-2.5 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700 transition-colors"
            >
              <RefreshCw size={14} />
              Tentar novamente
            </button>
            <button
              onClick={onClose}
              className="px-4 py-2.5 text-sm text-[#8A8F98] hover:text-white transition-colors"
            >
              Fechar
            </button>
          </div>
        </div>
      )}

      {/* Checkout embed — key={retryKey} garante remount limpo no retry */}
      {!hasError && (
        <CheckoutErrorBoundary key={retryKey} onError={handleError}>
          <CheckoutEmbed key={retryKey} plan={plan} secretPromise={secretPromise} onError={handleError} />
        </CheckoutErrorBoundary>
      )}
    </div>
  );
}

/* ================================================================== */
export function LandingClient2({ pricing }: { pricing?: LpPricing | null }) {
  const [showSticky, setShowSticky] = useState(false);
  const [billingCycle, setBillingCycle] = useState<PlanInterval>("monthly");
  // Plano congelado no momento do clique — desacopla do seletor visual
  const [selectedCheckoutPlan, setSelectedCheckoutPlan] = useState<PlanInterval | null>(null);
  // Promise iniciada no clique — chega pronta quando o Stripe pedir
  const pendingSecretRef = useRef<Promise<string> | null>(null);
  const [mobileSlide, setMobileSlide] = useState(0);
  const mobileScreens = [
    { src: "/screenshots/dashboard-mobile.png", label: "Dashboard" },
    { src: "/screenshots/month-mobile.png", label: "Hábitos" },
    { src: "/screenshots/finance-mobile.png", label: "Finanças" },
    { src: "/screenshots/meals-mobile.png", label: "Nutrição" },
    { src: "/screenshots/training-mobile.png", label: "Treino" },
    { src: "/screenshots/agenda-mobile.png", label: "Agenda" },
    { src: "/screenshots/room-mobile.png", label: "Quarto 3D" },
  ];

  // Auto-advance screenshots
  useEffect(() => {
    const timer = setInterval(() => {
      setMobileSlide((prev) => (prev + 1) % mobileScreens.length);
    }, 3000);
    return () => clearInterval(timer);
  }, [mobileScreens.length]);

  // FB Pixel: ViewContent ao carregar a landing (eventID sincronizado com CAPI via lp-tracker)
  useEffect(() => {
    const sid = typeof localStorage !== "undefined" ? localStorage.getItem("lp_session_id") : null;
    const eventID = `vc_${sid || "direct"}_${Date.now()}`;
    fbq("track", "ViewContent", {
      content_name: "Lumeon Landing Page",
      content_category: "SaaS",
      currency: "BRL",
    }, { eventID });
  }, []);

  // Abre o checkout diretamente — sem atrito
  const handleCheckout = useCallback((ctaId = "unknown") => {
    const plan = billingCycle;
    lpTrack("cta_click", { cta: ctaId, plan });
    console.log("[lp12-embedded] CTA clicado, plano congelado:", plan);

    lpSetCheckoutOpen(true);
    lpTrack("checkout_open", { plan });
    // Salva plano e tipo (trial/direto) para o evento correto no bem-vindo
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

  // Se o usuário trocar de plano com o checkout aberto, fecha o checkout
  const prevBillingRef = useRef(billingCycle);
  useEffect(() => {
    if (prevBillingRef.current !== billingCycle && selectedCheckoutPlan !== null) {
      console.log("[lp12-embedded] plano alterado com checkout aberto — fechando");
      pendingSecretRef.current = null;
      setSelectedCheckoutPlan(null);
    }
    prevBillingRef.current = billingCycle;
  }, [billingCycle, selectedCheckoutPlan]);

  useEffect(() => {
    const onScroll = () => {
      setShowSticky(window.scrollY > 600);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Marquee — JS-driven for reliability (CSS keyframes unreliable with SSR)
  const marqueeRef = useRef<HTMLDivElement>(null);
  const marqueeSpeed = useRef(0.5); // px per frame
  const marqueePaused = useRef(false);
  useEffect(() => {
    const el = marqueeRef.current;
    if (!el) return;
    let offset = 0;
    let animId: number;
    const animate = () => {
      if (!marqueePaused.current) {
        offset -= marqueeSpeed.current;
        const halfWidth = el.scrollWidth / 2;
        if (Math.abs(offset) >= halfWidth) offset = 0;
        el.style.transform = `translateX(${offset}px)`;
      }
      animId = requestAnimationFrame(animate);
    };
    animId = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(animId);
  }, []);

  /* Inject keyframes */
  useEffect(() => {
    const style = document.createElement("style");
    style.textContent = `
      @keyframes lumeonFadeInUp {
        from { opacity: 0; transform: translateY(40px); }
        to   { opacity: 1; transform: translateY(0px); }
      }
      @keyframes gradientShift {
        0% { background-position: 0% 50%; }
        100% { background-position: 300% 50%; }
      }
      @keyframes twinkle {
        0%, 100% { opacity: var(--star-min, 0.1); transform: scale(1); }
        50% { opacity: var(--star-max, 0.6); transform: scale(1.3); }
      }
      @keyframes pricingGlow {
        0%, 100% { box-shadow: 0 0 20px rgba(139, 92, 246, 0.1); }
        50% { box-shadow: 0 0 30px rgba(139, 92, 246, 0.25), 0 0 60px rgba(139, 92, 246, 0.1); }
      }
      @keyframes floatSlow {
        0%, 100% { transform: translateY(0px); }
        50% { transform: translateY(-12px); }
      }
      @keyframes marqueeScroll {
        0% { transform: translateX(0); }
        100% { transform: translateX(-50%); }
      }
      .scrollbar-hide::-webkit-scrollbar { display: none; }
      .scrollbar-hide { -ms-overflow-style: none; scrollbar-width: none; }
    `;
    document.head.appendChild(style);
    return () => { document.head.removeChild(style); };
  }, []);

  /* Testimonials — continuous infinite marquee */
  const testimonials = [
    { quote: "Pela primeira vez eu sinto que tenho controle da minha rotina. O XP vicia de um jeito saudável. Acordo querendo abrir o Lumeon.", name: "Lucas M.", avatar: "L", role: "Desenvolvedor", metric: "Streak de 45 dias" },
    { quote: "A integração com o banco é outro nível. Ver gastos + hábitos + nutrição no mesmo lugar mudou minha relação com dinheiro e saúde.", name: "Ana C.", avatar: "A", role: "Médica", metric: "R$1.200 economizados" },
    { quote: "Já tentei Notion, Habitica, TickTick, Todoist... nada grudou. Lumeon é o primeiro que uso todo dia há 2 meses. O quarto 3D é viciante.", name: "Pedro R.", avatar: "P", role: "Estudante", metric: "Nível 18" },
    { quote: "Consegui controlar minha alimentação pela primeira vez. A IA de nutrição é absurda — tiro foto e pronto.", name: "Marina S.", avatar: "M", role: "Designer", metric: "12kg perdidos" },
    { quote: "O Pomodoro integrado com tarefas mudou meu foco. Antes eu perdia horas, agora cada sessão conta.", name: "Rafael T.", avatar: "R", role: "Engenheiro", metric: "Streak de 60 dias" },
  ];
  // carouselPaused managed via marqueePaused ref (no re-render needed)

  const faq = useAccordion();

  return (
    <div className="min-h-screen text-[#EDEDED] overflow-x-hidden relative" style={{ scrollBehavior: "smooth" }}>

      {/* Analytics Tracker */}
      <LpTracker page="lp_a" />

      {/* Starry Background */}
      <StarryBackground />

      {/* Nav — login (visível em mobile e desktop) */}
      <div className="fixed top-4 right-4 sm:right-6 z-50 flex items-center">
        <a href="/login" className="text-xs text-[#8A8F98] hover:text-white transition-colors px-3.5 py-1.5 rounded-full border border-white/10 bg-[#0B0F1A]/70 backdrop-blur-md hover:bg-white/5">
          Já tenho conta
        </a>
      </div>




      {/* ============================================================ */}
      {/*  HERO — no dashboard mockup, just text + CTA + trust         */}
      {/* ============================================================ */}
      <section id="hero" className="relative min-h-screen flex flex-col items-center justify-center px-6 py-16">

        <div className="relative z-10 max-w-4xl mx-auto text-center">
          <FadeIn>
            <div className="inline-flex items-center gap-2 px-4 py-2 bg-primary-500/10 border border-primary-500/30 rounded-full text-primary-400 text-sm mb-8">
              <Sparkles size={16} />
              <span>O primeiro Life OS do Brasil</span>
              <span className="ml-1 px-2 py-0.5 bg-orange-500/20 text-orange-400 text-[10px] font-bold rounded-full">LANÇAMENTO</span>
            </div>
          </FadeIn>

          <FadeIn delay={100}>
            <h1 className="text-4xl sm:text-5xl md:text-7xl font-bold leading-tight mb-6">
              Sua vida não precisa de mais um app.
              <br />
              <AnimatedGradientText>
                Precisa de um sistema.
              </AnimatedGradientText>
            </h1>
          </FadeIn>

          <FadeIn delay={200}>
            <p className="text-lg sm:text-xl text-[#8A8F98] max-w-2xl mx-auto mb-4">
              Hábitos, finanças, nutrição, tarefas, produtividade e calendário —
              tudo num único lugar, com IA e gamificação que tornam
              impossível abandonar.
            </p>
          </FadeIn>

          <FadeIn delay={250}>
            <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 mb-6 text-xs sm:text-sm text-[#8A8F98]">
              <span className="flex items-center gap-1.5"><Check size={14} className="text-green-400" /> Cancele quando quiser</span>
              <span className="flex items-center gap-1.5"><Check size={14} className="text-green-400" /> Sem cobrança agora</span>
              <span className="flex items-center gap-1.5"><Check size={14} className="text-green-400" /> A partir de {pricing?.approx ? `${pricing.annualPerMonth}/mês` : "R$19,90/mês"}</span>
            </div>
          </FadeIn>

          <FadeIn delay={280}>
            <div className="inline-flex items-center gap-2 px-4 py-1.5 bg-green-500/15 border border-green-500/30 rounded-full text-green-400 text-sm font-semibold mb-6">
              <Gift size={15} />
              7 dias grátis — sem cobrança agora
            </div>
          </FadeIn>

          <FadeIn delay={300}>
            <a
              href="#pricing"
              onClick={() => lpTrack("cta_click", { cta: "hero_to_pricing" })}
              className={cn(
                "inline-flex items-center justify-center font-semibold rounded-xl transition-all duration-200",
                "focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-green-500",
                "active:scale-[0.98]",
                "bg-green-600 text-white hover:bg-green-700 shadow-lg shadow-green-500/25",
                "px-8 py-4 text-lg",
              )}
            >
              <Gift size={20} className="mr-2" />
              Começar 7 dias grátis
            </a>
          </FadeIn>
        </div>

        <FadeIn delay={700} className="relative z-10 mt-12">
          <div className="flex flex-col items-center gap-1 text-[#8A8F98]/50">
            <ChevronDown size={18} />
          </div>
        </FadeIn>
      </section>

      {/* ============================================================ */}
      {/*  PAIN AGITATION                                               */}
      {/* ============================================================ */}
      <section id="pain" className="py-12 sm:py-20 px-6 relative">
        <div className="relative z-10 max-w-4xl mx-auto">
          <FadeIn>
            <h2 className="text-2xl sm:text-3xl md:text-4xl font-bold text-center mb-8 sm:mb-16">
              Você conhece esse ciclo?
            </h2>
          </FadeIn>

          {/* Desktop: grid 4 colunas */}
          <div className="hidden sm:grid sm:grid-cols-4 gap-8 mb-16">
            {[
              { icon: Rocket, color: "text-green-400", bg: "bg-green-500/10", border: "border-green-500/30", title: "Segunda", desc: '"Agora vai! Baixei 3 apps, planilha pronta, motivação a mil."' },
              { icon: AlertTriangle, color: "text-yellow-400", bg: "bg-yellow-500/10", border: "border-yellow-500/30", title: "Quarta", desc: "Esqueceu do app de hábitos. Perdeu o streak. A planilha ficou desatualizada." },
              { icon: X, color: "text-red-400", bg: "bg-red-500/10", border: "border-red-500/30", title: "Sexta", desc: '"Não era pra mim." Desiste. Desinstala tudo. Volta pro caos.' },
              { icon: RefreshCw, color: "text-zinc-400", bg: "bg-zinc-500/10", border: "border-zinc-500/30", title: "Repeat...", desc: "Mês que vem recomeça. O problema nunca foi falta de vontade." },
            ].map(({ icon: Icon, color, bg, border, title, desc }, i) => (
              <FadeIn key={i} delay={i * 100}>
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
          <div className="sm:hidden relative mb-12">
            {/* Linha vertical conectando os itens */}
            <div className="absolute left-[27px] top-8 bottom-8 w-0.5 bg-gradient-to-b from-green-500/40 via-yellow-500/40 via-red-500/40 to-zinc-500/40" />
            <div className="space-y-0">
              {[
                { icon: Rocket, color: "text-green-400", bg: "bg-green-500/10", border: "border-green-500/30", dotColor: "bg-green-400", title: "Segunda", desc: '"Agora vai! Baixei 3 apps, planilha pronta, motivação a mil."' },
                { icon: AlertTriangle, color: "text-yellow-400", bg: "bg-yellow-500/10", border: "border-yellow-500/30", dotColor: "bg-yellow-400", title: "Quarta", desc: "Esqueceu do app de hábitos. Perdeu o streak. A planilha ficou desatualizada." },
                { icon: X, color: "text-red-400", bg: "bg-red-500/10", border: "border-red-500/30", dotColor: "bg-red-400", title: "Sexta", desc: '"Não era pra mim." Desiste. Desinstala tudo. Volta pro caos.' },
                { icon: RefreshCw, color: "text-zinc-400", bg: "bg-zinc-500/10", border: "border-zinc-500/30", dotColor: "bg-zinc-400", title: "Repeat...", desc: "Mês que vem recomeça. O problema nunca foi falta de vontade." },
              ].map(({ icon: Icon, color, bg, border, dotColor, title, desc }, i) => (
                <FadeIn key={i} delay={i * 80}>
                  <div className="flex items-start gap-4 py-4">
                    {/* Ícone com círculo */}
                    <div className={cn("relative z-10 w-14 h-14 rounded-full flex items-center justify-center border shrink-0", bg, border)}>
                      <Icon size={24} className={color} />
                    </div>
                    {/* Conteúdo */}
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
            <p className="text-center text-xl sm:text-2xl font-semibold max-w-2xl mx-auto">
              O problema nunca foi você. O problema é que{" "}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-primary-400 to-[#00E5FF]">ferramentas fragmentadas exigem disciplina sobre-humana.</span>
            </p>
          </FadeIn>
        </div>
      </section>

      {/* ============================================================ */}
      {/*  CONSOLIDATION + PRICE ANCHORING                              */}
      {/* ============================================================ */}
      <section id="consolidation" className="py-12 sm:py-20 px-6">
        <div className="max-w-6xl mx-auto text-center">
          <FadeIn>
            <h2 className="text-2xl sm:text-3xl md:text-4xl font-bold mb-4">
              Pare de alternar entre 7 apps que não conversam entre si.
            </h2>
            <p className="text-lg text-[#8A8F98] mb-12 max-w-2xl mx-auto">
              O Lumeon substitui todos eles num único sistema integrado.
            </p>
          </FadeIn>

          <FadeIn delay={100}>
            <div className="flex flex-col items-center gap-8">
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 w-full max-w-4xl">
                {[
                  { label: "Habitica", price: "Grátis*", module: "Hábitos", icon: Target, color: "text-primary-400" },
                  { label: "Mobills", price: "~R$25/mês", module: "Finanças", icon: DollarSign, color: "text-green-400" },
                  { label: "MyFitnessPal", price: "~R$45/mês", module: "Nutrição", icon: Utensils, color: "text-orange-400" },
                  { label: "TickTick", price: "~R$30/mês", module: "Tarefas", icon: CheckSquare, color: "text-blue-400" },
                  { label: "Focus Timer", price: "~R$15/mês", module: "Produtividade", icon: Timer, color: "text-cyan-400" },
                  { label: "Google Calendar", price: "Grátis*", module: "Calendário", icon: Calendar, color: "text-purple-400" },
                ].map(({ label, price, module, icon: Icon, color }) => (
                  <div key={label} className="relative p-4 rounded-xl bg-surface-elevated/60 border border-slate-600/60 text-center group hover:border-primary-500/40 hover:scale-105 transition-all duration-200">
                    <Icon size={22} className={cn("mx-auto mb-2", color)} />
                    <p className="text-xs text-[#8A8F98] line-through decoration-red-400/60 mb-0.5">{label}</p>
                    <p className="text-[10px] text-red-400/70 mb-1">{price}</p>
                    <p className="text-sm font-medium">{module}</p>
                  </div>
                ))}
              </div>

              <div className="flex flex-col items-center gap-2">
                <div className="w-px h-6 bg-gradient-to-b from-slate-700/60 to-primary-500/50" />
                <div className="px-6 py-3 rounded-xl bg-red-500/10 border border-red-500/30 text-sm">
                  <span className="text-red-400 font-semibold">Total separado: ~R$115+/mês</span>
                  <span className="text-[#8A8F98]"> (e nada conversa entre si)</span>
                </div>
                <div className="w-px h-6 bg-gradient-to-b from-primary-500/50 to-transparent" />
              </div>

              <div className="px-8 py-5 rounded-2xl bg-gradient-to-r from-primary-500/10 to-[#00E5FF]/10 border border-primary-500/30">
                <div className="flex items-center gap-3 mb-1">
                  <Image src="/logo-lumeon.png" alt="Lumeon" width={120} height={30} className="h-5 w-auto" />
                  <span className="text-primary-400 font-semibold">— A partir de {pricing?.approx ? `${pricing.annualPerMonth}/mês` : "R$19,90/mês"}</span>
                </div>
                <p className="text-xs text-[#8A8F98]">E tudo integrado. Um dado alimenta o outro.</p>
              </div>
            </div>
          </FadeIn>
        </div>
      </section>

      {/* ============================================================ */}
      {/*  PRODUCT SHOWCASE — alternating left/right (LP3 pattern)     */}
      {/* ============================================================ */}
      <section id="features" className="py-12 sm:py-20 px-6">
        <div className="max-w-6xl mx-auto">
          <FadeIn>
            <div className="text-center mb-10 sm:mb-16">
              <h2 className="text-2xl sm:text-3xl md:text-4xl font-bold mb-4">
                Tudo que você precisa.<br />
                <AnimatedGradientText>Num único lugar.</AnimatedGradientText>
              </h2>
            </div>
          </FadeIn>

          <div className="space-y-12 sm:space-y-24 lg:space-y-32">

            {/* -------- 1. Dashboard (desktop: img LEFT) -------- */}
            <FadeIn>
              <div className="flex flex-col lg:flex-row-reverse items-center gap-10">
                <div className="w-full lg:w-[45%]">
                  <div className="w-12 h-12 rounded-xl flex items-center justify-center mb-4 bg-primary-500/10">
                    <LayoutDashboard size={24} className="text-primary-400" />
                  </div>
                  <h3 className="text-2xl font-bold mb-3">Dashboard Inteligente</h3>
                  <p className="text-[#8A8F98] leading-relaxed mb-4">
                    Widgets customizáveis que você arrasta e organiza como quiser. Hábitos, finanças, nutrição, tarefas — tudo num único painel.
                  </p>
                  <div className="flex items-center gap-2 text-sm text-primary-400">
                    <Zap size={14} />
                    <span className="font-medium">Abre em menos de 1 segundo. Sincroniza em segundo plano.</span>
                  </div>
                </div>
                <div className="w-full lg:w-[55%] shrink-0">
                  <DesktopMockupVideo src="/screenshots/dashboard-desktop.mp4" />
                </div>
              </div>
            </FadeIn>

            {/* -------- 2. Hábitos (desktop: img RIGHT) -------- */}
            <FadeIn>
              <div className="flex flex-col lg:flex-row items-center gap-10">
                <div className="w-full lg:w-[45%]">
                  <div className="w-12 h-12 rounded-xl flex items-center justify-center mb-4 bg-primary-500/10">
                    <Target size={24} className="text-primary-400" />
                  </div>
                  <h3 className="text-2xl font-bold mb-3">Hábitos com Gamificação</h3>
                  <p className="text-[#8A8F98] leading-relaxed">
                    Sistema completo de XP, streaks e escudos. Cada hábito completado te aproxima do próximo nível. Streaks protegidos por escudos que você compra com moedas. 50 níveis para conquistar — de Iniciante a Lenda.
                  </p>
                </div>
                <div className="w-full lg:w-[55%] shrink-0">
                  <DesktopMockupVideo src="/screenshots/month-desktop.mp4" />
                </div>
              </div>
            </FadeIn>

            {/* -------- 3. Finanças (desktop: img LEFT) -------- */}
            <FadeIn>
              <div className="flex flex-col lg:flex-row-reverse items-center gap-10">
                <div className="w-full lg:w-[45%]">
                  <div className="w-12 h-12 rounded-xl flex items-center justify-center mb-4 bg-green-500/10">
                    <DollarSign size={24} className="text-green-400" />
                  </div>
                  <h3 className="text-2xl font-bold mb-3">Finanças com IA + Open Finance</h3>
                  <p className="text-[#8A8F98] leading-relaxed">
                    Conecte suas contas bancárias reais via Pluggy (regulada pelo Banco Central). A IA analisa seus gastos, identifica padrões e sugere otimizações. Transações manuais e automáticas lado a lado.
                  </p>
                </div>
                <div className="w-full lg:w-[55%] shrink-0">
                  <DesktopMockupVideo src="/screenshots/finance-desktop.mp4" />
                </div>
              </div>
            </FadeIn>

            {/* -------- 4. Nutrição (desktop: img RIGHT) -------- */}
            <FadeIn>
              <div className="flex flex-col lg:flex-row items-center gap-10">
                <div className="w-full lg:w-[45%]">
                  <div className="w-12 h-12 rounded-xl flex items-center justify-center mb-4 bg-orange-500/10">
                    <Utensils size={24} className="text-orange-400" />
                  </div>
                  <h3 className="text-2xl font-bold mb-3">Nutrição Inteligente</h3>
                  <p className="text-[#8A8F98] leading-relaxed">
                    Tire uma foto da refeição e a IA estima calorias e macros automaticamente. Escaneie códigos de barras, fotografe rótulos ou descreva por texto. A IA também gera planos alimentares completos e personalizados para seus objetivos — com controle de hidratação integrado.
                  </p>
                </div>
                <div className="w-full lg:w-[55%] shrink-0">
                  <DesktopMockupVideo src="/screenshots/meals-desktop.mp4" />
                </div>
              </div>
            </FadeIn>

            {/* -------- 5. Agenda (desktop: img LEFT) -------- */}
            <FadeIn>
              <div className="flex flex-col lg:flex-row-reverse items-center gap-10">
                <div className="w-full lg:w-[45%]">
                  <div className="w-12 h-12 rounded-xl flex items-center justify-center mb-4 bg-purple-500/10">
                    <Calendar size={24} className="text-purple-400" />
                  </div>
                  <h3 className="text-2xl font-bold mb-3">Agenda Unificada</h3>
                  <p className="text-[#8A8F98] leading-relaxed">
                    Sincronização bidirecional com o <strong className="text-zinc-200">Google Calendar e o calendário do iPhone (Apple)</strong>. Seus compromissos aparecem no mesmo lugar que seus hábitos e tarefas — com cores customizáveis, recorrência e categorias.
                  </p>
                </div>
                <div className="w-full lg:w-[55%] shrink-0">
                  <DesktopMockupVideo src="/screenshots/agenda-desktop.mp4" />
                </div>
              </div>
            </FadeIn>

            {/* -------- 6. Estudos (desktop: demo RIGHT) -------- */}
            <FadeIn>
              <div className="flex flex-col lg:flex-row items-center gap-10">
                <div className="w-full lg:w-[45%]">
                  <div className="w-12 h-12 rounded-xl flex items-center justify-center mb-4 bg-indigo-500/10">
                    <GraduationCap size={24} className="text-indigo-400" />
                  </div>
                  <h3 className="text-2xl font-bold mb-3">Estudos com revisão espaçada</h3>
                  <p className="text-[#8A8F98] leading-relaxed">
                    Monte seu plano por matérias e o Lumeon decide o que você estuda agora, montando seu ciclo sozinho. A cada sessão, as revisões (1 · 7 · 30 · 90 dias) são agendadas automaticamente — é isso que fixa o conteúdo de verdade.
                  </p>
                  <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm text-indigo-300/90">
                    <span className="flex items-center gap-1.5"><RotateCcw size={14} /> Revisão espaçada automática</span>
                    <span className="flex items-center gap-1.5"><Target size={14} /> Meta semanal + streak</span>
                    <span className="flex items-center gap-1.5"><GraduationCap size={14} /> Integra com o Moodle da faculdade</span>
                  </div>
                </div>
                <div className="w-full lg:w-[55%] shrink-0">
                  <StudyMockup lang="pt" />
                </div>
              </div>
            </FadeIn>

            {/* -------- 7. Treino (desktop: img LEFT) -------- */}
            <FadeIn>
              <div className="flex flex-col lg:flex-row-reverse items-center gap-10">
                <div className="w-full lg:w-[45%]">
                  <div className="w-12 h-12 rounded-xl flex items-center justify-center mb-4 bg-red-500/10">
                    <Dumbbell size={24} className="text-red-400" />
                  </div>
                  <h3 className="text-2xl font-bold mb-3">Treinos Personalizados</h3>
                  <p className="text-[#8A8F98] leading-relaxed">
                    Monte seus treinos ou use planos gerados pela IA. Acompanhe séries, repetições e carga em tempo real. Timer de descanso integrado, histórico de evolução e XP por exercício completado. Tudo conectado ao seu sistema de hábitos e gamificação.
                  </p>
                </div>
                <div className="w-full lg:w-[55%] shrink-0">
                  <DesktopMockupVideo src="/screenshots/training-desktop.mp4" />
                </div>
              </div>
            </FadeIn>

            {/* -------- 7.5 Quarto 3D + gamificação (compacto, secundário) -------- */}
            <FadeIn>
              <div className="rounded-2xl border border-slate-800 bg-surface-card/40 p-5 sm:p-6">
                <div className="flex flex-col sm:flex-row items-center gap-6">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-2 flex-wrap">
                      <Castle size={18} className="text-primary-400/80" />
                      <h3 className="text-lg font-semibold text-zinc-200">Gamificação + Quarto 3D</h3>
                      <span className="text-[10px] uppercase tracking-wide text-[#8A8F98] border border-slate-700 rounded-full px-2 py-0.5">opcional</span>
                    </div>
                    <p className="text-sm text-[#8A8F98] leading-relaxed">
                      Cada hábito, treino ou sessão de estudo vira XP e moedas. Use as moedas para decorar um quarto 3D que evolui com a sua consistência — e para destravar minutos do Modo Foco. É o empurrãozinho lúdico, sem nunca atrapalhar quem só quer organização.
                    </p>
                  </div>
                  <div className="w-full sm:w-[38%] shrink-0">
                    <DesktopMockupVideo src="/screenshots/room-desktop.mp4" />
                  </div>
                </div>
              </div>
            </FadeIn>

            {/* -------- 8. WhatsApp (desktop: img RIGHT) -------- */}
            <FadeIn>
              <div className="flex flex-col lg:flex-row items-center gap-10">
                <div className="w-full lg:w-[45%]">
                  <div className="w-12 h-12 rounded-xl flex items-center justify-center mb-4 bg-green-500/10">
                    <MessageCircle size={24} className="text-green-400" />
                  </div>
                  <h3 className="text-2xl font-bold mb-3">Seu copiloto no WhatsApp</h3>
                  <p className="text-[#8A8F98] leading-relaxed">
                    Lembretes personalizados onde você já está: check-in matinal, hábitos pendentes, remédios, streak em risco, resumo do dia. Não é spam — é o empurrão certo na hora certa.
                  </p>
                </div>
                <div className="w-full lg:w-[55%] shrink-0 flex justify-center">
                  <PhoneMockupVideo src="/screenshots/whatsapp-mobile.mp4" className="max-w-[200px] sm:max-w-[220px] lg:max-w-[240px]" />
                </div>
              </div>
            </FadeIn>

            {/* -------- 9. Voice Lu (desktop: img LEFT) -------- */}
            <FadeIn>
              <div className="flex flex-col lg:flex-row-reverse items-center gap-10">
                <div className="w-full lg:w-[45%]">
                  <div className="w-12 h-12 rounded-xl flex items-center justify-center mb-4 bg-[#FF2E9F]/10">
                    <Mic size={24} className="text-[#FF2E9F]" />
                  </div>
                  <h3 className="text-2xl font-bold mb-3">Lu — Sua assistente de voz</h3>
                  <p className="text-[#8A8F98] leading-relaxed">
                    Diga &ldquo;Lu&rdquo; e controle tudo por voz. Registre hábitos, crie tarefas e pergunte sobre seu dia — sem tocar na tela. Responde em áudio natural.
                  </p>
                </div>
                <div className="w-full lg:w-[55%] shrink-0">
                  <div className="relative max-w-sm mx-auto">
                    <div className="rounded-2xl border border-[#FF2E9F]/30 bg-surface-card p-8 text-center">
                      <div className="relative w-24 h-24 mx-auto mb-6">
                        <div className="absolute inset-0 rounded-full bg-[#FF2E9F]/10 animate-ping" style={{ animationDuration: "2s" }} />
                        <div className="absolute inset-2 rounded-full bg-[#FF2E9F]/15 animate-ping" style={{ animationDuration: "2s", animationDelay: "0.3s" }} />
                        <div className="relative w-24 h-24 rounded-full bg-[#FF2E9F]/20 border border-[#FF2E9F]/40 flex items-center justify-center">
                          <Mic size={32} className="text-[#FF2E9F]" />
                        </div>
                      </div>
                      <p className="text-lg font-semibold mb-2">&ldquo;Lu, como foi meu dia?&rdquo;</p>
                      <div className="mt-4 p-3 rounded-xl bg-surface-elevated text-sm text-[#8A8F98] text-left">
                        <p>&ldquo;Você completou 8 de 10 hábitos, gastou R$45 e consumiu 1.800 kcal. Streak: 19 dias!&rdquo;</p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </FadeIn>

          </div>
        </div>
      </section>

      {/* ============================================================ */}
      {/*  APP NATIVO iOS + MODO FOCO (bloqueador de apps)             */}
      {/* ============================================================ */}
      <section id="app-ios" className="py-12 sm:py-20 px-6">
        <div className="max-w-6xl mx-auto">
          <FadeIn>
            <div className="text-center mb-10 sm:mb-14">
              <div className="inline-flex items-center gap-2 px-4 py-2 bg-primary-500/10 border border-primary-500/30 rounded-full text-primary-300 text-sm mb-6">
                <ShieldCheck size={16} /> Novo • App nativo para iPhone
              </div>
              <h2 className="text-2xl sm:text-3xl md:text-4xl font-bold mb-4">
                Baixe o app e ative o <AnimatedGradientText>Modo Foco</AnimatedGradientText>.
              </h2>
              <p className="text-lg text-[#8A8F98] max-w-2xl mx-auto">
                No app para iPhone, o Lumeon bloqueia os apps que te distraem pelo tempo que você escolher. Você troca as moedas conquistadas sendo consistente por minutos de foco de verdade.
              </p>
            </div>
          </FadeIn>

          <FadeIn>
            <div className="flex flex-col lg:flex-row items-center gap-10 lg:gap-16">
              <div className="shrink-0">
                <FocusBlockerMockup lang="pt" className="w-[230px] sm:w-[260px]" />
              </div>
              <div className="space-y-5 flex-1">
                {[
                  { icon: Lock, color: "text-[#FF2E9F]", bg: "bg-[#FF2E9F]/10", title: "Bloqueia o que te distrai", desc: "Instagram, TikTok, YouTube e mais ficam inacessíveis durante a sessão de foco." },
                  { icon: Coins, color: "text-amber-400", bg: "bg-amber-500/10", title: "Foco que se conquista", desc: "Ganhe moedas completando hábitos e treinos. Troque por 15, 30 ou 60 minutos de bloqueio." },
                  { icon: Smartphone, color: "text-cyan-400", bg: "bg-cyan-500/10", title: "Nativo na App Store", desc: "App iOS dedicado, com notificações push e o Modo Foco — além de tudo que o Lumeon já faz." },
                  { icon: Zap, color: "text-primary-400", bg: "bg-primary-500/10", title: "Integrado ao seu sistema", desc: "O tempo focado entra no seu dashboard e na sua gamificação. Tudo conversa entre si." },
                ].map(({ icon: Icon, color, bg, title, desc }) => (
                  <div key={title} className="flex items-start gap-4">
                    <div className={cn("w-10 h-10 rounded-xl flex items-center justify-center shrink-0", bg)}>
                      <Icon size={20} className={color} />
                    </div>
                    <div>
                      <p className="font-semibold text-sm mb-1">{title}</p>
                      <p className="text-sm text-[#8A8F98]">{desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </FadeIn>
        </div>
      </section>

      {/* ============================================================ */}
      {/*  WORKS ON MOBILE — iPhone carousel                           */}
      {/* ============================================================ */}
      <section id="mobile" className="py-12 sm:py-20 px-6">
        <div className="max-w-5xl mx-auto">
          <FadeIn>
            <div className="text-center mb-12">
              <div className="inline-flex items-center gap-2 px-4 py-2 bg-cyan-500/10 border border-cyan-500/30 rounded-full text-cyan-400 text-sm mb-6">
                <Smartphone size={16} />
                100% responsivo
              </div>
              <h2 className="text-2xl sm:text-3xl md:text-4xl font-bold mb-4">
                Funciona no celular também.
              </h2>
              <p className="text-lg text-[#8A8F98] max-w-2xl mx-auto">
                Acesse pelo navegador do celular e adicione à tela inicial. Mesma experiência do desktop, otimizada para telas menores.
              </p>
            </div>
          </FadeIn>

          <FadeIn>
            <div className="flex flex-col sm:flex-row items-center gap-10 sm:gap-16">
              {/* iPhone mockup with sliding screenshots */}
              <div className="shrink-0">
                <PhoneMockup className="w-[240px] sm:w-[280px]">
                  <div className="relative overflow-hidden" style={{ aspectRatio: "390/844" }}>
                    {mobileScreens.map(({ src }, i) => (
                      <Image
                        key={src}
                        src={src}
                        alt=""
                        width={390}
                        height={844}
                        className="absolute inset-0 w-full h-full object-cover transition-opacity duration-700"
                        style={{ opacity: mobileSlide === i ? 1 : 0 }}
                        quality={90}
                      />
                    ))}
                  </div>
                </PhoneMockup>
                {/* Dots compactos + label atual */}
                <div className="mt-4 text-center">
                  <p className="text-sm font-medium text-white mb-3 h-5 transition-all duration-300">
                    {mobileScreens[mobileSlide]?.label}
                  </p>
                  <div className="flex items-center justify-center gap-2">
                    {mobileScreens.map(({ label }, i) => (
                      <button
                        key={label}
                        onClick={() => setMobileSlide(i)}
                        aria-label={label}
                        className={cn(
                          "rounded-full transition-all duration-300",
                          mobileSlide === i
                            ? "w-6 h-2 bg-primary-500"
                            : "w-2 h-2 bg-slate-600 hover:bg-slate-400",
                        )}
                      />
                    ))}
                  </div>
                </div>
              </div>

              {/* Benefits */}
              <div className="space-y-5">
                {[
                  { icon: Smartphone, color: "text-cyan-400", bg: "bg-cyan-500/10", title: "No navegador ou no app", desc: "Use direto pelo navegador e adicione à tela inicial — ou baixe o app nativo na App Store com o Modo Foco." },
                  { icon: MonitorSmartphone, color: "text-primary-400", bg: "bg-primary-500/10", title: "Sincroniza em tempo real", desc: "Comece no desktop, continue no celular. Tudo sincronizado automaticamente." },
                  { icon: Zap, color: "text-yellow-400", bg: "bg-yellow-500/10", title: "Leve e rápido", desc: "Sem downloads pesados. Carrega em segundos, funciona offline para ações rápidas." },
                  { icon: MessageCircle, color: "text-green-400", bg: "bg-green-500/10", title: "Notificações via WhatsApp", desc: "Não depende de push notification. Lembretes chegam direto no seu WhatsApp." },
                ].map(({ icon: Icon, color, bg, title, desc }) => (
                  <div key={title} className="flex items-start gap-4">
                    <div className={cn("w-10 h-10 rounded-xl flex items-center justify-center shrink-0", bg)}>
                      <Icon size={20} className={color} />
                    </div>
                    <div>
                      <p className="font-semibold text-sm mb-1">{title}</p>
                      <p className="text-sm text-[#8A8F98]">{desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </FadeIn>
        </div>
      </section>

      {/* ============================================================ */}
      {/*  COMPARISON TABLE                                             */}
      {/* ============================================================ */}
      <section id="compare" className="py-12 sm:py-20 px-6">
        <div className="max-w-6xl mx-auto">
          <FadeIn>
            <h2 className="text-2xl sm:text-3xl md:text-4xl font-bold text-center mb-4">
              Você pode continuar juntando peças.
            </h2>
            <p className="text-lg text-[#8A8F98] text-center mb-12">Ou usar o sistema completo.</p>
          </FadeIn>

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

          <div className="md:hidden space-y-3">
            {comparisonRows.map(({ feat, lumeon, habitica, ticktick, mfp, notion, mobills }, i) => (
              <FadeIn key={i} delay={i * 50}>
                <div className="rounded-xl border border-slate-700/60 bg-surface-card p-4">
                  <p className="font-medium mb-3">{feat}</p>
                  <div className="grid grid-cols-6 gap-1.5 text-center text-xs">
                    <div><p className="text-primary-400 font-semibold mb-1">Lumeon</p><CellValue v={lumeon} highlight /></div>
                    <div><p className="text-[#8A8F98] mb-1">Habitica</p><CellValue v={habitica} /></div>
                    <div><p className="text-[#8A8F98] mb-1">TickTick</p><CellValue v={ticktick} /></div>
                    <div><p className="text-[#8A8F98] mb-1">MFP</p><CellValue v={mfp} /></div>
                    <div><p className="text-[#8A8F98] mb-1">Notion</p><CellValue v={notion} /></div>
                    <div><p className="text-[#8A8F98] mb-1">Mobills</p><CellValue v={mobills} /></div>
                  </div>
                </div>
              </FadeIn>
            ))}
          </div>
        </div>
      </section>

      {/* ============================================================ */}
      {/*  GAMIFICATION (simplified)                                    */}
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
                Gamificação real.<br />
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-yellow-400 to-orange-400">
                  Troque suas coins por recompensas de verdade.
                </span>
              </h2>
              <p className="text-lg text-[#8A8F98] max-w-2xl mx-auto">
                Outros apps te dão XP que não serve pra nada. No Lumeon, suas moedas viram itens reais, vouchers e colecionáveis.
              </p>
            </div>
          </FadeIn>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 mb-6">
            {[
              { emoji: "👕", label: "Camisetas", gradient: "from-purple-500/15 to-pink-500/10" },
              { emoji: "☕", label: "Canecas", gradient: "from-amber-500/15 to-orange-500/10" },
              { emoji: "📓", label: "Cadernos", gradient: "from-blue-500/15 to-cyan-500/10" },
              { emoji: "🏆", label: "Troféus", gradient: "from-yellow-500/15 to-amber-500/10" },
              { emoji: "🎖️", label: "Medalhas", gradient: "from-green-500/15 to-emerald-500/10" },
              { emoji: "🖼️", label: "Pôsteres", gradient: "from-rose-500/15 to-red-500/10" },
            ].map(({ emoji, label, gradient }) => (
              <FadeIn key={label}>
                <div className={cn("flex flex-col items-center gap-3 p-5 rounded-2xl border border-yellow-500/20 hover:border-yellow-500/40 transition-colors bg-gradient-to-br", gradient)}>
                  <span className="text-3xl">{emoji}</span>
                  <span className="text-sm font-medium">{label}</span>
                </div>
              </FadeIn>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-12">
            <FadeIn>
              <div className="flex items-center gap-4 p-5 rounded-2xl bg-surface-card border border-green-500/20 hover:border-green-500/40 transition-colors">
                <div className="w-12 h-12 rounded-xl bg-green-500/10 flex items-center justify-center shrink-0"><Ticket size={24} className="text-green-400" /></div>
                <div>
                  <p className="font-semibold text-sm">Vouchers e cupons</p>
                  <p className="text-xs text-[#8A8F98]">Troque coins por descontos em parceiros, assinaturas e serviços</p>
                </div>
              </div>
            </FadeIn>
            <FadeIn delay={100}>
              <div className="flex items-center gap-4 p-5 rounded-2xl bg-surface-card border border-purple-500/20 hover:border-purple-500/40 transition-colors">
                <div className="w-12 h-12 rounded-xl bg-purple-500/10 flex items-center justify-center shrink-0"><Gift size={24} className="text-purple-400" /></div>
                <div>
                  <p className="font-semibold text-sm">Itens colecionáveis</p>
                  <p className="text-xs text-[#8A8F98]">Personagens, skins e decorações exclusivas com raridades limitadas</p>
                </div>
              </div>
            </FadeIn>
          </div>

          <FadeIn>
            <div className="text-center">
              <p className="text-[#8A8F98]">
                Sua consistência vira moedas. Moedas viram recompensas. Recompensas chegam na sua porta.
              </p>
            </div>
          </FadeIn>
        </div>
      </section>

      {/* ============================================================ */}
      {/*  COMPOUND EFFECT                                              */}
      {/* ============================================================ */}
      <section id="compound" className="py-12 sm:py-20 px-6 relative overflow-hidden">
        <div className="relative z-10 max-w-5xl mx-auto">
          <FadeIn>
            <h2 className="text-2xl sm:text-3xl md:text-4xl font-bold text-center mb-10 sm:mb-16">
              Quanto mais você usa, mais poderoso fica.
            </h2>
          </FadeIn>

          <div className="relative">
            <div className="hidden md:block absolute top-8 left-[10%] right-[10%] h-0.5 bg-gradient-to-r from-primary-500/30 via-primary-400/50 to-primary-500/30" />
            <div className="md:hidden absolute left-8 top-0 bottom-0 w-0.5 bg-gradient-to-b from-primary-500/30 via-primary-400/50 to-primary-500/30" />
            <div className="grid md:grid-cols-4 gap-8 md:gap-4">
              {[
                { day: "Dia 1", title: "Primeiros hábitos, primeiros XP", desc: "Cria hábitos, registra refeição, ganha XP. O jogo começou.", color: "text-green-400", dot: "bg-green-400", glow: "shadow-green-400/50" },
                { day: "Dia 7", title: "Streak de uma semana", desc: "Bônus de streak. A IA começa a identificar seus padrões.", color: "text-primary-400", dot: "bg-primary-400", glow: "shadow-primary-400/50" },
                { day: "Dia 30", title: "Dados reais, insights reais", desc: "Gráficos revelam tendências. Nível 5-6. Você vê progresso concreto.", color: "text-cyan-400", dot: "bg-cyan-400", glow: "shadow-cyan-400/50" },
                { day: "Dia 90", title: "Nível 15+, vida organizada", desc: "Quarto decorado. IA te conhece. Sua rotina funciona no automático.", color: "text-yellow-400", dot: "bg-yellow-400", glow: "shadow-yellow-400/50" },
              ].map(({ day, title, desc, color, dot, glow }, i) => (
                <FadeIn key={i} delay={i * 100}>
                  <div className="relative flex md:flex-col items-start md:items-center md:text-center gap-4 md:gap-0 pl-16 md:pl-0">
                    <div className={cn("md:hidden absolute left-[22px] top-0 w-5 h-5 rounded-full shadow-lg", dot, glow)} />
                    <div className={cn("hidden md:block w-5 h-5 rounded-full shadow-lg mb-6", dot, glow)} />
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
        </div>
      </section>

      {/* ============================================================ */}
      {/*  SOCIAL PROOF — Continuous infinite marquee                   */}
      {/* ============================================================ */}
      <section id="proof" className="py-12 sm:py-20">
        <div className="max-w-6xl mx-auto px-6">
          <FadeIn>
            <h2 className="text-2xl sm:text-3xl md:text-4xl font-bold text-center mb-4">
              Quem usa, não larga
            </h2>
            <p className="text-[#8A8F98] text-center mb-12">
              Não é exagero. É o que acontece quando o sistema funciona.
            </p>
          </FadeIn>
        </div>

        {/* Mobile: carousel arrastável — Desktop: marquee automático */}
        <div className="sm:hidden overflow-x-auto scrollbar-hide snap-x snap-mandatory flex gap-4 px-6 pb-2 -mx-0 touch-pan-x"
          style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}>
          {testimonials.map(({ quote, name, avatar, role, metric }, i) => (
            <div key={i} className="shrink-0 w-[82vw] snap-center p-6 rounded-2xl bg-surface-card border border-primary-500/20 flex flex-col">
              <div className="flex gap-0.5 mb-4">
                {[1,2,3,4,5].map((s) => <Star key={s} size={14} className="text-yellow-400 fill-yellow-400" />)}
              </div>
              <p className="text-[#8A8F98] italic mb-6 leading-relaxed flex-1">&ldquo;{quote}&rdquo;</p>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-primary-500/20 flex items-center justify-center text-sm font-semibold text-primary-400">{avatar}</div>
                  <div>
                    <span className="font-medium text-sm block">{name}</span>
                    <span className="text-[10px] text-[#8A8F98]">{role}</span>
                  </div>
                </div>
                <span className="text-xs text-primary-400 font-medium bg-primary-500/10 px-3 py-1 rounded-full">{metric}</span>
              </div>
            </div>
          ))}
        </div>

        {/* Desktop: marquee automático */}
        <div
          className="hidden sm:block overflow-hidden"
          onMouseEnter={() => { marqueePaused.current = true; }}
          onMouseLeave={() => { marqueePaused.current = false; }}
        >
          <div
            ref={marqueeRef}
            className="flex gap-6 w-max will-change-transform"
          >
            {[...testimonials, ...testimonials].map(({ quote, name, avatar, role, metric }, i) => (
              <div
                key={i}
                className="shrink-0 w-[400px] lg:w-[380px] p-6 rounded-2xl bg-surface-card border border-primary-500/20 hover:border-primary-500/40 transition-colors duration-300 flex flex-col"
              >
                <div className="flex gap-0.5 mb-4">
                  {[1,2,3,4,5].map((s) => <Star key={s} size={14} className="text-yellow-400 fill-yellow-400" />)}
                </div>
                <p className="text-[#8A8F98] italic mb-6 leading-relaxed flex-1">&ldquo;{quote}&rdquo;</p>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-primary-500/20 flex items-center justify-center text-sm font-semibold text-primary-400">{avatar}</div>
                    <div>
                      <span className="font-medium text-sm block">{name}</span>
                      <span className="text-[10px] text-[#8A8F98]">{role}</span>
                    </div>
                  </div>
                  <span className="text-xs text-primary-400 font-medium bg-primary-500/10 px-3 py-1 rounded-full">{metric}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ============================================================ */}
      {/*  PRICING                                                      */}
      {/* ============================================================ */}
      <section id="pricing" className="py-12 sm:py-20 px-6">
        <div className="max-w-5xl mx-auto">
          <FadeIn>
            <h2 className="text-2xl sm:text-3xl md:text-4xl font-bold text-center mb-4">
              Invista em você.<br />
              <AnimatedGradientText>
                Menos que um café por dia.
              </AnimatedGradientText>
            </h2>
          </FadeIn>

          {/* Billing cycle selector */}
          <FadeIn>
            <div className="flex items-center justify-center gap-2 mb-10 mt-10">
              {([
                { key: "monthly" as const, label: "Mensal", badge: "Mais acessível", badgeStyle: "bg-slate-500/80 text-white" },
                { key: "quarterly" as const, label: "Trimestral", badge: "Mais popular", badgeStyle: "bg-green-500 text-white" },
                { key: "annual" as const, label: "Anual", badge: "Melhor valor", badgeStyle: "bg-yellow-500 text-black" },
              ]).map(({ key, label, badge, badgeStyle }) => (
                <button
                  key={key}
                  onClick={() => { setBillingCycle(key); lpTrack("plan_select", { plan: key }); }}
                  className={cn(
                    "relative px-5 py-2.5 rounded-xl text-sm font-medium transition-all duration-200",
                    billingCycle === key
                      ? "bg-primary-600 text-white shadow-lg shadow-primary-500/25"
                      : "bg-surface-card text-[#8A8F98] hover:text-white border border-slate-700/60 hover:border-primary-500/40",
                  )}
                >
                  {label}
                  {/* Show badge when selected */}
                  {billingCycle === key && (
                    <span className={cn("absolute -top-2.5 left-1/2 -translate-x-1/2 px-2 py-0.5 text-[10px] font-bold rounded-full whitespace-nowrap", badgeStyle)}>{badge}</span>
                  )}
                  {/* "Mais popular" always visible on Trimestral even when not selected */}
                  {key === "quarterly" && billingCycle !== "quarterly" && (
                    <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 px-2 py-0.5 bg-green-500/80 text-white text-[10px] font-bold rounded-full whitespace-nowrap">Mais popular</span>
                  )}
                </button>
              ))}
            </div>
          </FadeIn>

          {pricing?.approx && (
            <p className="text-center text-sm text-[#8A8F98] mb-5 max-w-xl mx-auto">
              <span className="mr-1.5 text-base align-middle">{pricing.flag}</span>
              {pricing.notice}
            </p>
          )}
          {/* Pricing card */}
          <FadeIn delay={100}>
            <div className="max-w-lg mx-auto">
              <div className="rounded-2xl border-2 border-primary-500/50 bg-surface-card p-8 relative shadow-lg shadow-primary-500/10 animate-[pricingGlow_3s_ease-in-out_infinite]">
                <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-4 py-1 bg-primary-600 text-white text-xs font-semibold rounded-full flex items-center gap-1.5">
                  <Sparkles size={12} />
                  Preço de lançamento
                </div>

                <h3 className="text-xl font-bold mb-4">Lumeon Pro</h3>

                <div className="mb-8">
                  {billingCycle === "monthly" && (
                    <>
                      <div className="flex items-center gap-3 mb-3">
                        <Gift size={28} className="text-green-400 shrink-0" />
                        <div>
                          <p className="text-2xl font-bold text-green-400 leading-tight">7 dias grátis</p>
                          <p className="text-xs text-green-400/70">sem cobrança agora</p>
                        </div>
                      </div>
                      <div className="flex items-baseline gap-1.5 mt-1">
                        <span className="text-lg font-semibold text-[#8A8F98]">depois {pricing?.approx ? pricing.monthlyPerMonth : "R$29,90"}</span>
                        <span className="text-[#8A8F98] text-sm">/mês</span>
                      </div>
                      <p className="text-xs text-[#8A8F98]/60 mt-1">{pricing?.approx ? `${pricing.monthlyPerDay}/dia após o trial` : "R$0,99/dia após o trial"}</p>
                    </>
                  )}
                  {billingCycle === "quarterly" && (
                    <>
                      <div className="flex items-baseline gap-2">
                        <span className="text-4xl font-bold">{pricing?.approx ? pricing.quarterlyPerMonth : "R$24,90"}</span>
                        <span className="text-[#8A8F98]">/mês</span>
                        <span className="text-sm text-[#8A8F98] line-through">{pricing?.approx ? pricing.monthlyPerMonth : "R$29,90"}</span>
                      </div>
                      <div className="flex items-center gap-2 mt-1">
                        <span className="text-sm text-[#8A8F98]">{pricing?.approx ? `${pricing.quarterlyTotal} cobrado a cada 3 meses` : "R$74,90 cobrado a cada 3 meses"}</span>
                        <span className="text-xs bg-green-500/20 text-green-400 px-2 py-0.5 rounded-full font-semibold">Economize {pricing?.approx ? pricing.quarterlySavings : "R$14,80"}</span>
                      </div>
                      <p className="text-xs text-orange-400 mt-2">{pricing?.approx ? `${pricing.quarterlyPerDay}/dia` : "R$0,83/dia"}</p>
                    </>
                  )}
                  {billingCycle === "annual" && (
                    <>
                      <div className="flex items-baseline gap-2">
                        <span className="text-4xl font-bold">{pricing?.approx ? pricing.annualPerMonth : "R$19,90"}</span>
                        <span className="text-[#8A8F98]">/mês</span>
                        {pricing?.approx ? null : <span className="text-sm text-[#8A8F98] line-through">R$79,90</span>}
                      </div>
                      <div className="flex items-center gap-2 mt-1">
                        <span className="text-sm text-[#8A8F98]">{pricing?.approx ? `${pricing.annualTotal}/ano` : "R$238,80/ano"}</span>
                        <span className="text-xs bg-green-500/20 text-green-400 px-2 py-0.5 rounded-full font-semibold">75% de desconto</span>
                      </div>
                      <p className="text-xs text-orange-400 mt-2">{pricing?.approx ? `${pricing.annualPerDay}/dia` : "R$0,66/dia"}</p>
                    </>
                  )}
                </div>

                <button
                  onClick={() => handleCheckout("pricing_cta")}
                  className={cn(
                    "w-full inline-flex items-center justify-center font-semibold rounded-xl transition-all duration-200",
                    "focus:outline-none focus:ring-2 focus:ring-offset-2",
                    "active:scale-[0.98]",
                    "px-6 py-3.5 text-base",
                    billingCycle === "monthly"
                      ? "bg-green-600 text-white hover:bg-green-700 shadow-lg shadow-green-500/25 focus:ring-green-500"
                      : "bg-primary-600 text-white hover:bg-primary-700 shadow-lg shadow-primary-500/25 focus:ring-primary-500",
                  )}
                >
                  {billingCycle === "monthly" ? (
                    <><Gift size={17} className="mr-2" />Começar 7 dias grátis</>
                  ) : (
                    "Assinar agora"
                  )}
                </button>
                <p className="text-center text-xs text-[#8A8F98] mt-3">
                  {billingCycle === "monthly" ? (pricing?.approx ? `Sem cobrança agora. Depois ${pricing.monthlyPerMonth}/mês. Cancele quando quiser.` : "Sem cobrança agora. Depois R$29,90/mês. Cancele quando quiser.") : "Cancele quando quiser. Garantia de 7 dias."}
                </p>

                {/* Benefícios — funcionalidade resolve problema */}
                <div className="mt-6 pt-5 border-t border-slate-700/40 space-y-2.5">
                  {[
                    { icon: "🔥", benefit: "Sequência de hábitos diários", problem: "você vê '27 dias sem falhar' — aí não quer mais parar" },
                    { icon: "📸", benefit: "Foto do prato → macro na hora", problem: "IA estima calorias em segundos, sem pesagem nem tabela" },
                    { icon: "🏦", benefit: "Banco conectado via Open Finance", problem: "descobre onde o dinheiro some sem lançar nada manualmente" },
                    { icon: "✅", benefit: "Tarefas com prioridade real", problem: "você sabe o que fazer agora — não fica com 40 abas abertas" },
                    { icon: "📱", benefit: "Check-in e alertas no WhatsApp", problem: "o app te encontra, você não precisa lembrar de abrir" },
                    { icon: "🏆", benefit: "XP por hábito, refeição e água", problem: "cada escolha certa vira ponto — você sente o progresso todo dia" },
                    { icon: "🗓️", benefit: "Calendário + Google Calendar", problem: "sua agenda e seus hábitos no mesmo lugar, sem duplicar nada" },
                    { icon: "🍅", benefit: "Pomodoro e cronômetro de trabalho", problem: "você vê quanto tempo trabalhou de verdade hoje" },
                  ].map(({ icon, benefit, problem }) => (
                    <div key={benefit} className="flex items-start gap-2.5 text-xs">
                      <span className="text-base shrink-0 mt-0.5">{icon}</span>
                      <div>
                        <span className="text-white font-medium">{benefit}</span>
                        <span className="text-[#8A8F98]"> → {problem}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </FadeIn>

          {/* Checkout inline — montado apenas quando o usuário clicar no CTA */}
          {selectedCheckoutPlan && pendingSecretRef.current && (
            <StripeInlineCheckout
              key={selectedCheckoutPlan}
              plan={selectedCheckoutPlan}
              initialSecretPromise={pendingSecretRef.current}
              onClose={handleCloseCheckout}
            />
          )}
        </div>
      </section>

      {/* ============================================================ */}
      {/*  GUARANTEE                                                    */}
      {/* ============================================================ */}
      <section className="py-12 px-6">
        <div className="max-w-2xl mx-auto">
          <FadeIn>
            <div className="rounded-2xl border border-green-500/30 bg-green-500/5 p-8 text-center">
              <div className="w-16 h-16 rounded-full bg-green-500/10 border border-green-500/30 flex items-center justify-center mx-auto mb-5">
                <ShieldCheck size={32} className="text-green-400" />
              </div>
              <h3 className="text-xl font-bold mb-3">Garantia incondicional de 7 dias</h3>
              <p className="text-[#8A8F98] leading-relaxed max-w-lg mx-auto">
                Se dentro dos primeiros 7 dias você sentir que não mudou nada na sua rotina, devolvemos 100% do valor — sem perguntas, sem burocracia, sem letra miúda.
              </p>
              <div className="mt-4 flex items-center justify-center gap-4 text-sm text-[#8A8F98]">
                <span className="flex items-center gap-1.5"><BadgeCheck size={14} className="text-green-400" /> Reembolso em 48h</span>
                <span className="flex items-center gap-1.5"><BadgeCheck size={14} className="text-green-400" /> Zero burocracia</span>
              </div>
              <div className="mt-5 pt-4 border-t border-green-500/20 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-[#8A8F98]">
                <span className="flex items-center gap-1.5"><Lock size={12} className="text-green-400" /> SSL Seguro</span>
                <span className="flex items-center gap-1.5"><Shield size={12} className="text-green-400" /> Dados criptografados</span>
                <span className="flex items-center gap-1.5"><KeyRound size={12} className="text-green-400" /> Segurança bancária</span>
              </div>
            </div>
          </FadeIn>
        </div>
      </section>

      {/* ============================================================ */}
      {/*  FAQ (6 questions)                                            */}
      {/* ============================================================ */}
      <section id="faq" className="py-12 sm:py-20 px-6">
        <div className="max-w-3xl mx-auto">
          <FadeIn>
            <h2 className="text-2xl sm:text-3xl md:text-4xl font-bold text-center mb-12">Perguntas frequentes</h2>
          </FadeIn>

          <div className="space-y-3">
            {[
              { q: "Isso é só mais um app de produtividade?", a: "Não. Apps de produtividade resolvem um pedaço do problema. O Lumeon é um sistema integrado que conecta hábitos, finanças, nutrição, tarefas, calendário e produtividade num único lugar. Quando você registra uma refeição, isso alimenta seu dashboard. Quando completa um hábito, ganha XP que muda seu nível e seu quarto 3D. Tudo conversa entre si." },
              { q: "Eu já tentei me organizar antes e não funcionou.", a: "Exatamente por isso o Lumeon existe. Apps fragmentados exigem que você mantenha disciplina em 5 lugares diferentes. O Lumeon centraliza tudo e usa gamificação para que a consistência seja recompensada — não só cobrada. Streaks, XP, níveis e escudos criam um sistema que funciona com a sua psicologia, não contra ela." },
              { q: "Parece muita coisa. Não sei se vou usar tudo.", a: "E não precisa. O Lumeon é modular. Comece só com hábitos. Quando sentir confiança, adicione finanças. Depois nutrição. O dashboard se adapta ao que você usa. Nenhum módulo é obrigatório." },
              { q: "Não confio em colocar meus dados financeiros.", a: "Seus dados são acessados via Pluggy, regulada pelo Banco Central. Conexão read-only — ninguém pode movimentar sua conta. Nenhuma senha bancária é armazenada. Mesma tecnologia usada por Nubank e XP. Criptografia em trânsito (HTTPS) e em repouso. Não vendemos nem compartilhamos dados." },
              { q: "Como funciona a IA de nutrição?", a: "4 formas: foto do prato, código de barras, foto do rótulo ou texto. A IA estima calorias, proteínas, carboidratos e gorduras em segundos." },
              { q: "Funciona no celular?", a: "Sim! O Lumeon funciona perfeitamente no navegador do celular — é só adicionar à tela inicial e usar como um app. E também temos o app nativo para iPhone na App Store, com notificações push e o Modo Foco, que bloqueia os apps que te distraem. Todas as funcionalidades do desktop também funcionam no mobile, com interface otimizada. E os lembretes chegam via WhatsApp, então você nunca perde nada." },
              { q: "Posso cancelar a qualquer momento?", a: "Sim. Sem fidelidade. Cancele quando quiser. Garantia de 7 dias — devolvemos seu dinheiro sem perguntas." },
            ].map(({ q, a }, i) => (
              <FadeIn key={i} delay={i * 40}>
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
      {/*  MANIFESTO                                                    */}
      {/* ============================================================ */}
      <section id="manifesto" className="py-16 sm:py-24 px-6 relative overflow-hidden">
        <div className="relative z-10 max-w-2xl mx-auto text-center">
          <FadeIn>
            <Image src="/logo-lumeon.png" alt="Lumeon" width={600} height={122} className="h-10 w-auto mx-auto mb-12 opacity-60" />
          </FadeIn>
          <div className="space-y-5 sm:space-y-6 text-base sm:text-lg leading-relaxed text-[#8A8F98]">
            <FadeIn><p>Organização pessoal não deveria ser um fardo.</p></FadeIn>
            <FadeIn delay={100}><p>Não deveria exigir planilhas complexas, 7 apps abertos ou disciplina sobre-humana.</p></FadeIn>
            <FadeIn delay={200}><p>Quando você conecta todas as áreas da sua vida num único sistema inteligente, <span className="text-white">algo muda.</span></p></FadeIn>
            <FadeIn delay={300}><p>A consistência deixa de ser sacrifício e vira jogo. O progresso ganha forma — no seu dashboard, no seu nível, no seu quarto.</p></FadeIn>
            <FadeIn delay={400}><p>Construímos o Lumeon para quem já tentou dezenas de vezes e esbarrou na mesma parede: <span className="text-white">ferramentas que não conversam entre si.</span></p></FadeIn>
            <FadeIn delay={500}><p className="text-white font-semibold">Esse problema acabou.</p></FadeIn>
          </div>
          <FadeIn delay={600}>
            <p className="mt-12 text-2xl sm:text-3xl font-bold">
              <AnimatedGradientText>Bem-vindo ao Lumeon.</AnimatedGradientText>
            </p>
          </FadeIn>
        </div>
      </section>

      {/* ============================================================ */}
      {/*  FINAL CTA                                                    */}
      {/* ============================================================ */}
      <section id="cta-final" className="py-16 sm:py-24 px-6 relative overflow-hidden">

        {/* Floating particles */}
        <div className="absolute top-[20%] left-[15%] w-1.5 h-1.5 rounded-full bg-primary-400/40 animate-[floatSlow_6s_ease-in-out_infinite] pointer-events-none" />
        <div className="absolute top-[30%] right-[20%] w-1 h-1 rounded-full bg-[#00E5FF]/30 animate-[floatSlow_8s_ease-in-out_infinite_1s] pointer-events-none" />
        <div className="absolute bottom-[25%] left-[25%] w-2 h-2 rounded-full bg-primary-400/20 animate-[floatSlow_7s_ease-in-out_infinite_2s] pointer-events-none" />
        <div className="absolute bottom-[35%] right-[10%] w-1 h-1 rounded-full bg-[#FF2E9F]/25 animate-[floatSlow_5s_ease-in-out_infinite_0.5s] pointer-events-none" />

        <div className="relative z-10 max-w-3xl mx-auto text-center">
          <FadeIn>
            <h2 className="text-2xl sm:text-4xl md:text-6xl font-bold mb-4">
              Sua vida não vai se organizar sozinha.
            </h2>
            <p className="text-lg sm:text-xl text-[#8A8F98] mb-10">
              Mas também não precisa ser tão difícil.
            </p>
          </FadeIn>

          <FadeIn delay={150}>
            <div className="inline-flex items-center gap-2 px-4 py-1.5 bg-green-500/15 border border-green-500/30 rounded-full text-green-400 text-sm font-semibold mb-6">
              <Gift size={15} />
              7 dias grátis — sem cobrança agora
            </div>
          </FadeIn>

          <FadeIn delay={200}>
            <button
              onClick={() => { lpTrack("cta_click", { cta: "cta_final_to_pricing" }); document.getElementById("pricing")?.scrollIntoView({ behavior: "smooth" }); }}
              className={cn(
                "inline-flex items-center justify-center font-semibold rounded-xl transition-all duration-200",
                "focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-green-500",
                "active:scale-[0.98]",
                "bg-green-600 text-white hover:bg-green-700 shadow-lg shadow-green-500/25",
                "px-10 py-4 text-lg",
              )}
            >
              <Gift size={20} className="mr-2" />
              Começar 7 dias grátis
            </button>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs sm:text-sm text-[#8A8F98]">
              <span className="flex items-center gap-1.5"><Check size={14} className="text-green-400" /> Sem cobrança agora</span>
              <span className="flex items-center gap-1.5"><Check size={14} className="text-green-400" /> Cancele quando quiser</span>
              <span className="flex items-center gap-1.5"><Check size={14} className="text-green-400" /> 2 min setup</span>
            </div>
          </FadeIn>
        </div>
      </section>

      {/* ============================================================ */}
      {/*  FOOTER                                                       */}
      {/* ============================================================ */}
      <footer className="py-8 px-6 border-t border-slate-700/60 mb-20 lg:mb-0">
        <div className="max-w-6xl mx-auto flex flex-col items-center gap-4 md:flex-row md:justify-between">
          <Image src="/logo-lumeon.png" alt="Lumeon" width={160} height={48} className="h-7 w-auto opacity-60" />
          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-sm text-[#8A8F98]">
            <a href="#features" className="hover:text-white transition-colors">Como funciona</a>
            <a href="#pricing" className="hover:text-white transition-colors">Preços</a>
            <a href="#faq" className="hover:text-white transition-colors">FAQ</a>
            <Link href="/privacidade" className="hover:text-white transition-colors">Privacidade</Link>
            <Link href="/termos" className="hover:text-white transition-colors">Termos</Link>
            <Link href="/suporte" className="hover:text-white transition-colors">Suporte</Link>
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
/*  DATA                                                               */
/* ------------------------------------------------------------------ */
const comparisonRows = [
  { feat: "Hábitos gamificados",         lumeon: true,  habitica: true,     ticktick: "Básico", mfp: false,    notion: false,    mobills: false },
  { feat: "Recompensas reais (físicas)", lumeon: true,  habitica: false,    ticktick: false,    mfp: false,    notion: false,    mobills: false },
  { feat: "Ambiente virtual 3D",         lumeon: true,  habitica: "Básico", ticktick: false,    mfp: false,    notion: false,    mobills: false },
  { feat: "Finanças Open Finance",       lumeon: true,  habitica: false,    ticktick: false,    mfp: false,    notion: false,    mobills: "Básico" },
  { feat: "Nutrição com IA",             lumeon: true,  habitica: false,    ticktick: false,    mfp: "Básico", notion: false,    mobills: false },
  { feat: "Treinos personalizados",      lumeon: true,  habitica: false,    ticktick: false,    mfp: false,    notion: false,    mobills: false },
  { feat: "Tarefas + Subtarefas",        lumeon: true,  habitica: true,     ticktick: true,     mfp: false,    notion: true,     mobills: false },
  { feat: "Agenda unificada",            lumeon: true,  habitica: false,    ticktick: true,     mfp: false,    notion: "Básico", mobills: false },
  { feat: "Assistente de voz",           lumeon: true,  habitica: false,    ticktick: false,    mfp: false,    notion: false,    mobills: false },
  { feat: "WhatsApp integrado",          lumeon: true,  habitica: false,    ticktick: false,    mfp: false,    notion: false,    mobills: false },
  { feat: "Dashboard unificado",         lumeon: true,  habitica: false,    ticktick: false,    mfp: false,    notion: "Básico", mobills: false },
  { feat: "Tudo integrado num só app",   lumeon: true,  habitica: false,    ticktick: false,    mfp: false,    notion: false,    mobills: false },
];

function CellValue({ v, highlight }: { v: boolean | string; highlight?: boolean }) {
  if (v === true) return <Check size={18} className={cn("mx-auto", highlight ? "text-primary-400" : "text-green-400")} />;
  if (v === false) return <X size={18} className="mx-auto text-zinc-600" />;
  return <span className="text-yellow-400 text-xs font-medium">{v}</span>;
}
