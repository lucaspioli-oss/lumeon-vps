"use client";

import type { LpPricing } from "@/lib/lp-pricing";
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
  Clock,
  TrendingUp,
  Settings,
  Droplets,
  Smartphone,
  MonitorSmartphone,
  GraduationCap,
  Coins,
  RotateCcw,
} from "lucide-react";
import { StudyMockup, FocusBlockerMockup } from "@/components/lp/lp-feature-mockups";
import { loadStripe } from "@stripe/stripe-js";
import {
  EmbeddedCheckoutProvider,
  EmbeddedCheckout,
} from "@stripe/react-stripe-js";
import { LpTracker, lpTrack, lpSetCheckoutOpen } from "@/components/lp/lp-tracker";
import { fbq } from "@/components/analytics/facebook-pixel";

const stripePromise = loadStripe(process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY!);
const PLAN_PRICES_USD: Record<string, number> = { monthly: 5.99, quarterly: 14.99, annual: 47.99 };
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
/*  FADE IN — shared IntersectionObserver (singleton)                   */
/* ------------------------------------------------------------------ */
const fadeCallbacks = new WeakMap<Element, () => void>();
let fadeObserver: IntersectionObserver | null = null;
function getFadeObserver(): IntersectionObserver | null {
  if (typeof window === "undefined") return null;
  if (!fadeObserver) {
    fadeObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const cb = fadeCallbacks.get(entry.target);
            if (cb) {
              fadeCallbacks.delete(entry.target);
              fadeObserver!.unobserve(entry.target);
              cb();
            }
          }
        }
      },
      { threshold: 0.01, rootMargin: "0px 0px -50px 0px" }
    );
  }
  return fadeObserver;
}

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
    const obs = getFadeObserver();
    if (!obs) {
      el.style.opacity = "1";
      el.style.transform = "translateY(0)";
      return;
    }
    const run = () => {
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
    };
    fadeCallbacks.set(el, run);
    obs.observe(el);
    return () => {
      fadeCallbacks.delete(el);
      obs.unobserve(el);
    };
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
    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    // Respeita prefers-reduced-motion: render estático, sem rAF
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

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

    // Scroll velocity capture — usado como offset direto de posição (sem build-up)
    let lastScrollY = window.scrollY;
    let lastScrollTime = performance.now();
    let scrollVelocity = 0;
    let smoothVelocity = 0;
    const onScroll = () => {
      const now = performance.now();
      const dt = Math.max(now - lastScrollTime, 1);
      const dy = window.scrollY - lastScrollY;
      scrollVelocity = (dy / dt) * 16;
      lastScrollY = window.scrollY;
      lastScrollTime = now;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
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
    };
    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: true });

    interface Particle {
      x: number; y: number; vx: number; vy: number;
      size: number; baseOpacity: number; speed: number;
      phase: number; color: string; weight: number; drift: number;
      hasGlow: boolean;
    }
    const colors = ["#FFFFFF","#FFFFFF","#C4B5FD","#8B5CF6","#00E5FF","#FF2E9F"];
    const particles: Particle[] = [];
    const count = W < 768 ? 40 : 70;
    for (let i = 0; i < count; i++) {
      const size = 0.5 + Math.random() * 2.5;
      particles.push({
        x: Math.random() * W, y: Math.random() * H, vx: 0, vy: 0,
        size,
        baseOpacity: 0.06 + Math.random() * 0.35,
        speed: 0.4 + Math.random() * 1.2,
        phase: Math.random() * Math.PI * 2,
        color: colors[Math.floor(Math.random() * colors.length)],
        weight: 0.3 + Math.random() * 1.5,
        drift: (Math.random() - 0.5) * 0.3,
        hasGlow: size > 1.6, // shadowBlur só nas maiores (caro!)
      });
    }

    let animId: number;
    let time = 0;
    const animate = () => {
      time += 0.012;
      // Decay raw velocity todo frame — nada de "grace period" que mantém valor stale
      scrollVelocity *= 0.82;
      if (scrollVelocity < 0.05 && scrollVelocity > -0.05) scrollVelocity = 0;
      smoothVelocity += (scrollVelocity - smoothVelocity) * 0.35;
      if (smoothVelocity < 0.01 && smoothVelocity > -0.01) smoothVelocity = 0;

      const isMobile = W < 768;
      const scrollScaleY = isMobile ? 0.7 : 0.4;
      const scrollScaleX = isMobile ? 0.3 : 0.15;

      ctx.clearRect(0, 0, W, H);
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        // Scroll parallax: offset DIRETO de posição (instantâneo, sem inércia)
        const scrollDx = smoothVelocity * Math.sin(p.phase) * p.weight * scrollScaleX;
        const scrollDy = -smoothVelocity * p.weight * scrollScaleY;

        // Drift ambiente via velocidade (mantém a sensação flutuante)
        p.vx += Math.sin(time * p.speed * 0.7 + p.phase) * 0.02 + p.drift * 0.02;
        p.vy += Math.cos(time * p.speed * 0.5 + p.phase * 1.3) * 0.015;
        p.vx *= 0.95; p.vy *= 0.95;
        if (p.vx > 1.5) p.vx = 1.5; else if (p.vx < -1.5) p.vx = -1.5;
        if (p.vy > 1.5) p.vy = 1.5; else if (p.vy < -1.5) p.vy = -1.5;

        p.x += p.vx + scrollDx;
        p.y += p.vy + scrollDy;
        if (p.x < -10) p.x = W + 10;
        else if (p.x > W + 10) p.x = -10;
        if (p.y < -10) p.y = H + 10;
        else if (p.y > H + 10) p.y = -10;

        const twinkle = 0.3 + 0.7 * Math.sin(time * p.speed + p.phase);
        const alpha = p.baseOpacity * twinkle;
        ctx.globalAlpha = alpha < 1 ? alpha : 1;

        if (p.hasGlow) {
          ctx.shadowColor = p.color;
          ctx.shadowBlur = p.size * 4;
        }
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.fill();
        if (p.hasGlow) ctx.shadowBlur = 0;
      }
      ctx.globalAlpha = 1;
      animId = requestAnimationFrame(animate);
    };

    // Render estático único se reduced-motion (sem rAF)
    if (reducedMotion) {
      ctx.clearRect(0, 0, W, H);
      for (const p of particles) {
        ctx.globalAlpha = p.baseOpacity;
        if (p.hasGlow) { ctx.shadowColor = p.color; ctx.shadowBlur = p.size * 4; }
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.fill();
        if (p.hasGlow) ctx.shadowBlur = 0;
      }
      ctx.globalAlpha = 1;
    } else {
      animate();
    }

    const onVisibility = () => {
      if (reducedMotion) return;
      if (document.hidden) {
        cancelAnimationFrame(animId);
      } else {
        smoothVelocity = 0;
        scrollVelocity = 0;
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
/*  PREMIUM EFFECTS                                                     */
/* ------------------------------------------------------------------ */

// Cursor glow removido

// 2. Text reveal word by word
function WordReveal({ text, delay = 0, className }: { text: string; delay?: number; className?: string }) {
  const [visible, setVisible] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const obs = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setVisible(true); obs.disconnect(); } }, { threshold: 0.3 });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);
  const words = text.split(" ");
  return (
    <span ref={ref} className={cn("inline", className)}>
      {words.map((word, i) => (
        <span key={i} className="inline-block overflow-hidden">
          <span
            className="inline-block transition-all"
            style={{
              transform: visible ? "translateY(0)" : "translateY(100%)",
              opacity: visible ? 1 : 0,
              transitionDelay: `${delay + i * 60}ms`,
              transitionDuration: "500ms",
              transitionTimingFunction: "cubic-bezier(0.16, 1, 0.3, 1)",
            }}
          >
            {word}
          </span>
          {i < words.length - 1 && "\u00A0"}
        </span>
      ))}
    </span>
  );
}

// 3. Card with glowing border that follows cursor
function GlowCard({ children, className }: { children: React.ReactNode; className?: string }) {
  const cardRef = useRef<HTMLDivElement>(null);
  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    el.style.setProperty("--glow-x", `${e.clientX - rect.left}px`);
    el.style.setProperty("--glow-y", `${e.clientY - rect.top}px`);
  }, []);
  return (
    <div
      ref={cardRef}
      onMouseMove={handleMouseMove}
      className={cn("relative rounded-2xl overflow-hidden group", className)}
      style={{ background: "#0F172A" }}
    >
      <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none" style={{ background: "radial-gradient(400px circle at var(--glow-x, 50%) var(--glow-y, 50%), rgba(139,92,246,0.15), transparent 60%)" }} />
      <div className="absolute inset-[1px] rounded-2xl bg-surface-card z-0" />
      <div className="relative z-10">{children}</div>
    </div>
  );
}

// 4. Background orbs (floating blurred color blobs)
function BackgroundOrbs() {
  return (
    <div className="fixed inset-0 -z-20 pointer-events-none overflow-hidden">
      <div className="absolute top-[10%] left-[15%] w-[500px] h-[500px] rounded-full opacity-[0.04]" style={{ background: "radial-gradient(circle, #8B5CF6 0%, transparent 70%)", animation: "floatOrb1 20s ease-in-out infinite" }} />
      <div className="absolute top-[60%] right-[10%] w-[400px] h-[400px] rounded-full opacity-[0.03]" style={{ background: "radial-gradient(circle, #00E5FF 0%, transparent 70%)", animation: "floatOrb2 25s ease-in-out infinite" }} />
      <div className="absolute bottom-[20%] left-[40%] w-[350px] h-[350px] rounded-full opacity-[0.03]" style={{ background: "radial-gradient(circle, #FF2E9F 0%, transparent 70%)", animation: "floatOrb3 22s ease-in-out infinite" }} />
    </div>
  );
}

// 5. Animated counter
function AnimatedCounter({ target, prefix = "", suffix = "" }: { target: number; prefix?: string; suffix?: string }) {
  const [count, setCount] = useState(0);
  const ref = useRef<HTMLSpanElement>(null);
  const started = useRef(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const obs = new IntersectionObserver(([e]) => {
      if (e.isIntersecting && !started.current) {
        started.current = true;
        const duration = 1500;
        const start = Date.now();
        const tick = () => {
          const progress = Math.min((Date.now() - start) / duration, 1);
          const ease = 1 - Math.pow(1 - progress, 3);
          setCount(Math.round(target * ease));
          if (progress < 1) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
        obs.disconnect();
      }
    }, { threshold: 0.5 });
    obs.observe(el);
    return () => obs.disconnect();
  }, [target]);
  return <span ref={ref}>{prefix}{count}{suffix}</span>;
}

// 6. Magnetic button — pulls toward cursor
function MagneticButton({ children, onClick, className }: { children: React.ReactNode; onClick?: (e?: React.MouseEvent) => void; className?: string }) {
  const btnRef = useRef<HTMLButtonElement>(null);
  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    const el = btnRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = e.clientX - rect.left - rect.width / 2;
    const y = e.clientY - rect.top - rect.height / 2;
    el.style.transform = `translate(${x * 0.2}px, ${y * 0.2}px)`;
  }, []);
  const handleMouseLeave = useCallback(() => {
    const el = btnRef.current;
    if (el) el.style.transform = "translate(0, 0)";
  }, []);
  return (
    <button
      ref={btnRef}
      onClick={onClick}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className={cn("transition-transform duration-200 ease-out", className)}
    >
      {children}
    </button>
  );
}

/* ------------------------------------------------------------------ */
/*  LAZY AUTOPLAY VIDEO — só carrega/toca quando entra na viewport     */
/* ------------------------------------------------------------------ */
function LazyAutoplayVideo({ src, className }: { src: string; className?: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    let attempted = false;
    const obs = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          if (!attempted) {
            attempted = true;
            // Define src só agora pra evitar download antecipado
            if (!video.src) video.src = src;
          }
          video.play().catch(() => {});
        } else {
          video.pause();
        }
      },
      { threshold: 0.1, rootMargin: "100px" }
    );
    obs.observe(video);
    return () => obs.disconnect();
  }, [src]);
  return (
    <video
      ref={ref}
      loop
      muted
      playsInline
      preload="none"
      className={className}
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
      <LazyAutoplayVideo src={src} className="w-full h-auto block" />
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
      <LazyAutoplayVideo src={src} className="w-full h-auto block" />
    </div>
  );
}

function HeroDesktopMockup({ src }: { src: string }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number>(0);
  const targetRef = useRef({ rotateX: 2, rotateY: -8, scale: 1 });
  const currentRef = useRef({ rotateX: 8, rotateY: -25, scale: 0.88, opacity: 0 });
  const hoveredRef = useRef(false);
  const [, forceRender] = useState(0);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    let started = false;
    const obs = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && !started) {
        started = true;
        obs.disconnect();

        const start = Date.now();
        const duration = 2800;
        const fromY = -720, fromX = 20, fromScale = 0.5;
        const toY = -6, toX = 2, toScale = 1;

        function animate() {
          const elapsed = Date.now() - start;
          const progress = Math.min(elapsed / duration, 1);
          const ease = progress === 1 ? 1 : 1 - Math.pow(2, -10 * progress);

          if (!hoveredRef.current) {
            currentRef.current.rotateY = fromY + (toY - fromY) * ease;
            currentRef.current.rotateX = fromX + (toX - fromX) * ease;
            currentRef.current.scale = fromScale + (toScale - fromScale) * ease;
          }
          currentRef.current.opacity = Math.min(ease * 1.5, 1);

          if (containerRef.current) {
            const c = currentRef.current;
            containerRef.current.style.transform = `perspective(1200px) rotateY(${c.rotateY}deg) rotateX(${c.rotateX}deg) scale(${c.scale})`;
            containerRef.current.style.opacity = String(c.opacity);
          }

          if (progress < 1) {
            rafRef.current = requestAnimationFrame(animate);
          }
          // Após o giro, o lerp loop unificado assume a flutuação idle
        }
        rafRef.current = requestAnimationFrame(animate);
      }
    }, { threshold: 0.1 });
    obs.observe(el);

    return () => { obs.disconnect(); cancelAnimationFrame(rafRef.current); };
  }, []);

  const mouseTargetRef = useRef({ rotateX: 2, rotateY: -6, scale: 1 });
  const hoverRafRef = useRef<number>(0);

  // Unified lerp loop — runs always, handles both hover and idle
  const idleTimeRef = useRef(Date.now());
  useEffect(() => {
    function lerpLoop() {
      const el = containerRef.current;
      if (!el) { hoverRafRef.current = requestAnimationFrame(lerpLoop); return; }

      if (hoveredRef.current) {
        // Hover: lerp toward mouse target
        const lerp = 0.08;
        currentRef.current.rotateY += (mouseTargetRef.current.rotateY - currentRef.current.rotateY) * lerp;
        currentRef.current.rotateX += (mouseTargetRef.current.rotateX - currentRef.current.rotateX) * lerp;
        currentRef.current.scale += (mouseTargetRef.current.scale - currentRef.current.scale) * lerp;
        idleTimeRef.current = Date.now(); // reset idle clock
      } else {
        // Idle: oscillate around the position where mouse left
        const t = (Date.now() - idleTimeRef.current) / 1000;
        const baseY = mouseTargetRef.current.rotateY;
        const baseX = mouseTargetRef.current.rotateX;
        const targetY = baseY + Math.sin(t * 0.6) * 6 + Math.sin(t * 0.25) * 3;
        const targetX = baseX + Math.cos(t * 0.45) * 4 + Math.cos(t * 0.2) * 2;
        const targetScale = 1 + Math.sin(t * 0.5) * 0.015;
        // Smooth lerp to idle target (no snap)
        const lerp = 0.04;
        currentRef.current.rotateY += (targetY - currentRef.current.rotateY) * lerp;
        currentRef.current.rotateX += (targetX - currentRef.current.rotateX) * lerp;
        currentRef.current.scale += (targetScale - currentRef.current.scale) * lerp;
      }

      el.style.transform = `perspective(1200px) rotateY(${currentRef.current.rotateY}deg) rotateX(${currentRef.current.rotateX}deg) scale(${currentRef.current.scale})`;
      hoverRafRef.current = requestAnimationFrame(lerpLoop);
    }
    hoverRafRef.current = requestAnimationFrame(lerpLoop);
    return () => cancelAnimationFrame(hoverRafRef.current);
  }, []);

  const handleMouseMove = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    mouseTargetRef.current.rotateY = x * 22;
    mouseTargetRef.current.rotateX = -y * 15;
    mouseTargetRef.current.scale = 1.05;
  }, []);

  const handleMouseEnter = useCallback(() => {
    hoveredRef.current = true;
    forceRender(n => n + 1);
  }, []);

  const handleMouseLeave = useCallback(() => {
    hoveredRef.current = false;
    // Manter a posição onde o mouse saiu — a idle animation vai oscilar a partir daqui
    mouseTargetRef.current = {
      rotateX: currentRef.current.rotateX,
      rotateY: currentRef.current.rotateY,
      scale: 1
    };
    forceRender(n => n + 1);
  }, []);

  return (
    <div
      ref={containerRef}
      onMouseMove={handleMouseMove}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      style={{ opacity: 0, transformStyle: "preserve-3d", willChange: "transform, opacity" }}
    >
      <div className={cn(
        "relative rounded-xl overflow-hidden shadow-2xl transition-shadow duration-300",
        hoveredRef.current ? "shadow-primary-500/25 shadow-[0_20px_60px_-10px_rgba(139,92,246,0.3)]" : "shadow-black/50"
      )}>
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
        <LazyAutoplayVideo src={src} className="w-full h-auto block" />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  MID CTA                                                             */
/* ------------------------------------------------------------------ */
function MidCta({ text = "Empezar ahora", sub }: { text?: string; sub?: string }) {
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
/*  CHECKOUT COMPONENTS (unchanged from v12)                            */
/* ------------------------------------------------------------------ */
const PLAN_LABEL: Record<PlanInterval, string> = {
  monthly: "Mensual — $5.99/mes",
  quarterly: "Trimestral — $4.99/mes",
  annual: "Anual — $3.99/mes",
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
    body: JSON.stringify({ plan, utms, lpSessionId, currency: "usd", locale: "es", lpPage: "es", ...(trial ? { trial: true } : {}) }),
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
    body: JSON.stringify({ plan, utms, lpSessionId, currency: "usd", locale: "es", lpPage: "es", hosted: true, ...(trial ? { trial: true } : {}), ...(fbp ? { fbp } : {}), ...(fbc ? { fbc } : {}) }),
  });
  if (!res.ok) throw new Error("Falha ao criar checkout");
  const data = await res.json();
  if (!data.url) throw new Error("URL ausente");
  if (data.sessionId) {
    fbq("track", "InitiateCheckout", { value: PLAN_PRICES_USD[plan] ?? 5.99, currency: "USD", content_name: `Lumeon Pro - ${plan}`, num_items: 1 }, { eventID: `initcheckout_${data.sessionId}` });
  }
  window.location.href = data.url;
}

/* ------------------------------------------------------------------ */
/*  TRIAL STEPS BLOCK                                                   */
/* ------------------------------------------------------------------ */
function TrialStepsBlock({ className }: { className?: string }) {
  const steps = [
    { num: "1", title: "Hoy", desc: "Activas con tarjeta", color: "text-primary-400", bg: "bg-primary-500/10 border-primary-500/30" },
    { num: "2", title: "Días 1–7", desc: "Acceso 100%, cobro cero", color: "text-green-400", bg: "bg-green-500/10 border-green-500/30" },
    { num: "3", title: "Antes del día 7", desc: "Cancela = $0", color: "text-cyan-400", bg: "bg-cyan-500/10 border-cyan-500/30" },
    { num: "4", title: "¿Tiene sentido continuar?", desc: "El plan empieza de forma natural", color: "text-yellow-400", bg: "bg-yellow-500/10 border-yellow-500/30" },
  ];
  return (
    <div className={cn("rounded-xl border border-slate-700/60 bg-surface-card/50 p-5", className)}>
      <p className="text-xs font-semibold text-[#8A8F98] uppercase tracking-wider mb-4 text-center">Cómo funciona tu prueba de 7 días</p>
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
// AnimatedCounter já definido acima nos PREMIUM EFFECTS

function AdoptionMetrics() {
  const metrics = [
    { target: 1200, label: "hábitos registrados por mes", color: "text-primary-400", prefix: "+" },
    { target: 600, label: "comidas analizadas por la IA", color: "text-green-400", prefix: "+" },
    { target: 47, label: "días de racha promedio de los usuarios", color: "text-cyan-400", prefix: "" },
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
/*  LANDING CLIENT ES — variação da J sem o demo de voz in-app         */
/* ================================================================== */
export function LandingClientEs({ pricing }: { pricing?: LpPricing | null }) {
  const [showSticky, setShowSticky] = useState(false);
  const [billingCycle, setBillingCycle] = useState<PlanInterval>("monthly");
  const [selectedCheckoutPlan, setSelectedCheckoutPlan] = useState<PlanInterval | null>(null);
  const pendingSecretRef = useRef<Promise<string> | null>(null);

  // Mobile section: carousel de screenshots
  const [mobileSlide, setMobileSlide] = useState(0);
  const mobileScreens = useMemo(() => [
    { src: "/screenshots/dashboard-mobile.png", label: "Dashboard" },
    { src: "/screenshots/month-mobile.png", label: "Hábitos" },
    { src: "/screenshots/finance-mobile.png", label: "Finanzas" },
    { src: "/screenshots/meals-mobile.png", label: "Nutrición" },
    { src: "/screenshots/training-mobile.png", label: "Entrenamiento" },
    { src: "/screenshots/agenda-mobile.png", label: "Agenda" },
    { src: "/screenshots/room-mobile.png", label: "Cuarto 3D" },
  ], []);
  useEffect(() => {
    const timer = setInterval(() => {
      setMobileSlide((prev) => (prev + 1) % mobileScreens.length);
    }, 3000);
    return () => clearInterval(timer);
  }, [mobileScreens.length]);

  useEffect(() => {
    const sid = typeof localStorage !== "undefined" ? localStorage.getItem("lp_session_id") : null;
    const eventID = `vc_${sid || "direct"}_${Date.now()}`;
    fbq("track", "ViewContent", { content_name: "Lumeon Landing Page ES", content_category: "SaaS", currency: "USD" }, { eventID });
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
    // rAF-throttled: setState só dispara quando o estado realmente muda
    let ticking = false;
    let current = false;
    const update = () => {
      ticking = false;
      const next = window.scrollY > 500;
      if (next !== current) {
        current = next;
        setShowSticky(next);
      }
    };
    const onScroll = () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(update);
      }
    };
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
      @keyframes fadeIn { from{opacity:0} to{opacity:1} }
      @keyframes floatOrb1 { 0%,100%{transform:translate(0,0) scale(1)} 33%{transform:translate(60px,-40px) scale(1.1)} 66%{transform:translate(-30px,50px) scale(0.95)} }
      @keyframes floatOrb2 { 0%,100%{transform:translate(0,0) scale(1)} 33%{transform:translate(-50px,30px) scale(1.05)} 66%{transform:translate(40px,-60px) scale(0.9)} }
      @keyframes floatOrb3 { 0%,100%{transform:translate(0,0) scale(1)} 33%{transform:translate(30px,50px) scale(1.1)} 66%{transform:translate(-60px,-20px) scale(0.95)} }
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
      <LpTracker page="es" />
      <StarryBackground />
      <BackgroundOrbs />

      {/* Nav — login (visível em mobile e desktop) */}
      <div className="fixed top-4 right-4 sm:right-6 z-50 flex items-center">
        <a href="/login" className="text-xs text-[#8A8F98] hover:text-white transition-colors px-3.5 py-1.5 rounded-full border border-white/10 bg-[#0B0F1A]/70 backdrop-blur-md hover:bg-white/5">
          Ya tengo cuenta
        </a>
      </div>

      {/* WhatsApp float removido na welcome-j */}

      {/* ── Logo centralizado no topo ── */}
      <div className="flex justify-center pt-8 pb-4">
        <Image src="/logo-lumeon.png" alt="Lumeon" width={160} height={48} className="h-8 w-auto" />
      </div>

      {/* ============================================================ */}
      {/*  HERO                                                          */}
      {/* ============================================================ */}
      <section id="hero" className="relative pt-8 pb-8 px-6">
        <div className="relative z-10 max-w-6xl mx-auto">
          <div className="flex flex-col lg:flex-row items-center gap-10 lg:gap-16">

            {/* Left — copy */}
            <div className="w-full lg:w-[48%] text-center lg:text-left">
              <FadeIn>
                <div className="inline-flex items-center gap-2 px-4 py-2 bg-primary-500/10 border border-primary-500/30 rounded-full text-primary-400 text-sm mb-6">
                  <Sparkles size={16} />
                  <span>¡Para quien necesita disciplina!</span>
                </div>
              </FadeIn>

              <FadeIn delay={80}>
                <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold leading-tight mb-5">
                  5 minutos al día. Hábitos, finanzas, agenda, alimentación y entrenamientos...{" "}
                  <AnimatedGradientText>Todo controlado por audio en WhatsApp.</AnimatedGradientText>
                </h1>
              </FadeIn>

              <FadeIn delay={120}>
                <p className="text-xl sm:text-2xl text-[#C4B5FD] font-medium mb-6 max-w-xl mx-auto lg:mx-0 leading-relaxed">
                  ¡Lumeon reúne todo y te envía recordatorios por WhatsApp en el momento justo!
                </p>
              </FadeIn>

              {/* Social proof */}
              <FadeIn delay={200}>
                <p className="text-sm text-[#8A8F98] mt-6 max-w-md mx-auto lg:mx-0">
                  Resultado: tu vida organizada con mucha facilidad y sin volver a olvidar tus compromisos.
                </p>
              </FadeIn>
            </div>

            {/* Right — product video (3D interactive) */}
            <div className="w-full lg:w-[52%]">
              <HeroDesktopMockup src="/screenshots/dashboard-desktop.mp4" />
            </div>
          </div>

          {/* Trust logos removido */}
        </div>
      </section>

      {/* ============================================================ */}
      {/*  PAIN AGITATION                                               */}
      {/* ============================================================ */}
      <section id="pain" className="py-12 sm:py-20 px-6">
        <div className="max-w-4xl mx-auto">
          <FadeIn>
            <h2 className="text-2xl sm:text-3xl md:text-4xl font-bold text-center mb-4">
              ¿Ya pasaste por este ciclo?
            </h2>
          </FadeIn>

          <div className="hidden sm:grid sm:grid-cols-4 gap-8 mb-12 mt-10">
            {[
              { icon: Rocket, color: "text-green-400", bg: "bg-green-500/10", border: "border-green-500/30", title: "Lunes", desc: "Piensas: voy a levantarme temprano, entrenar, comer bien y dices \"¡ahora sí!\"" },
              { icon: AlertTriangle, color: "text-yellow-400", bg: "bg-yellow-500/10", border: "border-yellow-500/30", title: "Miércoles", desc: "Ya dejas de hacer algunas cosas, pero piensas \"¡mañana lo recupero!\"" },
              { icon: X, color: "text-red-400", bg: "bg-red-500/10", border: "border-red-500/30", title: "Viernes", desc: "Dejas de hacer la mayoría de las cosas, llega la culpa y esa voz dice: \"¡La semana que viene lo hago bien!\"" },
              { icon: RefreshCw, color: "text-zinc-400", bg: "bg-zinc-500/10", border: "border-zinc-500/30", title: "Repeat...", desc: "La semana que viene empieza todo de nuevo, misma promesa, mismo final y piensas: \"Tal vez sea yo, que no logro organizarme...\"" },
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
                { icon: Rocket, color: "text-green-400", bg: "bg-green-500/10", border: "border-green-500/30", title: "Lunes", desc: "Piensas: voy a levantarme temprano, entrenar, comer bien y dices \"¡ahora sí!\"" },
                { icon: AlertTriangle, color: "text-yellow-400", bg: "bg-yellow-500/10", border: "border-yellow-500/30", title: "Miércoles", desc: "Ya dejas de hacer algunas cosas, pero piensas \"¡mañana lo recupero!\"" },
                { icon: X, color: "text-red-400", bg: "bg-red-500/10", border: "border-red-500/30", title: "Viernes", desc: "Dejas de hacer la mayoría de las cosas, llega la culpa y esa voz dice: \"¡La semana que viene lo hago bien!\"" },
                { icon: RefreshCw, color: "text-zinc-400", bg: "bg-zinc-500/10", border: "border-zinc-500/30", title: "Repeat...", desc: "La semana que viene empieza todo de nuevo, misma promesa, mismo final y piensas: \"Tal vez sea yo, que no logro organizarme...\"" },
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
                ¡Este ciclo no es tu culpa! Es lo que pasa cuando no hay nada que te mantenga{" "}
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-primary-400 to-[#00E5FF]">en lo que te propusiste.</span>
              </p>
            </div>
          </FadeIn>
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
                ¿Cómo te ayuda Lumeon cuando{" "}
                <AnimatedGradientText>todo lo demás falla?</AnimatedGradientText>
              </h2>
              <p className="text-lg text-[#8A8F98] max-w-2xl mx-auto">
                Lumeon fue hecho para no dejarte desaparecer.
              </p>
            </div>
          </FadeIn>

          <div className="max-w-xl mx-auto">
            <FadeIn>
              <div className="p-6 rounded-2xl bg-surface-card border border-slate-700/60 hover:border-green-500/30 transition-colors">
                <div className={cn("w-12 h-12 rounded-xl flex items-center justify-center border mb-4", "bg-green-500/10", "border-green-500/30")}>
                  <MessageCircle size={22} className="text-green-400" />
                </div>
                <h3 className="font-bold text-lg mb-2">El olvido</h3>
                <p className="text-sm text-red-400/80 mb-3">Ninguna otra app te trae de vuelta cuando desapareces.</p>
                <p className="text-sm text-[#8A8F98] leading-relaxed mb-4">Lumeon te escribe por WhatsApp: <span className="text-white italic">&ldquo;¡Hace 30 minutos que no tomaste el medicamento X, no te olvides!&rdquo;</span> y puedes enviar comandos por texto o audio.</p>
                <div className="bg-[#111827] border border-slate-700/40 rounded-xl px-4 py-3">
                  <p className="text-xs text-[#8A8F98] mb-1">Ejemplo:</p>
                  <p className="text-sm text-white italic">&ldquo;Agéndame el médico el día 20 a las 17h&rdquo;</p>
                </div>
              </div>
            </FadeIn>
          </div>

          <FadeIn delay={100}>
            <p className="text-center text-[#8A8F98] text-sm mt-8 max-w-lg mx-auto">
              El resultado: la distancia entre &ldquo;no tengo ganas&rdquo; y &ldquo;ya lo registré&rdquo; baja de 15 minutos a 15 segundos.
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
                Configúralo en menos de 5 minutos
              </div>
              <h2 className="text-2xl sm:text-3xl md:text-4xl font-bold mb-4">
                De desorganizado a disciplinado{" "}
                <AnimatedGradientText>en pocos minutos</AnimatedGradientText>
              </h2>
              <p className="text-[#8A8F98] text-lg max-w-xl mx-auto">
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
                title: "Elige por dónde quieres empezar",
                desc: "¿Quieres solo seguir hábitos? Empieza por ahí. ¿También finanzas y alimentación? ¡Sin problema! Todo está disponible desde el inicio, pero usas únicamente lo que quieras.",
              },
              {
                step: "02",
                icon: TrendingUp,
                color: "text-cyan-400",
                bg: "bg-cyan-500/10",
                border: "border-cyan-500/30",
                title: "Registra a lo largo de tu día",
                desc: "¿Le sacaste una foto al almuerzo? Estima las calorías. ¿Hiciste un gasto? Lo anotas en segundos y la IA lo categoriza solo en la pestaña de finanzas. Todo se conecta entre sí.",
              },
              {
                step: "03",
                icon: Zap,
                color: "text-yellow-400",
                bg: "bg-yellow-500/10",
                border: "border-yellow-500/30",
                title: "¡Cuando te olvidas, Lumeon te ayuda!",
                desc: "¿Olvidaste el medicamento? Te lo recuerda por WhatsApp. ¿Agendaste un compromiso? ¡Te avisa por WhatsApp algunas horas antes! ¿No marcaste un hábito? ¡Te recuerda que pasó la hora y no lo cumpliste!",
              },
            ].map(({ step, icon: Icon, color, bg, border, title, desc }, i) => (
              <FadeIn key={i} delay={i * 100}>
                <GlowCard className="border border-slate-700/60">
                  <div className="relative p-6">
                    <div className="absolute top-4 right-4 text-4xl font-bold text-white/5 select-none">{step}</div>
                    <div className={cn("w-12 h-12 rounded-xl flex items-center justify-center border mb-4", bg, border)}>
                      <Icon size={22} className={color} />
                    </div>
                    <h3 className="font-bold text-base mb-2">{title}</h3>
                    <p className="text-sm text-[#8A8F98] leading-relaxed">{desc}</p>
                  </div>
                </GlowCard>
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
                <AnimatedGradientText>Todo lo que necesitas en un solo lugar.</AnimatedGradientText>
              </h2>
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
                  <h3 className="text-2xl font-bold mb-3">Por fin vas a tener consistencia en el día a día</h3>
                  <p className="text-[#8A8F98] leading-relaxed">
                    Mira a lo largo del mes, de forma visual e intuitiva, qué hábitos estás logrando cumplir y cuáles estás fallando, y ten por fin una manera visual de mantenerte constante.
                  </p>
                </div>
                <div className="w-full lg:w-[55%] flex items-end gap-4">
                  <div className="flex-1">
                    <DesktopMockupVideo src="/screenshots/month-desktop.mp4" />
                  </div>
                  <div className="w-[160px] shrink-0 hidden sm:block">
                    <PhoneMockupVideo src="/screenshots/habits-mobile.mp4" />
                  </div>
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
                  <h3 className="text-2xl font-bold mb-3">Organiza tu vida financiera en 10 segundos</h3>
                  <p className="text-[#8A8F98] leading-relaxed mb-4">
                    Registra cada gasto en segundos y la IA lo categoriza solita: supermercado, gasolina, compras online. En 10 segundos sabes en qué gastaste más este mes, sin planillas ni cálculos. Control de gastos simple, rápido y con categorización automática.
                  </p>
                  <div className="p-3 rounded-xl bg-green-500/5 border border-green-500/20 text-sm text-[#8A8F98]">
                    🔒 Datos cifrados · Tu privacidad protegida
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
                  <h3 className="text-2xl font-bold mb-3">Mantén tu rutina al día sin perder tiempo, ¡controla todo por WhatsApp!</h3>
                  <p className="text-[#8A8F98] leading-relaxed mb-4">
                    Manda un audio o un texto por WhatsApp y en 3 segundos marcas ese hábito, agendas un compromiso, creas un recordatorio o registras una comida. ¡Fácil y rápido!
                  </p>
                  <div className="flex flex-wrap gap-2 text-xs">
                    {["✅ Marcar hábito", "🍽️ Registrar comida", "📅 Agendar evento", "💰 Registrar gasto", "🔔 Crear un recordatorio"].map((tag) => (
                      <span key={tag} className="px-3 py-1.5 bg-green-500/10 border border-green-500/20 rounded-full text-green-400">{tag}</span>
                    ))}
                  </div>
                </div>
                <div className="w-full lg:w-[40%] max-w-[220px] mx-auto">
                  <PhoneMockupVideo src="/screenshots/whatsapp-mobile.mp4" />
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
                  <h3 className="text-2xl font-bold mb-3">¿Cansado de contar calorías? Saca la foto y Lumeon las cuenta en 5 segundos.</h3>
                  <p className="text-[#8A8F98] leading-relaxed mb-4">
                    Saca una foto del plato y la IA estima calorías y macros antes de que termines de masticar. ¿No sabes qué comer? También genera un plan alimentario personalizado para tu objetivo, que ya viene con lista de compras, estimación de precio de la lista, cantidades y variaciones de comidas.
                  </p>
                  <div className="flex flex-wrap gap-2 text-xs">
                    {["📸 Foto del plato", "✍️ Estima por texto", "🤖 Crea plan alimentario", "🛒 Lista de compras"].map((tag) => (
                      <span key={tag} className="px-3 py-1.5 bg-orange-500/10 border border-orange-500/20 rounded-full text-orange-400">{tag}</span>
                    ))}
                  </div>
                </div>
                <div className="w-full lg:w-[55%]">
                  <DesktopMockupVideo src="/screenshots/meals-desktop.mp4" />
                </div>
              </div>
            </FadeIn>

            {/* 5. Estudios (repaso espaciado) */}
            <FadeIn>
              <div className="flex flex-col lg:flex-row items-center gap-10">
                <div className="w-full lg:w-[45%]">
                  <div className="w-12 h-12 rounded-xl flex items-center justify-center mb-4 bg-indigo-500/10">
                    <GraduationCap size={24} className="text-indigo-400" />
                  </div>
                  <h3 className="text-2xl font-bold mb-3">Estudios con repaso espaciado</h3>
                  <p className="text-[#8A8F98] leading-relaxed">
                    Arma tu plan por materias y Lumeon decide qué estudias ahora, organizando tu ciclo solo. Después de cada sesión, los repasos (1 · 7 · 30 · 90 días) se programan automáticamente — es lo que de verdad fija el contenido.
                  </p>
                  <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm text-indigo-300/90">
                    <span className="flex items-center gap-1.5"><RotateCcw size={14} /> Repaso espaciado automático</span>
                    <span className="flex items-center gap-1.5"><Target size={14} /> Meta semanal + racha</span>
                    <span className="flex items-center gap-1.5"><GraduationCap size={14} /> Se integra con el Moodle de tu universidad</span>
                  </div>
                </div>
                <div className="w-full lg:w-[55%] shrink-0">
                  <StudyMockup lang="es" />
                </div>
              </div>
            </FadeIn>

            {/* 6. Entrenamientos */}
            <FadeIn>
              <div className="flex flex-col lg:flex-row-reverse items-center gap-10">
                <div className="w-full lg:w-[45%]">
                  <div className="w-12 h-12 rounded-xl flex items-center justify-center mb-4 bg-red-500/10">
                    <Dumbbell size={24} className="text-red-400" />
                  </div>
                  <h3 className="text-2xl font-bold mb-3">Entrenamientos que evolucionan contigo</h3>
                  <p className="text-[#8A8F98] leading-relaxed">
                    Crea tus propias rutinas o usa planes generados por IA. Controla series, repeticiones y carga en tiempo real, con temporizador de descanso e historial de progreso. Cada ejercicio completado da XP — todo conectado a tus hábitos y a la gamificación.
                  </p>
                </div>
                <div className="w-full lg:w-[55%] shrink-0">
                  <DesktopMockupVideo src="/screenshots/training-desktop.mp4" />
                </div>
              </div>
            </FadeIn>

            {/* 7. Gamificación + Cuarto 3D (compacto, secundario) */}
            <FadeIn>
              <div className="rounded-2xl border border-slate-800 bg-surface-card/40 p-5 sm:p-6">
                <div className="flex flex-col sm:flex-row items-center gap-6">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-2 flex-wrap">
                      <Castle size={18} className="text-primary-400/80" />
                      <h3 className="text-lg font-semibold text-zinc-200">Gamificación + Cuarto 3D</h3>
                      <span className="text-[10px] uppercase tracking-wide text-[#8A8F98] border border-slate-700 rounded-full px-2 py-0.5">opcional</span>
                    </div>
                    <p className="text-sm text-[#8A8F98] leading-relaxed">
                      Cada hábito, entrenamiento o sesión de estudio se convierte en XP y monedas. Usa las monedas para decorar un cuarto 3D que evoluciona con tu constancia — y para desbloquear minutos del Modo Enfoque. Es el empujoncito lúdico, sin estorbar nunca a quien solo quiere organizarse.
                    </p>
                  </div>
                  <div className="w-full sm:w-[38%] shrink-0">
                    <DesktopMockupVideo src="/screenshots/room-desktop.mp4" />
                  </div>
                </div>
              </div>
            </FadeIn>


          </div>

          {/* Secondary features grid */}
          <FadeIn>
            <div className="mt-16 pt-12 border-t border-slate-700/40">
              <p className="text-center text-[#8A8F98] text-sm mb-8">¡Y mucho más!</p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                {[
                  { icon: Calendar, color: "text-purple-400", bg: "bg-purple-500/10", title: "Nunca pierdas un compromiso", desc: "Se sincroniza en ambos sentidos con Google Calendar y con el calendario del iPhone (Apple). Crea eventos mandando un audio por WhatsApp." },
                  { icon: Dumbbell, color: "text-red-400", bg: "bg-red-500/10", title: "Entrena con un plan de la IA", desc: "Planes personalizados, temporizador de descanso y XP por cada entrenamiento completado." },
                  { icon: Droplets, color: "text-cyan-400", bg: "bg-cyan-500/10", title: "Controla tu hidratación", desc: "Registra vasos de agua desde la app o por WhatsApp. Mira cuánto te falta para alcanzar la meta del día." },
                  { icon: Timer, color: "text-cyan-400", bg: "bg-cyan-500/10", title: "Pomodoro integrado para trabajo y estudio", desc: "Temporizador Pomodoro con ciclos personalizables. Ideal para mantener el foco en el estudio o el trabajo. Mira cuánto tiempo produjiste en el día." },
                  { icon: Trophy, color: "text-blue-400", bg: "bg-blue-500/10", title: "Compite con amigos en el ranking", desc: "Agrega amigos, sigue el progreso de cada uno y compitan por quién mantiene la rutina más consistente en el ranking global." },
                  { icon: Pill, color: "text-pink-400", bg: "bg-pink-500/10", title: "Nunca olvides un medicamento", desc: "Configura los horarios y Lumeon te avisa por WhatsApp cuando no lo tomaste." },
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
      {/*  COMPARISON (merged consolidation + table)                    */}
      {/* ============================================================ */}
      <section id="compare" className="hidden">
        <div className="max-w-6xl mx-auto">
          <FadeIn>
            <h2 className="text-2xl sm:text-3xl md:text-4xl font-bold text-center mb-4">
              1 sistema vs. 7 apps que no se hablan
            </h2>
            <p className="text-lg text-[#8A8F98] text-center mb-4 max-w-2xl mx-auto">
              El problema no es el costo de cada app. Es mantener 7 herramientas que no comparten contexto para organizar una sola rutina.
            </p>
            <p className="text-sm text-[#8A8F98] text-center mb-12 max-w-2xl mx-auto">
              El costo real es <span className="text-white font-medium">cognitivo</span>: alternar entre apps, mantener 7 contraseñas, 7 notificaciones distintas, 7 interfaces que no se hablan. En Lumeon, un dato alimenta al otro automáticamente.
            </p>
          </FadeIn>

          {/* Price comparison */}
          <FadeIn>
            <div className="flex flex-col items-center gap-6 mb-12">
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 w-full max-w-4xl">
                {[
                  { label: "Habitica", price: "Gratis*", module: "Hábitos", icon: Target, color: "text-primary-400" },
                  { label: "YNAB", price: "~$8/mes", module: "Finanzas", icon: DollarSign, color: "text-green-400" },
                  { label: "MyFitnessPal", price: "~$10/mes", module: "Nutrición", icon: Utensils, color: "text-orange-400" },
                  { label: "TickTick", price: "~$3/mes", module: "Tareas", icon: CheckSquare, color: "text-blue-400" },
                  { label: "Forest", price: "~$2/mes", module: "Productividad", icon: Timer, color: "text-cyan-400" },
                  { label: "Google Calendar", price: "Gratis*", module: "Calendario", icon: Calendar, color: "text-purple-400" },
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
                <span className="text-red-400 font-semibold">Total fragmentado: ~$23+/mes</span>
                <span className="text-[#8A8F98]"> · Y ninguno se habla con el otro</span>
              </div>

              <div className="px-8 py-5 rounded-2xl bg-gradient-to-r from-primary-500/10 to-[#00E5FF]/10 border border-primary-500/30">
                <div className="flex items-center gap-3 mb-1">
                  <Image src="/logo-lumeon.png" alt="Lumeon" width={120} height={30} className="h-5 w-auto" />
                  <span className="text-primary-400 font-semibold">— Desde $3.99/mes</span>
                </div>
                <p className="text-xs text-[#8A8F98]">¡Muchas funciones, todas integradas en un solo lugar!</p>
              </div>
            </div>
          </FadeIn>

          {/* Comparison table — desktop */}
          <FadeIn>
            <div className="hidden md:block overflow-x-auto rounded-2xl border border-slate-700/60">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-surface-elevated">
                    <th className="text-left p-4 font-semibold text-[#8A8F98]">Funcionalidad</th>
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
      {/* Rewards section removida — gamificação agora está na feature do Quarto 3D */}

      {/* ============================================================ */}
      {/*  APP NATIVA iOS + MODO ENFOQUE (bloqueador de apps)          */}
      {/* ============================================================ */}
      <section id="app-ios" className="py-12 sm:py-20 px-6">
        <div className="max-w-6xl mx-auto">
          <FadeIn>
            <div className="text-center mb-10 sm:mb-14">
              <div className="inline-flex items-center gap-2 px-4 py-2 bg-primary-500/10 border border-primary-500/30 rounded-full text-primary-300 text-sm mb-6">
                <ShieldCheck size={16} /> Nuevo • App nativa para iPhone
              </div>
              <h2 className="text-2xl sm:text-3xl md:text-4xl font-bold mb-4">
                Descarga la app y activa el <AnimatedGradientText>Modo Enfoque</AnimatedGradientText>.
              </h2>
              <p className="text-lg text-[#8A8F98] max-w-2xl mx-auto">
                En la app para iPhone, Lumeon bloquea las apps que te distraen por el tiempo que elijas. Cambias las monedas que ganaste siendo constante por minutos de enfoque de verdad.
              </p>
            </div>
          </FadeIn>

          <FadeIn>
            <div className="flex flex-col lg:flex-row items-center gap-10 lg:gap-16">
              <div className="shrink-0">
                <FocusBlockerMockup lang="es" className="w-[230px] sm:w-[260px]" />
              </div>
              <div className="space-y-5 flex-1">
                {[
                  { icon: Lock, color: "text-[#FF2E9F]", bg: "bg-[#FF2E9F]/10", title: "Bloquea lo que te distrae", desc: "Instagram, TikTok, YouTube y más quedan inaccesibles durante tu sesión de enfoque." },
                  { icon: Coins, color: "text-amber-400", bg: "bg-amber-500/10", title: "Enfoque que se gana", desc: "Gana monedas completando hábitos y entrenamientos. Cámbialas por 15, 30 o 60 minutos de bloqueo." },
                  { icon: Smartphone, color: "text-cyan-400", bg: "bg-cyan-500/10", title: "Nativa en la App Store", desc: "App iOS dedicada, con notificaciones push y el Modo Enfoque — además de todo lo que Lumeon ya hace." },
                  { icon: Zap, color: "text-primary-400", bg: "bg-primary-500/10", title: "Integrado a tu sistema", desc: "El tiempo enfocado entra en tu dashboard y en tu gamificación. Todo se comunica entre sí." },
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
      {/*  WORKS ON MOBILE — iPhone carousel                            */}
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
                Funciona en el celular también.
              </h2>
              <p className="text-lg text-[#8A8F98] max-w-2xl mx-auto">
                Entra desde el navegador del celular y agrégalo a tu pantalla de inicio. La misma experiencia del escritorio, optimizada para pantallas más pequeñas.
              </p>
            </div>
          </FadeIn>

          <FadeIn>
            <div className="flex flex-col sm:flex-row items-center gap-10 sm:gap-16">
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

              <div className="space-y-5">
                {[
                  { icon: Smartphone, color: "text-cyan-400", bg: "bg-cyan-500/10", title: "En el navegador o en la app", desc: "Úsalo directo en el navegador y agrégalo a la pantalla de inicio — o descarga la app nativa para iPhone con el Modo Enfoque." },
                  { icon: MonitorSmartphone, color: "text-primary-400", bg: "bg-primary-500/10", title: "Se sincroniza en tiempo real", desc: "Empieza en el escritorio y continúa en el celular. Todo sincronizado automáticamente." },
                  { icon: Zap, color: "text-yellow-400", bg: "bg-yellow-500/10", title: "Ligero y rápido", desc: "Sin descargas pesadas. Carga en segundos y funciona offline para acciones rápidas." },
                  { icon: MessageCircle, color: "text-green-400", bg: "bg-green-500/10", title: "Notificaciones por WhatsApp", desc: "No depende de notificaciones push. Los recordatorios llegan directo a tu WhatsApp." },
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
      {/*  SOCIAL PROOF — PLACEHOLDER                                   */}
      {/* ============================================================ */}
      <section id="proof" className="py-12 sm:py-20 px-6">
        <div className="max-w-6xl mx-auto">
          <FadeIn>
            <h2 className="text-2xl sm:text-3xl md:text-4xl font-bold text-center mb-4">
              Estas personas ya cambiaron su rutina
            </h2>
          </FadeIn>

          {/* Adoption metrics */}
          <FadeIn delay={50}>
            <AdoptionMetrics />
          </FadeIn>

          {/* Testimonios escritos (texto provisional — reemplazar por reseñas reales traducidas) */}
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-10 max-w-6xl mx-auto">
            {[
              { name: "Sofía M.", desc: "Emprendedora, 29 — Madrid", quote: "Agrego mis tareas solo mandando un audio por WhatsApp, y siempre me avisa antes de que algo se me escape. Lo uso todos los días desde que empecé." },
              { name: "Mateo G.", desc: "Estudiante de Ingeniería, 24 — Buenos Aires", quote: "Pasaba horas actualizando mis planillas de gastos. Ahora Lumeon categoriza todo automáticamente — recuperé mis fines de semana." },
              { name: "Valentina R.", desc: "Profesional de Marketing, 31 — Bogotá", quote: "Hábitos, comidas, agenda, finanzas — todo en un solo lugar. Por fin dejé de saltar entre cinco apps distintas." },
              { name: "Diego K.", desc: "Diseñador, 27 — Ciudad de México", quote: "Probé Notion, Habitica, TickTick... Lumeon es la primera que de verdad abro todos los días." },
            ].map((dep, i) => (
              <FadeIn key={dep.name} delay={i * 80}>
                <div className="relative rounded-xl border border-primary-500/20 bg-surface-card shadow-lg shadow-primary-500/5 p-5 flex flex-col h-full">
                  <div className="flex gap-0.5 mb-3">
                    {[1,2,3,4,5].map(s => <Star key={s} size={12} className="text-yellow-400 fill-yellow-400" />)}
                  </div>
                  <p className="text-sm text-[#8A8F98] italic leading-relaxed flex-1">&ldquo;{dep.quote}&rdquo;</p>
                  <div className="mt-4 pt-3 border-t border-slate-700/40">
                    <p className="text-sm font-semibold text-white">{dep.name}</p>
                    <p className="text-[11px] text-[#8A8F98]">{dep.desc}</p>
                  </div>
                </div>
              </FadeIn>
            ))}
          </div>
        </div>
      </section>

      {/* ============================================================ */}
      {/*  PRICING — value stack + 3 cards + urgency                     */}
      {/* ============================================================ */}
      <section id="pricing" className="py-12 sm:py-20 px-6">
        <div className="max-w-6xl mx-auto">
          <FadeIn>
            <h2 className="text-2xl sm:text-3xl md:text-4xl font-bold text-center mb-3">
              Mantén tu vida organizada, productiva y{" "}
              <AnimatedGradientText>centralizada en un solo lugar.</AnimatedGradientText>
            </h2>
            <p className="text-center text-[#8A8F98] mb-10 mt-2">
            </p>
          </FadeIn>

          {/* Value Stack */}
          <FadeIn>
            <div className="max-w-3xl mx-auto mb-10 rounded-2xl border border-slate-700/60 bg-surface-card overflow-hidden">
              <div className="px-5 py-4 bg-surface-elevated border-b border-slate-700/40">
                <p className="font-semibold text-center">Si lo vendiéramos por separado:</p>
              </div>
              <div className="divide-y divide-slate-700/30">
                {[
                  { item: "Hábitos gamificados (XP, rachas, 30 niveles)", price: "~$5/mes", icon: Target, color: "text-primary-400" },
                  { item: "Finanzas con IA que categoriza tus gastos", price: "~$5/mes", icon: DollarSign, color: "text-green-400" },
                  { item: "Nutrición fácil — registra por foto, plan personalizado, lista de compras", price: "~$7/mes", icon: Utensils, color: "text-orange-400" },
                  { item: "Tareas con prioridad, subtareas y recurrencia", price: "~$3/mes", icon: CheckSquare, color: "text-blue-400" },
                  { item: "Estudios con repetición espaciada + repasos programados solos", price: "~$5/mes", icon: GraduationCap, color: "text-indigo-400" },
                  { item: "Plan de entrenamiento personalizado + videos demostrativos", price: "~$4/mes", icon: Dumbbell, color: "text-red-400" },
                  { item: "WhatsApp bidireccional — comandos + notificaciones inteligentes", price: "~$5/mes", icon: MessageCircle, color: "text-green-400" },
                  { item: "Asistente de voz \"Lu\" con IA en tiempo real", price: "~$4/mes", icon: Mic, color: "text-[#FF2E9F]" },
                  { item: "App nativa para iPhone + Modo Enfoque que bloquea apps que distraen", price: "~$4/mes", icon: Lock, color: "text-[#FF2E9F]" },
                  { item: "Dashboard intuitivo y personalizable", price: "~$3/mes", icon: LayoutDashboard, color: "text-primary-400" },
                  { item: "Agenda integrada con Google Calendar", price: "~$3/mes", icon: Calendar, color: "text-purple-400" },
                  { item: "Pomodoro + Cuarto 3D + Social", price: "~$3/mes", icon: Timer, color: "text-cyan-400" },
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
                  <span className="text-sm font-semibold text-red-400">Total si lo compraras por separado:</span>
                  <span className="text-lg font-bold text-red-400 line-through">+$51/mes</span>
                </div>
              </div>
              <div className="px-5 py-4 bg-primary-500/5 border-t border-primary-500/20">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-primary-400">En Lumeon, todo esto por:</span>
                  <span className="text-lg font-bold text-primary-400">Desde {pricing?.approx ? pricing.annualPerMonth : "$3.99"}/mes</span>
                </div>
              </div>
            </div>
          </FadeIn>

          {/* Pricing — tarjeta única con selector de plan (port del diseño de /) */}
          <FadeIn>
            <h3 className="text-xl sm:text-2xl font-bold text-center mb-8 mt-2">
              Invierte en ti.{" "}
              <AnimatedGradientText>Menos que un café al día.</AnimatedGradientText>
            </h3>
          </FadeIn>

          {/* Billing cycle selector */}
          <FadeIn>
            <div className="flex items-center justify-center gap-2 mb-10">
              {([
                { key: "monthly" as const, label: "Mensual", badge: "Más accesible", badgeStyle: "bg-slate-500/80 text-white" },
                { key: "quarterly" as const, label: "Trimestral", badge: "Más popular", badgeStyle: "bg-green-500 text-white" },
                { key: "annual" as const, label: "Anual", badge: "Mejor valor", badgeStyle: "bg-yellow-500 text-black" },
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
                  {billingCycle === key && (
                    <span className={cn("absolute -top-2.5 left-1/2 -translate-x-1/2 px-2 py-0.5 text-[10px] font-bold rounded-full whitespace-nowrap", badgeStyle)}>{badge}</span>
                  )}
                  {key === "quarterly" && billingCycle !== "quarterly" && (
                    <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 px-2 py-0.5 bg-green-500/80 text-white text-[10px] font-bold rounded-full whitespace-nowrap">Más popular</span>
                  )}
                </button>
              ))}
            </div>
          </FadeIn>

          {pricing?.approx && (
            <p className="text-center text-sm text-[#8A8F98] -mt-4 mb-6 max-w-xl mx-auto">
              <span className="mr-1.5 text-base align-middle">{pricing.flag}</span>
              {pricing.notice}
            </p>
          )}

          {/* Pricing card — única */}
          <FadeIn delay={100}>
            <div className="max-w-lg mx-auto">
              <div className="rounded-2xl border-2 border-primary-500/50 bg-surface-card p-8 relative shadow-lg shadow-primary-500/10 animate-[pricingGlow_3s_ease-in-out_infinite]">
                <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-4 py-1 bg-primary-600 text-white text-xs font-semibold rounded-full flex items-center gap-1.5">
                  <Sparkles size={12} />
                  Precio de lanzamiento
                </div>

                <h3 className="text-xl font-bold mb-4">Lumeon Pro</h3>

                <div className="mb-8">
                  {billingCycle === "monthly" && (
                    <>
                      <div className="flex items-center gap-3 mb-3">
                        <Gift size={28} className="text-green-400 shrink-0" />
                        <div>
                          <p className="text-2xl font-bold text-green-400 leading-tight">7 días gratis</p>
                          <p className="text-xs text-green-400/70">sin cobro hoy</p>
                        </div>
                      </div>
                      <div className="flex items-baseline gap-1.5 mt-1">
                        <span className="text-lg font-semibold text-[#8A8F98]">después {pricing?.approx ? pricing.monthlyPerMonth : "$5.99"}</span>
                        <span className="text-[#8A8F98] text-sm">/mes</span>
                      </div>
                      <p className="text-xs text-[#8A8F98]/60 mt-1">{pricing?.approx ? pricing.monthlyPerDay : "~$0.20"}/día después de la prueba</p>
                    </>
                  )}
                  {billingCycle === "quarterly" && (
                    <>
                      <div className="flex items-baseline gap-2">
                        <span className="text-4xl font-bold">{pricing?.approx ? pricing.quarterlyPerMonth : "$4.99"}</span>
                        <span className="text-[#8A8F98]">/mes</span>
                        <span className="text-sm text-[#8A8F98] line-through">{pricing?.approx ? pricing.monthlyPerMonth : "$5.99"}</span>
                      </div>
                      <div className="flex items-center gap-2 mt-1">
                        <span className="text-sm text-[#8A8F98]">{pricing?.approx ? pricing.quarterlyTotal : "$14.99"} cobrado cada 3 meses</span>
                        <span className="text-xs bg-green-500/20 text-green-400 px-2 py-0.5 rounded-full font-semibold">Ahorra {pricing?.approx ? pricing.quarterlySavings : "$2.98"}</span>
                      </div>
                      <p className="text-xs text-orange-400 mt-2">{pricing?.approx ? pricing.quarterlyPerDay : "~$0.16"}/día</p>
                    </>
                  )}
                  {billingCycle === "annual" && (
                    <>
                      <div className="flex items-baseline gap-2">
                        <span className="text-4xl font-bold">{pricing?.approx ? pricing.annualPerMonth : "$3.99"}</span>
                        <span className="text-[#8A8F98]">/mes</span>
                        <span className="text-sm text-[#8A8F98] line-through">{pricing?.approx ? pricing.monthlyPerMonth : "$5.99"}</span>
                      </div>
                      <div className="flex items-center gap-2 mt-1">
                        <span className="text-sm text-[#8A8F98]">{pricing?.approx ? pricing.annualTotal : "$47.99"}/año</span>
                        <span className="text-xs bg-green-500/20 text-green-400 px-2 py-0.5 rounded-full font-semibold">4 meses gratis vs mensual</span>
                      </div>
                      <p className="text-xs text-orange-400 mt-2">{pricing?.approx ? pricing.annualPerDay : "~$0.13"}/día</p>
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
                    <><Gift size={17} className="mr-2" />Empezar 7 días gratis</>
                  ) : (
                    "Suscribirme ahora"
                  )}
                </button>
                <p className="text-center text-xs text-[#8A8F98] mt-3">
                  {billingCycle === "monthly" ? `Sin cobro hoy. Después ${pricing?.approx ? pricing.monthlyPerMonth : "$5.99"}/mes. Cancela cuando quieras.` : "Cancela cuando quieras. Garantía de 7 días."}
                </p>

                {/* Beneficios */}
                <div className="mt-6 pt-5 border-t border-slate-700/40 space-y-2.5">
                  {[
                    { icon: "🔥", benefit: "Rachas de hábitos diarios", problem: "ves “27 días sin fallar” — y ya no quieres parar" },
                    { icon: "📸", benefit: "Foto del plato → macros al instante", problem: "la IA estima calorías en segundos, sin pesar ni tablas" },
                    { icon: "💰", benefit: "Registra gastos por voz en WhatsApp", problem: "la IA categoriza todo y te muestra a dónde se va tu dinero" },
                    { icon: "✅", benefit: "Tareas con prioridad real", problem: "sabes qué hacer ahora — se acabaron las 40 pestañas abiertas" },
                    { icon: "📱", benefit: "Check-ins y alertas en WhatsApp", problem: "la app te encuentra — no necesitas acordarte de abrirla" },
                    { icon: "🏆", benefit: "XP por hábitos, comidas y agua", problem: "cada buena decisión suma puntos — sientes el progreso cada día" },
                    { icon: "🗓️", benefit: "Calendario + Google Calendar", problem: "tu agenda y tus hábitos en un solo lugar, sin duplicar nada" },
                    { icon: "🍅", benefit: "Pomodoro y cronómetro de trabajo", problem: "ves cuánto trabajaste de verdad hoy" },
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

          {/* Urgency — Founder Pricing */}
          <FadeIn delay={200}>
            <div className="max-w-3xl mx-auto mt-10 rounded-2xl border border-primary-500/30 bg-primary-500/5 p-6">
              <div className="flex items-start gap-4">
                <Lock size={22} className="text-primary-400 shrink-0 mt-0.5" />
                <div className="flex-1">
                  <h4 className="font-bold mb-2">Precio de fundador — solo para los primeros 200 suscriptores.</h4>
                  <p className="text-sm text-[#8A8F98] leading-relaxed mb-4">
                    Lumeon está en fase de lanzamiento. Quien se suscribe ahora congela el precio actual para siempre — incluso cuando suba para los nuevos usuarios. Cuando lleguemos a 200, el precio cambia.
                  </p>
                  {/* Progress bar */}
                  <div className="flex items-center justify-between text-xs text-[#8A8F98] mb-2">
                    <span>130 de 200 cupos ocupados</span>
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
              &ldquo;Probé Notion, Habitica, TickTick... Lumeon es la primera que uso todos los días.&rdquo; — Pedro R.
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
                ¿Tienes alguna duda antes de empezar?{" "}
                <a href="https://wa.me/5511940887781?text=Hola%2C%20tengo%20una%20duda%20sobre%20Lumeon" target="_blank" rel="noopener noreferrer" className="text-green-400 hover:text-green-300 underline underline-offset-2 font-medium">
                  Habla con nosotros por WhatsApp
                </a>
                {" "}o escríbenos a{" "}
                <a href="mailto:suporte@lumeonapp.com" className="text-primary-400 hover:text-primary-300 underline underline-offset-2 font-medium">
                  suporte@lumeonapp.com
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
                <h3 className="text-xl font-bold">¿No te gustó? Te devolvemos tu dinero. Sin dramas.</h3>
              </div>

              <div className="space-y-3 text-left max-w-lg mx-auto mb-5">
                {/* Block — Guarantee */}
                <div className="p-4 rounded-xl bg-surface-card border border-slate-700/40">
                  <div className="flex items-center gap-2 mb-2">
                    <ShieldCheck size={16} className="text-green-400 shrink-0" />
                    <p className="text-sm font-semibold">Mensual, Trimestral y Anual — 14 días de garantía</p>
                  </div>
                  <p className="text-sm text-[#8A8F98] leading-relaxed">14 días completos después de la compra. Si pides reembolso hasta el día 14: te devolvemos en 48h. Sin formularios, sin justificaciones, sin burocracia.</p>
                </div>
              </div>

              <div className="flex items-center justify-center gap-6 text-sm text-[#8A8F98]">
                <span className="flex items-center gap-1.5"><BadgeCheck size={14} className="text-green-400" /> Reembolso en 48h</span>
                <span className="flex items-center gap-1.5"><BadgeCheck size={14} className="text-green-400" /> 2 clics para cancelar</span>
              </div>

              {/* Block 3 — Security (separate) */}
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
              <span className="text-xs font-semibold tracking-widest text-[#8A8F98] uppercase">Por qué existe Lumeon</span>
              <div className="h-px flex-1 bg-gradient-to-l from-transparent to-slate-700/60" />
            </div>
          </FadeIn>

          <div className="flex flex-col sm:flex-row gap-8 sm:gap-12">
            <FadeIn>
              <div className="flex sm:flex-col items-center sm:items-center gap-4 sm:gap-3 shrink-0">
                <div className="w-28 h-28 sm:w-36 sm:h-36 rounded-2xl overflow-hidden border border-primary-500/30 shrink-0">
                  <Image src="/tales-pioli.jpg" alt="Tales Pioli — Fundador de Lumeon" width={144} height={144} className="w-full h-full object-cover object-top" />
                </div>
                <div className="sm:text-center">
                  <p className="font-semibold text-white text-sm">Tales Pioli</p>
                  <p className="text-xs text-[#8A8F98]">Fundador, 22 años</p>
                </div>
              </div>
            </FadeIn>

            <div className="flex-1 space-y-5 text-base leading-relaxed text-[#8A8F98]">
              <FadeIn>
                <p>El año pasado me abandoné durante 8 meses. Me despertaba después de las 14h, pasaba el día entero en el celular, viendo series, jugando videojuegos hasta la madrugada y CASI todos los días antes de dormir sentía una culpa inmensa y pensaba <span className="text-white italic">&ldquo;mañana empiezo&rdquo;</span> pero el mañana nunca era diferente...</p>
              </FadeIn>

              <FadeIn delay={60}>
                <p>Pero un día decidí levantarme. Empecé a correr, trabajaba 12-13-14 horas, meditaba, comía bien y ¡por fin había funcionado! Por 30 días... fallé un día, empecé a perder el ritmo y en dos semanas estaba estancado de nuevo. <span className="text-white font-medium">Ese ciclo se repitió tantas veces que empecé a creer que el problema era yo.</span></p>
              </FadeIn>

              <FadeIn delay={120}>
                <p>Intenté listar todas las tareas en las notas del celular, poner los compromisos en Google Calendar, pero recibía las notificaciones y simplemente las <span className="text-white italic">ignoraba</span>. Hasta que dejé de anotarlas...</p>
              </FadeIn>

              <FadeIn delay={180}>
                <div className="border-l-2 border-primary-500/50 pl-4 py-1 my-2">
                  <p className="text-white font-medium">Ahí entendí: el problema no era que yo me rindiera. Era que nada me impedía desaparecer. Nada insistía conmigo cuando dejaba de aparecer.</p>
                </div>
              </FadeIn>

              <FadeIn delay={240}>
                <p>Entonces paré lo que estaba haciendo y empecé a construir algo que no me dejara desaparecer, ¡algo que organizara todas las áreas de mi vida de forma fácil! Algo que me trajera de vuelta incluso en los días en que no quería abrir la app de notas ni la agenda.</p>
              </FadeIn>

              <FadeIn delay={300}>
                <p>Y 4 meses después, Lumeon existía. Ya perdí la cuenta de cuántas veces me olvidé de tomar mis medicamentos, pero los mensajes de Lumeon por WhatsApp me hicieron levantarme e ir a tomarlos.</p>
              </FadeIn>

              <FadeIn delay={360}>
                <p className="text-white font-medium">Lumeon no es una app que lancé. Es lo que yo quería que existiera cuando más lo necesitaba y no existía.</p>
              </FadeIn>
            </div>
          </div>
        </div>
      </section>

      {/* ============================================================ */}
      {/*  FAQ — expanded                                               */}
      {/* ============================================================ */}
      <section id="faq" className="py-12 sm:py-20 px-6">
        <div className="max-w-3xl mx-auto">
          <FadeIn>
            <h2 className="text-2xl sm:text-3xl md:text-4xl font-bold text-center mb-12">Preguntas frecuentes</h2>
          </FadeIn>

          <div className="space-y-3">
            {[
              {
                q: "¿Por qué necesitan mi tarjeta para una prueba gratuita?",
                a: "La tarjeta reserva tu acceso 100% completo a Lumeon Pro — todas las funciones, sin limitaciones. No cobramos nada en los primeros 7 días. Queremos que pruebes el producto real, no una versión demo recortada. $0 si cancelas antes del día 7. $5.99/mes empieza el día 8. Cancelación en 2 clics, sin hablar con soporte."
              },
              {
                q: "¿Cómo cancelo exactamente? ¿Tengo que hablar con alguien?",
                a: "No necesitas hablar con nadie. En la app: Perfil → Configuración → Suscripción → Cancelar plan. Listo en 2 clics. Después de cancelar, tu acceso continúa hasta el fin del período pago. Si cancelaste en la prueba (antes del día 7): el acceso termina y no pagas nada."
              },
              {
                q: "¿Cómo funciona la prueba de 7 días?",
                a: "Ingresas tu tarjeta al momento de suscribirte al plan mensual. Pero no hay cobro en los primeros 7 días. Si cancelas antes, no pagas nada. Si quieres continuar, el cobro empieza automáticamente el día 8. En los planes trimestral y anual el cobro es inmediato, pero tienes 14 días de garantía para pedir reembolso."
              },
              {
                q: "¿Esto es solo otra app de productividad?",
                a: "No. Las apps de productividad resuelven un pedazo del problema. Lumeon es un sistema integrado que conecta hábitos, finanzas, nutrición, tareas, entrenamientos, calendario y productividad en un solo lugar. Cuando registras una comida, eso alimenta tu dashboard. Cuando completas un hábito, ganas XP que cambia tu nivel y tu cuarto 3D. Todo se comunica entre sí."
              },
              {
                q: "¿Tengo que usar todos los módulos?",
                a: "No. Lumeon es modular. La mayoría de los usuarios empieza con 2 módulos — hábitos + tareas, o hábitos + finanzas. En menos de 10 minutos ya lo estás usando. El resto lo agregas a tu ritmo. Ningún módulo es obligatorio."
              },
              {
                q: "Ya intenté organizarme antes y no funcionó.",
                a: "Justamente por eso existe Lumeon. Las apps fragmentadas exigen disciplina en 5 lugares distintos. Lumeon centraliza todo y usa la gamificación para que la consistencia sea recompensada — no solo exigida. Rachas, XP, niveles y escudos crean un sistema que funciona con tu psicología, no en contra de ella."
              },
              {
                q: "¿Cómo funciona el módulo de finanzas?",
                a: "Registras tus gastos en segundos — por la app o mandando un audio por WhatsApp — y la IA los categoriza solita: supermercado, transporte, compras online y más. En 10 segundos ves en qué gastaste más este mes, sin planillas ni cálculos. Es control de gastos simple, rápido y con categorización automática."
              },
              {
                q: "No me siento cómodo dando mis datos financieros.",
                a: "No necesitas conectar ninguna cuenta bancaria. Tú registras tus gastos manualmente y nosotros nunca accedemos a tu banco. Tus datos van cifrados en tránsito (HTTPS) y en reposo. No vendemos ni compartimos tu información con nadie."
              },
              {
                q: "¿Cómo funciona la IA de nutrición?",
                a: "4 formas: foto del plato, código de barras, foto de la etiqueta o texto. La IA estima calorías, proteínas, carbohidratos y grasas en segundos. Es una estimación útil para el seguimiento diario — no sustituye orientación clínica, pero resuelve el problema de registrar comidas sin pesar ni tablas."
              },
              {
                q: "¿Funciona en el celular?",
                a: "Sí. Lumeon funciona en el navegador del celular con una interfaz totalmente optimizada para móvil. Todas las funciones disponibles en el escritorio también funcionan en el celular. Los recordatorios llegan por WhatsApp, así que nunca pierdes nada aunque no abras la app."
              },
              {
                q: "No quiero otra fuente de notificaciones.",
                a: "Las notificaciones de Lumeon por WhatsApp son totalmente configurables. Eliges cuáles recibir, en qué horarios, y puedes desactivar cualquiera en cualquier momento. El sistema usa inteligencia de timing — solo te avisa cuando tiene sentido, en los horarios que definiste. Y si prefieres no recibir ninguna, funciona perfectamente sin ellas."
              },
              {
                q: "¿Cómo hablo con ustedes si tengo una duda?",
                a: "WhatsApp: +55 11 94088-7781 (número del fundador). Email: suporte@lumeonapp.com. Respondemos en horario laboral, normalmente en menos de 2 horas."
              },
              {
                q: "No quiero obsesionarme con la comida.",
                a: "El módulo de nutrición de Lumeon fue pensado para dar perspectiva, no culpa. No tienes que registrar todas las comidas, no tienes que pesar los alimentos, y la IA no juzga tus elecciones. Es una herramienta de claridad: te muestra un panorama general para que tomes mejores decisiones, a tu ritmo. Si un día no registras nada, no pasa nada."
              },
              {
                q: "¿Cómo pido un reembolso?",
                a: "¡Muy fácil! Envía un mensaje por WhatsApp: +55 11 94088-7781 o escríbenos a suporte@lumeonapp.com pidiendo el reembolso. Te devolvemos en hasta 48h, sin preguntas y sin burocracia."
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
              Ya lo intentaste con post-its, planillas, 3 apps distintas y pura fuerza de voluntad.
            </p>
            <h2 className="text-2xl sm:text-4xl md:text-5xl font-bold mb-4 max-w-3xl mx-auto">
              La diferencia entre quien organiza su vida y quien se queda intentando es tener algo que{" "}
              <AnimatedGradientText>no te deja desaparecer.</AnimatedGradientText>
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
              Organizar mi vida ahora
            </button>
            <p className="mt-3 text-sm text-[#8A8F98]">
              7 días gratis en el plan mensual. 14 días de garantía en los demás. Cancela cuando quieras.
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs sm:text-sm text-[#8A8F98]">
              <span className="flex items-center gap-1.5"><Check size={14} className="text-primary-400" /> 12 módulos en un solo sistema</span>
              <span className="flex items-center gap-1.5"><Check size={14} className="text-primary-400" /> WhatsApp que te trae de vuelta</span>
              <span className="flex items-center gap-1.5"><Check size={14} className="text-primary-400" /> Precio de fundador congelado</span>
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
              <h3 className="text-xl font-bold mb-2">Antes de irte...</h3>
              <p className="text-[#8A8F98] mb-4 leading-relaxed">
                Tu rutina merece 7 días de prueba. Sin cobros, sin compromiso — cancela en cualquier momento antes del día 7.
              </p>
              <button
                onClick={() => { setShowExitIntent(false); handleCheckout("exit_intent_cta"); }}
                className="w-full px-6 py-3.5 bg-primary-600 text-white font-semibold rounded-xl hover:bg-primary-700 transition-colors shadow-lg shadow-primary-500/25 active:scale-[0.98] flex items-center justify-center gap-2"
              >
                <Gift size={18} />
                Probar 7 días sin pagar nada
              </button>
              <p className="text-xs text-[#8A8F98] mt-3">Tarjeta requerida. Cancela antes del día 7 = $0.</p>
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
            <a href="#features" className="hover:text-white transition-colors">Cómo funciona</a>
            <a href="#pricing" className="hover:text-white transition-colors">Precios</a>
            <a href="#faq" className="hover:text-white transition-colors">FAQ</a>
            <a href="/login" className="hover:text-white transition-colors">Entrar</a>
            <Link href="/privacidade" className="hover:text-white transition-colors">Privacidad</Link>
            <Link href="/termos" className="hover:text-white transition-colors">Términos</Link>
          </div>
          <p className="text-xs sm:text-sm text-[#8A8F98] flex items-center gap-1">
            2026 Lumeon · Hecho con <Heart size={12} className="text-primary-400" /> para el mundo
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
  { feat: "Finanzas con IA",             lumeon: true,  habitica: false,    ticktick: false,    mfp: false,    notion: false,    mobills: "Básico" },
  { feat: "Nutrición con IA",            lumeon: true,  habitica: false,    ticktick: false,    mfp: "Básico", notion: false,    mobills: false },
  { feat: "Entrenamientos personalizados", lumeon: true, habitica: false,   ticktick: false,    mfp: false,    notion: false,    mobills: false },
  { feat: "Entorno virtual 3D",          lumeon: true,  habitica: "Básico", ticktick: false,    mfp: false,    notion: false,    mobills: false },
  { feat: "Asistente de voz",            lumeon: true,  habitica: false,    ticktick: false,    mfp: false,    notion: false,    mobills: false },
  { feat: "WhatsApp integrado",          lumeon: true,  habitica: false,    ticktick: false,    mfp: false,    notion: false,    mobills: false },
  { feat: "Tareas + Subtareas",          lumeon: true,  habitica: true,     ticktick: true,     mfp: false,    notion: true,     mobills: false },
  { feat: "Agenda unificada",            lumeon: true,  habitica: false,    ticktick: true,     mfp: false,    notion: "Básico", mobills: false },
  { feat: "Dashboard unificado",         lumeon: true,  habitica: false,    ticktick: false,    mfp: false,    notion: "Básico", mobills: false },
  { feat: "Todo integrado en una sola app", lumeon: true, habitica: false,  ticktick: false,    mfp: false,    notion: false,    mobills: false },
];

function CellValue({ v, highlight }: { v: boolean | string; highlight?: boolean }) {
  if (v === true) return <Check size={18} className={cn("mx-auto", highlight ? "text-primary-400" : "text-green-400")} />;
  if (v === false) return <X size={18} className="mx-auto text-zinc-600" />;
  return <span className="text-yellow-400 text-xs font-medium">{v}</span>;
}
