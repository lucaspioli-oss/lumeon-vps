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
  Clock,
  TrendingUp,
  Settings,
  Droplets,
  Smartphone,
  MonitorSmartphone,
  GraduationCap,
  RotateCcw,
  Coins,
} from "lucide-react";
import { StudyMockup, FocusBlockerMockup } from "@/components/lp/lp-feature-mockups";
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
// AnimatedCounter já definido acima nos PREMIUM EFFECTS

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
/*  LANDING CLIENT K — variação da J sem o demo de voz in-app          */
/* ================================================================== */
export function LandingClientK() {
  const [showSticky, setShowSticky] = useState(false);
  const [billingCycle, setBillingCycle] = useState<PlanInterval>("monthly");
  const [selectedCheckoutPlan, setSelectedCheckoutPlan] = useState<PlanInterval | null>(null);
  const pendingSecretRef = useRef<Promise<string> | null>(null);

  // Mobile section: carousel de screenshots
  const [mobileSlide, setMobileSlide] = useState(0);
  const mobileScreens = useMemo(() => [
    { src: "/screenshots/dashboard-mobile.png", label: "Dashboard" },
    { src: "/screenshots/month-mobile.png", label: "Hábitos" },
    { src: "/screenshots/finance-mobile.png", label: "Finanças" },
    { src: "/screenshots/meals-mobile.png", label: "Nutrição" },
    { src: "/screenshots/training-mobile.png", label: "Treino" },
    { src: "/screenshots/agenda-mobile.png", label: "Agenda" },
    { src: "/screenshots/room-mobile.png", label: "Quarto 3D" },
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
      <LpTracker page="lp-j" />
      <StarryBackground />
      <BackgroundOrbs />

      {/* Nav — login (visível em mobile e desktop) */}
      <div className="fixed top-4 right-4 sm:right-6 z-50 flex items-center">
        <a href="/login" className="text-xs text-[#8A8F98] hover:text-white transition-colors px-3.5 py-1.5 rounded-full border border-white/10 bg-[#0B0F1A]/70 backdrop-blur-md hover:bg-white/5">
          Já tenho conta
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
                  <span>Para quem precisa de disciplina!</span>
                </div>
              </FadeIn>

              <FadeIn delay={80}>
                <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold leading-tight mb-5">
                  5 minutos por dia. Hábitos, finanças, agenda, alimentação e treinos...{" "}
                  <AnimatedGradientText>Tudo controlado por áudio no WhatsApp.</AnimatedGradientText>
                </h1>
              </FadeIn>

              <FadeIn delay={120}>
                <p className="text-xl sm:text-2xl text-[#C4B5FD] font-medium mb-6 max-w-xl mx-auto lg:mx-0 leading-relaxed">
                  O Lumeon junta tudo e te manda lembretes no WhatsApp na hora certa!
                </p>
              </FadeIn>

              {/* Social proof */}
              <FadeIn delay={200}>
                <p className="text-sm text-[#8A8F98] mt-6 max-w-md mx-auto lg:mx-0">
                  Resultado: Sua vida organizada com muita facilidade e sem esquecer mais de seus compromissos.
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
              Já passou por esse ciclo?
            </h2>
          </FadeIn>

          <div className="hidden sm:grid sm:grid-cols-4 gap-8 mb-12 mt-10">
            {[
              { icon: Rocket, color: "text-green-400", bg: "bg-green-500/10", border: "border-green-500/30", title: "Segunda", desc: "Você pensa: vou acordar cedo, treinar, comer direito e diz \"agora vai!\"" },
              { icon: AlertTriangle, color: "text-yellow-400", bg: "bg-yellow-500/10", border: "border-yellow-500/30", title: "Quarta", desc: "Já deixa de fazer algumas coisas, mas pensa \"amanhã eu recupero!\"" },
              { icon: X, color: "text-red-400", bg: "bg-red-500/10", border: "border-red-500/30", title: "Sexta", desc: "Deixa de fazer a maioria das coisas, a culpa vem e aquela voz diz: \"Semana que vem eu faço direito!\"" },
              { icon: RefreshCw, color: "text-zinc-400", bg: "bg-zinc-500/10", border: "border-zinc-500/30", title: "Repeat...", desc: "Semana que vem recomeça tudo, mesma promessa, mesmo final e você pensa: \"Talvez eu que não consiga me organizar mesmo...\"" },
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
                { icon: Rocket, color: "text-green-400", bg: "bg-green-500/10", border: "border-green-500/30", title: "Segunda", desc: "Você pensa: vou acordar cedo, treinar, comer direito e diz \"agora vai!\"" },
                { icon: AlertTriangle, color: "text-yellow-400", bg: "bg-yellow-500/10", border: "border-yellow-500/30", title: "Quarta", desc: "Já deixa de fazer algumas coisas, mas pensa \"amanhã eu recupero!\"" },
                { icon: X, color: "text-red-400", bg: "bg-red-500/10", border: "border-red-500/30", title: "Sexta", desc: "Deixa de fazer a maioria das coisas, a culpa vem e aquela voz diz: \"Semana que vem eu faço direito!\"" },
                { icon: RefreshCw, color: "text-zinc-400", bg: "bg-zinc-500/10", border: "border-zinc-500/30", title: "Repeat...", desc: "Semana que vem recomeça tudo, mesma promessa, mesmo final e você pensa: \"Talvez eu que não consiga me organizar mesmo...\"" },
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
                Esse ciclo não é culpa sua! É o que acontece quando não tem nada te mantendo{" "}
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-primary-400 to-[#00E5FF]">no que você se propôs!</span>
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
                Como o Lumeon te ajuda quando{" "}
                <AnimatedGradientText>todo o resto falha?</AnimatedGradientText>
              </h2>
              <p className="text-lg text-[#8A8F98] max-w-2xl mx-auto">
                O Lumeon foi feito pra não te deixar sumir.
              </p>
            </div>
          </FadeIn>

          <div className="max-w-xl mx-auto">
            <FadeIn>
              <div className="p-6 rounded-2xl bg-surface-card border border-slate-700/60 hover:border-green-500/30 transition-colors">
                <div className={cn("w-12 h-12 rounded-xl flex items-center justify-center border mb-4", "bg-green-500/10", "border-green-500/30")}>
                  <MessageCircle size={22} className="text-green-400" />
                </div>
                <h3 className="font-bold text-lg mb-2">Esquecimento</h3>
                <p className="text-sm text-red-400/80 mb-3">Nenhum outro app te busca de volta quando você some.</p>
                <p className="text-sm text-[#8A8F98] leading-relaxed mb-4">O Lumeon te manda no WhatsApp: <span className="text-white italic">&ldquo;Faz 30 minutos que você não tomou o remédio X, não se esqueça!&rdquo;</span> e você pode enviar comandos por texto ou áudio.</p>
                <div className="bg-[#111827] border border-slate-700/40 rounded-xl px-4 py-3">
                  <p className="text-xs text-[#8A8F98] mb-1">Exemplo:</p>
                  <p className="text-sm text-white italic">&ldquo;Marca na agenda médico dia 20 às 17h&rdquo;</p>
                </div>
              </div>
            </FadeIn>
          </div>

          <FadeIn delay={100}>
            <p className="text-center text-[#8A8F98] text-sm mt-8 max-w-lg mx-auto">
              O resultado: a distância entre &ldquo;não estou afim&rdquo; e &ldquo;já registrei&rdquo; cai de 15 minutos para 15 segundos.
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
                Configure em menos de 5 minutos
              </div>
              <h2 className="text-2xl sm:text-3xl md:text-4xl font-bold mb-4">
                De desorganizado pra disciplinado{" "}
                <AnimatedGradientText>em poucos minutos</AnimatedGradientText>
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
                title: "Escolha por onde quer começar",
                desc: "Quer só acompanhar hábitos? Começa por aí. Quer finanças e alimentação também? Sem problema! Tudo está liberado desde o início, mas você usa apenas o que quiser!",
              },
              {
                step: "02",
                icon: TrendingUp,
                color: "text-cyan-400",
                bg: "bg-cyan-500/10",
                border: "border-cyan-500/30",
                title: "Registre durante o seu dia",
                desc: "Tirou foto do almoço? Ele estima as calorias. Gastou no cartão ou mandou um pix? Já aparece automaticamente na aba de finanças. Tudo se conecta sozinho.",
              },
              {
                step: "03",
                icon: Zap,
                color: "text-yellow-400",
                bg: "bg-yellow-500/10",
                border: "border-yellow-500/30",
                title: "Quando você esquece o Lumeon te ajuda!",
                desc: "Esqueceu o remédio? No WhatsApp ele te lembra. Marcou um compromisso? Te avisa no WhatsApp algumas horas antes! Deixou de marcar um hábito? Te lembra de que o horário passou e você não cumpriu!",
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
                <AnimatedGradientText>Tudo que você precisa num único lugar.</AnimatedGradientText>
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
                  <h3 className="text-2xl font-bold mb-3">Finalmente você vai ter consistência no dia a dia</h3>
                  <p className="text-[#8A8F98] leading-relaxed">
                    Veja durante o mês de forma visual e intuitiva quais hábitos você está conseguindo cumprir e quais você está errando, e tenha finalmente uma forma visual de se manter constante!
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
                  <h3 className="text-2xl font-bold mb-3">Organize sua vida financeira em 10 segundos</h3>
                  <p className="text-[#8A8F98] leading-relaxed mb-4">
                    Conecte seus bancos com o Open Finance e o Lumeon categoriza cada gasto que você teve: supermercado, gasolina, compras online. Ele atualiza em tempo real, tudo no automático sem preencher nada. Em 10 segundos você sabe com o que mais gastou esse mês. Não quer conectar o banco? Funciona com lançamento manual também.
                  </p>
                  <div className="p-3 rounded-xl bg-green-500/5 border border-green-500/20 text-sm text-[#8A8F98]">
                    🔒 Dados criptografados · Conformidade com a LGPD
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
                  <h3 className="text-2xl font-bold mb-3">Mantenha sua rotina em dia sem perder tempo, Controle tudo pelo WhatsApp!</h3>
                  <p className="text-[#8A8F98] leading-relaxed mb-4">
                    Manda um áudio ou texto no WhatsApp e em 3 segundos você marca aquele hábito, coloca um compromisso na agenda, cria um lembrete, registra uma refeição. Fácil e Rápido!
                  </p>
                  <div className="flex flex-wrap gap-2 text-xs">
                    {["✅ Marcar hábito", "🍽️ Registrar refeição", "📅 Marcar na Agenda", "💰 Registrar gasto", "🔔 Criar um lembrete"].map((tag) => (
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
                  <h3 className="text-2xl font-bold mb-3">Cansou de contar caloria? Tira a foto e o Lumeon conta em 5 segundos.</h3>
                  <p className="text-[#8A8F98] leading-relaxed mb-4">
                    Tira uma foto do prato e a IA estima calorias e macros antes de você terminar de mastigar. Não sabe o que comer? Ela também gera um plano alimentar personalizado para o seu objetivo que já vem com lista de compras, estimativa de preço da lista, quantidades e variações de refeições.
                  </p>
                  <div className="flex flex-wrap gap-2 text-xs">
                    {["📸 Foto do prato", "✍️ Estima por texto", "🤖 Cria plano alimentar", "🛒 Lista de compras"].map((tag) => (
                      <span key={tag} className="px-3 py-1.5 bg-orange-500/10 border border-orange-500/20 rounded-full text-orange-400">{tag}</span>
                    ))}
                  </div>
                </div>
                <div className="w-full lg:w-[55%]">
                  <DesktopMockupVideo src="/screenshots/meals-desktop.mp4" />
                </div>
              </div>
            </FadeIn>

            {/* 5. Estudos (revisão espaçada) */}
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

            {/* 6. Dashboard */}
            <FadeIn>
              <div className="flex flex-col lg:flex-row-reverse items-start gap-10">
                {/* Feature: Quarto 3D */}
                <div className="w-full lg:w-[45%] lg:pt-6">
                  <div className="w-12 h-12 rounded-xl flex items-center justify-center mb-4 bg-primary-500/10">
                    <Castle size={24} className="text-primary-400" />
                  </div>
                  <h3 className="text-2xl font-bold mb-3">Seu progresso vira algo que você pode ver</h3>
                  <p className="text-[#8A8F98] leading-relaxed mb-4">
                    Toda ação realizada te dá XP e coins que você pode usar para comprar quartos novos e personagens novos. Suba de nível, colecione medalhas e decore seu ambiente 3D! Não é só decoração... é a prova visual de que você está evoluindo.
                  </p>
                  <div className="flex flex-wrap gap-2 text-xs">
                    {["⚡ XP & 30 Níveis", "🔥 Streaks protegidos", "🏰 Quarto 3D", "🪙 Coins & Loja", "🏅 Medalhas"].map((tag) => (
                      <span key={tag} className="px-3 py-1.5 bg-primary-500/10 border border-primary-500/20 rounded-full text-primary-400">{tag}</span>
                    ))}
                  </div>
                </div>
                <div className="w-full lg:w-[55%]">
                  <DesktopMockupVideo src="/screenshots/room-desktop.mp4" />
                </div>
              </div>
            </FadeIn>


          </div>

          {/* Secondary features grid */}
          <FadeIn>
            <div className="mt-16 pt-12 border-t border-slate-700/40">
              <p className="text-center text-[#8A8F98] text-sm mb-8">E muito mais!</p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                {[
                  { icon: Calendar, color: "text-purple-400", bg: "bg-purple-500/10", title: "Nunca perca um compromisso", desc: "Sincroniza com Google Calendar. Crie eventos mandando áudio no WhatsApp." },
                  { icon: Dumbbell, color: "text-red-400", bg: "bg-red-500/10", title: "Treine com plano da IA", desc: "Planos personalizados, timer de descanso, e XP por treino completado." },
                  { icon: Droplets, color: "text-cyan-400", bg: "bg-cyan-500/10", title: "Controle sua hidratação", desc: "Registre copos de água pelo app ou WhatsApp. Acompanhe quanto falta pra bater a meta do dia." },
                  { icon: Timer, color: "text-cyan-400", bg: "bg-cyan-500/10", title: "Pomodoro integrado para trabalho e estudos", desc: "Timer Pomodoro com ciclos personalizáveis. Ideal pra manter o foco nos estudos ou no trabalho. Acompanhe quanto tempo produziu no dia." },
                  { icon: Trophy, color: "text-blue-400", bg: "bg-blue-500/10", title: "Compete com amigos no ranking", desc: "Adicione amigos, acompanhe o progresso de cada um e dispute quem mantém a rotina mais consistente no ranking global." },
                  { icon: Pill, color: "text-pink-400", bg: "bg-pink-500/10", title: "Nunca esqueça um remédio", desc: "Configure horários e o Lumeon te avisa no WhatsApp quando você não tomou." },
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
                <p className="text-xs text-[#8A8F98]">Diversas funcionalidades todas integradas em um lugar só!</p>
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
      {/* Rewards section removida — gamificação agora está na feature do Quarto 3D */}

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
                Funciona no celular também.
              </h2>
              <p className="text-lg text-[#8A8F98] max-w-2xl mx-auto">
                Acesse pelo navegador do celular e adicione à tela inicial. Mesma experiência do desktop, otimizada para telas menores.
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

          {/* Vídeos de depoimento + Instagram — 4 enfileirados no desktop */}
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-10 max-w-6xl mx-auto">
            {[
              { src: "/depoimento-gabriel.mp4", poster: "/thumbnails/depoimento-gabriel.jpg", name: "Gabriel", desc: "Empreendedor, 26 anos — SP", quote: "Coloco meus compromissos na agenda apenas mandando áudio no WhatsApp e ele sempre me avisa com antecedência. Uso todo dia desde o primeiro." },
              { src: "/depoimento-jonas.mp4", poster: "/thumbnails/depoimento-jonas.jpg", name: "Jonas", desc: "Estudante de Engenharia, 23 anos — GO", quote: "Demorava um dia inteiro para preencher as minhas planilhas do financeiro... Hoje o Lumeon faz tudo no automático pra mim! Economizei 4h por semana." },
            ].map((dep, i) => (
              <FadeIn key={dep.name} delay={i * 80}>
                <div className="relative rounded-xl overflow-hidden border border-primary-500/20 bg-surface-card shadow-lg shadow-primary-500/5">
                  <video
                    src={dep.src}
                    controls
                    playsInline
                    preload="metadata"
                    poster={dep.poster}
                    className="w-full"
                    style={{ display: "block" }}
                  />
                  <div className="px-4 py-3 border-t border-slate-700/40">
                    <div className="flex items-center justify-between mb-1.5">
                      <div>
                        <p className="text-xs font-semibold text-white">{dep.name}</p>
                        <p className="text-[9px] text-[#8A8F98]">{dep.desc}</p>
                      </div>
                      <div className="flex gap-0.5">
                        {[1,2,3,4,5].map(s => <Star key={s} size={10} className="text-yellow-400 fill-yellow-400" />)}
                      </div>
                    </div>
                    <p className="text-[10px] text-[#8A8F98] italic leading-relaxed">&ldquo;{dep.quote}&rdquo;</p>
                  </div>
                </div>
              </FadeIn>
            ))}

            {/* Eduardo — carrossel com vídeo + prints */}
            <FadeIn delay={160}>
              <div className="relative rounded-xl overflow-hidden border border-primary-500/20 bg-surface-card shadow-lg shadow-primary-500/5">
                <div className="overflow-x-auto scrollbar-hide snap-x snap-mandatory flex">
                  <div className="snap-center shrink-0 w-full aspect-square">
                    <video
                      src="/depoimento-eduardo.mp4"
                      controls
                      playsInline
                      preload="metadata"
                      poster="/thumbnails/depoimento-eduardo.jpg"
                      className="w-full h-full object-cover"
                      style={{ display: "block" }}
                    />
                  </div>
                  <div className="snap-center shrink-0 w-full aspect-square overflow-hidden">
                    <Image src="/testimonials/edu-print-1.png" alt="Depoimento Eduardo - print 1" width={600} height={1299} className="w-full h-full object-cover object-top" />
                  </div>
                  <div className="snap-center shrink-0 w-full aspect-square overflow-hidden">
                    <Image src="/testimonials/edu-print-2.png" alt="Depoimento Eduardo - print 2" width={600} height={1299} className="w-full h-full object-cover object-top" />
                  </div>
                </div>
                <div className="absolute bottom-14 left-1/2 -translate-x-1/2 flex gap-1.5 z-10">
                  <div className="w-1.5 h-1.5 rounded-full bg-white/60" />
                  <div className="w-1.5 h-1.5 rounded-full bg-white/30" />
                  <div className="w-1.5 h-1.5 rounded-full bg-white/30" />
                </div>
                <div className="px-4 py-3 border-t border-slate-700/40">
                  <div className="flex items-center justify-between mb-1.5">
                    <div>
                      <p className="text-xs font-semibold text-white">Eduardo</p>
                      <p className="text-[9px] text-[#8A8F98]">Profissional de Marketing — SP</p>
                    </div>
                    <div className="flex gap-0.5">
                      {[1,2,3,4,5].map(s => <Star key={s} size={10} className="text-yellow-400 fill-yellow-400" />)}
                    </div>
                  </div>
                  <p className="text-[9px] text-[#8A8F98]">Arraste para ver mais →</p>
                </div>
              </div>
            </FadeIn>

            {/* Instagram — 4º bloco da linha */}
            <FadeIn delay={240}>
              <div className="relative rounded-xl overflow-hidden border border-primary-500/20 bg-surface-card shadow-lg shadow-primary-500/5">
                <div className="w-full aspect-square overflow-hidden bg-surface-elevated">
                  <Image src="/testimonials/dep-insta.png" alt="Depoimento via Instagram" width={1170} height={1531} className="w-full h-full object-cover object-top" unoptimized />
                </div>
                <div className="px-4 py-3 border-t border-slate-700/40">
                  <div className="flex items-center justify-between mb-1.5">
                    <div>
                      <p className="text-xs font-semibold text-white">Via Instagram</p>
                      <p className="text-[9px] text-[#8A8F98]">Mensagem recebida nas redes</p>
                    </div>
                    <div className="flex gap-0.5">
                      {[1,2,3,4,5].map(s => <Star key={s} size={10} className="text-yellow-400 fill-yellow-400" />)}
                    </div>
                  </div>
                </div>
              </div>
            </FadeIn>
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
              Mantenha sua vida organizada, produtiva e{" "}
              <AnimatedGradientText>centralizada em um lugar só!</AnimatedGradientText>
            </h2>
            <p className="text-center text-[#8A8F98] mb-10 mt-2">
            </p>
          </FadeIn>

          {/* Value Stack */}
          <FadeIn>
            <div className="max-w-3xl mx-auto mb-10 rounded-2xl border border-slate-700/60 bg-surface-card overflow-hidden">
              <div className="px-5 py-4 bg-surface-elevated border-b border-slate-700/40">
                <p className="font-semibold text-center">Se vendêssemos separado:</p>
              </div>
              <div className="divide-y divide-slate-700/30">
                {[
                  { item: "Hábitos gamificados com XP, streaks e 30 níveis", price: "~R$25/mês", icon: Target, color: "text-primary-400" },
                  { item: "Finanças + Open Finance com IA categorizando gastos", price: "~R$25/mês", icon: DollarSign, color: "text-green-400" },
                  { item: "Nutrição facilitada — Registre por foto, Plano Personalizado, Lista de compras", price: "~R$35/mês", icon: Utensils, color: "text-orange-400" },
                  { item: "Tarefas com prioridade, subtarefas e recorrência", price: "~R$15/mês", icon: CheckSquare, color: "text-blue-400" },
                  { item: "Estudos com revisão espaçada + revisões agendadas sozinhas", price: "~R$25/mês", icon: GraduationCap, color: "text-indigo-400" },
                  { item: "Plano de treino personalizado, vídeos demonstração dos exercícios", price: "~R$20/mês", icon: Dumbbell, color: "text-red-400" },
                  { item: "WhatsApp bidirecional — comandos + notificações inteligentes", price: "~R$24,90/mês", icon: MessageCircle, color: "text-green-400" },
                  { item: "Assistente de voz \"Lu\" com IA em tempo real", price: "~R$19,90/mês", icon: Mic, color: "text-[#FF2E9F]" },
                  { item: "App nativo iOS + Modo Foco que bloqueia apps que distraem", price: "~R$20/mês", icon: Lock, color: "text-[#FF2E9F]" },
                  { item: "Dashboard intuitivo e personalizável", price: "~R$14,90/mês", icon: LayoutDashboard, color: "text-primary-400" },
                  { item: "Agenda integrada com Google Calendar", price: "~R$14,90/mês", icon: Calendar, color: "text-purple-400" },
                  { item: "Pomodoro + Quarto 3D + Social", price: "~R$14,90/mês", icon: Timer, color: "text-cyan-400" },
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
                  <span className="text-lg font-bold text-red-400 line-through">+R$254/mês</span>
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

          {/* Pricing — card único com seletor de plano */}
          <FadeIn>
            <h3 className="text-xl sm:text-2xl font-bold text-center mb-8 mt-2">
              Invista em você.{" "}
              <AnimatedGradientText>Menos que um café por dia.</AnimatedGradientText>
            </h3>
          </FadeIn>

          {/* Billing cycle selector */}
          <FadeIn>
            <div className="flex items-center justify-center gap-2 mb-10">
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
                  {billingCycle === key && (
                    <span className={cn("absolute -top-2.5 left-1/2 -translate-x-1/2 px-2 py-0.5 text-[10px] font-bold rounded-full whitespace-nowrap", badgeStyle)}>{badge}</span>
                  )}
                  {key === "quarterly" && billingCycle !== "quarterly" && (
                    <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 px-2 py-0.5 bg-green-500/80 text-white text-[10px] font-bold rounded-full whitespace-nowrap">Mais popular</span>
                  )}
                </button>
              ))}
            </div>
          </FadeIn>

          {/* Pricing card único */}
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
                        <span className="text-lg font-semibold text-[#8A8F98]">depois R$29,90</span>
                        <span className="text-[#8A8F98] text-sm">/mês</span>
                      </div>
                      <p className="text-xs text-[#8A8F98]/60 mt-1">R$0,99/dia após o trial</p>
                    </>
                  )}
                  {billingCycle === "quarterly" && (
                    <>
                      <div className="flex items-baseline gap-2">
                        <span className="text-4xl font-bold">R$24,90</span>
                        <span className="text-[#8A8F98]">/mês</span>
                        <span className="text-sm text-[#8A8F98] line-through">R$29,90</span>
                      </div>
                      <div className="flex items-center gap-2 mt-1">
                        <span className="text-sm text-[#8A8F98]">R$74,90 cobrado a cada 3 meses</span>
                        <span className="text-xs bg-green-500/20 text-green-400 px-2 py-0.5 rounded-full font-semibold">Economize R$14,80</span>
                      </div>
                      <p className="text-xs text-orange-400 mt-2">R$0,83/dia</p>
                    </>
                  )}
                  {billingCycle === "annual" && (
                    <>
                      <div className="flex items-baseline gap-2">
                        <span className="text-4xl font-bold">R$19,90</span>
                        <span className="text-[#8A8F98]">/mês</span>
                        <span className="text-sm text-[#8A8F98] line-through">R$79,90</span>
                      </div>
                      <div className="flex items-center gap-2 mt-1">
                        <span className="text-sm text-[#8A8F98]">R$238,80/ano</span>
                        <span className="text-xs bg-green-500/20 text-green-400 px-2 py-0.5 rounded-full font-semibold">75% de desconto</span>
                      </div>
                      <p className="text-xs text-orange-400 mt-2">R$0,66/dia</p>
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
                  {billingCycle === "monthly" ? "Sem cobrança agora. Depois R$29,90/mês. Cancele quando quiser." : "Cancele quando quiser. Garantia de 7 dias."}
                </p>

                {/* Benefícios */}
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
                <h3 className="text-xl font-bold">Não gostou? Devolvemos seu dinheiro. Sem drama.</h3>
              </div>

              <div className="space-y-3 text-left max-w-lg mx-auto mb-5">
                {/* Block — Guarantee */}
                <div className="p-4 rounded-xl bg-surface-card border border-slate-700/40">
                  <div className="flex items-center gap-2 mb-2">
                    <ShieldCheck size={16} className="text-green-400 shrink-0" />
                    <p className="text-sm font-semibold">Mensal, Trimestral e Anual — 14 dias de garantia</p>
                  </div>
                  <p className="text-sm text-[#8A8F98] leading-relaxed">14 dias completos após a compra. Pediu reembolso até o 14º dia: devolvemos em 48h. Sem formulário, sem justificativa, sem burocracia.</p>
                </div>
              </div>

              <div className="flex items-center justify-center gap-6 text-sm text-[#8A8F98]">
                <span className="flex items-center gap-1.5"><BadgeCheck size={14} className="text-green-400" /> Reembolso em 48h</span>
                <span className="flex items-center gap-1.5"><BadgeCheck size={14} className="text-green-400" /> 2 cliques para cancelar</span>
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
              <span className="text-xs font-semibold tracking-widest text-[#8A8F98] uppercase">Por que o Lumeon existe</span>
              <div className="h-px flex-1 bg-gradient-to-l from-transparent to-slate-700/60" />
            </div>
          </FadeIn>

          <div className="flex flex-col sm:flex-row gap-8 sm:gap-12">
            <FadeIn>
              <div className="flex sm:flex-col items-center sm:items-center gap-4 sm:gap-3 shrink-0">
                <div className="w-28 h-28 sm:w-36 sm:h-36 rounded-2xl overflow-hidden border border-primary-500/30 shrink-0">
                  <Image src="/tales-pioli.jpg" alt="Tales Pioli — Fundador do Lumeon" width={144} height={144} className="w-full h-full object-cover object-top" />
                </div>
                <div className="sm:text-center">
                  <p className="font-semibold text-white text-sm">Tales Pioli</p>
                  <p className="text-xs text-[#8A8F98]">Fundador, 22 anos</p>
                </div>
              </div>
            </FadeIn>

            <div className="flex-1 space-y-5 text-base leading-relaxed text-[#8A8F98]">
              <FadeIn>
                <p>Ano passado eu me abandonei por 8 meses. Acordava depois das 14h, passava o dia inteiro no celular, vendo série, jogando videogame até de madrugada e QUASE todo dia antes de dormir eu sentia uma culpa imensa e pensava <span className="text-white italic">&ldquo;amanhã eu começo&rdquo;</span> mas o amanhã nunca era diferente...</p>
              </FadeIn>

              <FadeIn delay={60}>
                <p>Mas um dia decidi me levantar. Comecei a correr, trabalhava 12-13-14 horas, meditava, comia direito e finalmente tinha funcionado! Por 30 dias... eu falhei um dia, comecei a perder o ritmo e em duas semanas estava estagnado de novo. <span className="text-white font-medium">Esse ciclo repetiu tantas vezes que eu comecei a achar que o problema era eu.</span></p>
              </FadeIn>

              <FadeIn delay={120}>
                <p>Tentei listar todas tarefas no bloco de notas do celular, colocar os compromissos no Google Agenda, mas eu recebia as notificações e simplesmente <span className="text-white italic">ignorava</span>. Até que eu parei de colocar...</p>
              </FadeIn>

              <FadeIn delay={180}>
                <div className="border-l-2 border-primary-500/50 pl-4 py-1 my-2">
                  <p className="text-white font-medium">Aí entendi: o problema não era eu desistir. Era que nada me impedia de sumir. Nada insistia comigo quando eu parava de aparecer.</p>
                </div>
              </FadeIn>

              <FadeIn delay={240}>
                <p>Então parei o que estava fazendo e comecei a construir algo que não me deixasse sumir, algo que organizasse todas áreas da minha vida de forma fácil! Algo que me puxasse de volta mesmo nos dias em que eu não queria abrir app de notas ou agenda.</p>
              </FadeIn>

              <FadeIn delay={300}>
                <p>E 4 meses depois, o Lumeon existia. Já perdi a conta de quantas vezes esqueci de tomar os meus remédios mas as mensagens no WhatsApp do Lumeon me fizeram levantar e ir tomar.</p>
              </FadeIn>

              <FadeIn delay={360}>
                <p className="text-white font-medium">O Lumeon não é um app que eu lancei. É o que eu queria que existisse quando eu mais precisei e que não existia.</p>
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
                a: "WhatsApp: +55 11 94088-7781 (número do fundador). E-mail: suporte@lumeonapp.com. Respondemos em horário comercial, geralmente em menos de 2 horas."
              },
              {
                q: "Nao quero obsessao com comida.",
                a: "O modulo de nutricao do Lumeon foi pensado para dar nocao, nao culpa. Voce nao precisa registrar todas as refeicoes, nao precisa pesar alimentos, e a IA nao moraliza escolhas. E uma ferramenta de clareza: te mostra um panorama geral para voce tomar decisoes melhores, no seu ritmo. Se um dia voce nao registrar nada, nao acontece nada."
              },
              {
                q: "Como peço reembolso?",
                a: "Simples! Envie uma mensagem no WhatsApp: +55 11 94088-7781 ou mande um e-mail para suporte@lumeonapp.com pedindo o reembolso. Devolvemos em até 48h, sem perguntas e sem burocracia."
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
            <a href="#pricing" className="hover:text-white transition-colors">Preços</a>
            <a href="#faq" className="hover:text-white transition-colors">FAQ</a>
            <a href="/login" className="hover:text-white transition-colors">Entrar</a>
            <Link href="/privacidade" className="hover:text-white transition-colors">Privacidade</Link>
            <Link href="/termos" className="hover:text-white transition-colors">Termos</Link>
            <Link href="/institucional" className="hover:text-white transition-colors">A empresa</Link>
          </div>
          <div className="text-xs sm:text-sm text-[#8A8F98] text-center md:text-right">
            <p className="flex items-center justify-center gap-1 md:justify-end">
              © 2026 Lumeon · Feito com <Heart size={12} className="text-primary-400" /> no Brasil
            </p>
            <p className="mt-1 text-xs">
              Lumeon é um produto da Vivid Digital Ltda · CNPJ 50.313.798/0001-08
            </p>
          </div>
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
