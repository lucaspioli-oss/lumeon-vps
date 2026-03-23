"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  Brain,
  ArrowLeft,
  Check,
  Sparkles,
  TrendingDown,
  AlertTriangle,
  Zap,
  DollarSign,
  Utensils,
  Target,
  Flame,
  ChevronRight,
  Share2,
  Castle,
  MessageCircle,
  Timer,
  Trophy,
} from "lucide-react";

/* ─────────────────────────────────────────────────────────────── */
/*  QUESTIONS                                                      */
/* ─────────────────────────────────────────────────────────────── */

const questions = [
  {
    question: "Quantos apps você usa para se organizar?",
    subtitle: "Hábitos, finanças, comida, tarefas, calendário...",
    options: [
      { label: "1 ou 2", emoji: "📱" },
      { label: "3 ou 4", emoji: "📲" },
      { label: "5 ou mais", emoji: "🤯" },
    ],
    weights: [1, 2, 3],
    area: "ferramentas" as const,
  },
  {
    question: "Com que frequência você abandona um app novo?",
    subtitle: "Seja honesto — todo mundo faz isso.",
    options: [
      { label: "Raramente abandono", emoji: "💪" },
      { label: "Às vezes, depois de umas semanas", emoji: "😅" },
      { label: "Quase sempre, em poucos dias", emoji: "💀" },
    ],
    weights: [1, 2, 3],
    area: "consistência" as const,
  },
  {
    question: "Você sabe exatamente quanto gastou no último mês?",
    subtitle: "Não vale chutar.",
    options: [
      { label: "Sei com precisão", emoji: "📊" },
      { label: "Tenho uma ideia geral", emoji: "🤔" },
      { label: "Não faço a menor ideia", emoji: "🫣" },
    ],
    weights: [1, 2, 3],
    area: "finanças" as const,
  },
  {
    question: "Como está seu controle sobre alimentação?",
    subtitle: "Calorias, macros, qualidade da comida...",
    options: [
      { label: "Acompanho de perto", emoji: "🥗" },
      { label: "Tenho noção geral", emoji: "🍕" },
      { label: "Como o que aparece", emoji: "🎰" },
    ],
    weights: [1, 2, 3],
    area: "alimentação" as const,
  },
  {
    question: "Qual dessas frases mais te descreve?",
    subtitle: "Escolha a que doer mais.",
    options: [
      { label: "Sou organizado, mas cansado de tantas ferramentas", emoji: "😤" },
      { label: "Começo empolgado e perco o ritmo", emoji: "📉" },
      { label: "Quero começar mas não sei por onde", emoji: "🧭" },
    ],
    weights: [1, 2, 3],
    area: "consistência" as const,
  },
  {
    question: "O que mais te frustra na sua rotina?",
    subtitle: "A raiz do problema.",
    options: [
      { label: "Não vejo meu progresso em lugar nenhum", emoji: "👻" },
      { label: "Não consigo ser consistente", emoji: "🔄" },
      { label: "Perco a motivação rápido demais", emoji: "🪫" },
    ],
    weights: [1, 2, 3],
    area: "motivação" as const,
  },
];

/* ─────────────────────────────────────────────────────────────── */
/*  SCORING & RESULTS CONFIG                                       */
/* ─────────────────────────────────────────────────────────────── */

type ScoreRange = "organizado" | "fragmentado" | "caotico";

function getScoreRange(score: number): ScoreRange {
  if (score <= 9) return "organizado";
  if (score <= 13) return "fragmentado";
  return "caotico";
}

const rangeConfig: Record<
  ScoreRange,
  {
    title: string;
    emoji: string;
    color: string;
    gradient: string;
    glowColor: string;
    ringColor: string;
    bgAccent: string;
    description: string;
    verdict: string;
  }
> = {
  organizado: {
    title: "Organizado, mas limitado",
    emoji: "🟢",
    color: "#22C55E",
    gradient: "from-green-500 to-emerald-400",
    glowColor: "rgba(34, 197, 94, 0.3)",
    ringColor: "#22C55E",
    bgAccent: "bg-green-500/5",
    description:
      "Você tem mais controle que a maioria. Mas provavelmente gasta energia demais gerenciando ferramentas em vez de viver. Com um sistema unificado, essa energia volta pra você.",
    verdict: "Você não precisa de mais disciplina. Precisa de menos ferramentas.",
  },
  fragmentado: {
    title: "Fragmentado",
    emoji: "🟡",
    color: "#F59E0B",
    gradient: "from-amber-500 to-yellow-400",
    glowColor: "rgba(245, 158, 11, 0.3)",
    ringColor: "#F59E0B",
    bgAccent: "bg-amber-500/5",
    description:
      "Você tenta se organizar — e isso já te coloca na frente. Mas sem um sistema que conecte tudo, cada esforço se perde sozinho. O padrão: começa, engaja uns dias, abandona.",
    verdict: "O problema não é motivação. É arquitetura.",
  },
  caotico: {
    title: "Caótico",
    emoji: "🔴",
    color: "#EF4444",
    gradient: "from-red-500 to-orange-400",
    glowColor: "rgba(239, 68, 68, 0.3)",
    ringColor: "#EF4444",
    bgAccent: "bg-red-500/5",
    description:
      "Sua rotina não tem estrutura e você sabe disso. Cada tentativa de organização acaba em frustração porque as ferramentas exigem uma disciplina que a própria falta de estrutura impede.",
    verdict: "Você não precisa de força de vontade. Precisa de um sistema.",
  },
};

const insightCards: Record<
  string,
  { icon: typeof Brain; color: string; bg: string; title: string; text: string }
> = {
  ferramentas: {
    icon: AlertTriangle,
    color: "text-amber-400",
    bg: "bg-amber-500/10",
    title: "Sobrecarga de ferramentas",
    text: "Múltiplos apps = múltiplas falhas. A energia vai pra manter ferramentas, não pra viver melhor.",
  },
  consistência: {
    icon: TrendingDown,
    color: "text-red-400",
    bg: "bg-red-500/10",
    title: "Ciclo de abandono",
    text: "Começa motivado, perde ritmo, desiste, repete. O padrão se quebra com recompensa, não com culpa.",
  },
  finanças: {
    icon: DollarSign,
    color: "text-green-400",
    bg: "bg-green-500/10",
    title: "Finanças invisíveis",
    text: "Sem ver pra onde o dinheiro vai, cada decisão financeira é um chute no escuro.",
  },
  alimentação: {
    icon: Utensils,
    color: "text-orange-400",
    bg: "bg-orange-500/10",
    title: "Alimentação sem dados",
    text: "Impossível melhorar o que não se mede. Uma IA que estima macros por foto muda essa equação.",
  },
  motivação: {
    icon: Flame,
    color: "text-primary-400",
    bg: "bg-primary-500/10",
    title: "Motivação em queda livre",
    text: "Sem feedback visível do seu progresso, o cérebro para de cooperar. Gamificação resolve isso.",
  },
};

function getWeakAreas(answers: Record<number, number>) {
  const areaScores: Record<string, { total: number; max: number }> = {};
  questions.forEach((q, i) => {
    const answer = answers[i];
    if (answer === undefined) return;
    if (!areaScores[q.area]) areaScores[q.area] = { total: 0, max: 0 };
    areaScores[q.area].total += q.weights[answer];
    areaScores[q.area].max += 3;
  });
  return Object.entries(areaScores)
    .map(([area, { total, max }]) => ({ area, ratio: total / max }))
    .sort((a, b) => b.ratio - a.ratio)
    .slice(0, 3);
}

const solutionItems = [
  { icon: Target, text: "Hábitos, finanças, nutrição, tarefas e agenda — um único app" },
  { icon: Sparkles, text: "XP, níveis, streaks e recompensas por cada dia consistente" },
  { icon: DollarSign, text: "Open Finance + IA analisando seus gastos automaticamente" },
  { icon: Utensils, text: "Foto da refeição → calorias e macros estimados por IA" },
  { icon: MessageCircle, text: "Lembretes inteligentes via WhatsApp na hora certa" },
  { icon: Castle, text: "Quarto 3D que evolui com seu progresso real" },
];

/* ─────────────────────────────────────────────────────────────── */
/*  ANIMATED NUMBER                                                */
/* ─────────────────────────────────────────────────────────────── */

function AnimatedScore({ target, color }: { target: number; color: string }) {
  const [current, setCurrent] = useState(0);
  useEffect(() => {
    let frame = 0;
    const duration = 40;
    const interval = setInterval(() => {
      frame++;
      const progress = Math.min(frame / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setCurrent(Math.round(eased * target));
      if (frame >= duration) clearInterval(interval);
    }, 30);
    return () => clearInterval(interval);
  }, [target]);

  return (
    <span className="text-5xl font-black tabular-nums" style={{ color }}>
      {current}
    </span>
  );
}

/* ─────────────────────────────────────────────────────────────── */
/*  MAIN COMPONENT                                                 */
/* ─────────────────────────────────────────────────────────────── */

export function QuizClient() {
  const [step, setStep] = useState(0); // 0=intro, 1-6=questions, 7=calc, 8=results
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [transitioning, setTransitioning] = useState(false);
  const [direction, setDirection] = useState<"forward" | "back">("forward");
  const [showResults, setShowResults] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const totalQuestions = questions.length;

  const handleAnswer = useCallback(
    (questionIndex: number, optionIndex: number) => {
      setAnswers((prev) => ({ ...prev, [questionIndex]: optionIndex }));
      setTimeout(() => {
        setDirection("forward");
        setTransitioning(true);
        setTimeout(() => {
          if (questionIndex === totalQuestions - 1) {
            setStep(totalQuestions + 1);
          } else {
            setStep(questionIndex + 2);
          }
          setTransitioning(false);
        }, 250);
      }, 350);
    },
    [totalQuestions],
  );

  const handleBack = useCallback(() => {
    if (step <= 1) {
      setStep(0);
      return;
    }
    setDirection("back");
    setTransitioning(true);
    setTimeout(() => {
      setStep(step - 1);
      setTransitioning(false);
    }, 250);
  }, [step]);

  // Auto-advance from calculating → results
  useEffect(() => {
    if (step === totalQuestions + 1) {
      const timer = setTimeout(() => {
        setStep(totalQuestions + 2);
        // Stagger results reveal
        setTimeout(() => setShowResults(true), 300);
      }, 2800);
      return () => clearTimeout(timer);
    }
  }, [step, totalQuestions]);

  const score = Object.entries(answers).reduce((sum, [qIdx, aIdx]) => {
    return sum + questions[Number(qIdx)].weights[aIdx];
  }, 0);

  const range = getScoreRange(score);
  const config = rangeConfig[range];
  const weakAreas = getWeakAreas(answers);
  const percentage = Math.round((score / 18) * 100);

  const handleShare = async () => {
    const url = `${window.location.origin}/quiz?r=${range}&s=${score}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: "Meu diagnóstico Lumeon", url });
      } else {
        await navigator.clipboard.writeText(url);
        alert("Link copiado!");
      }
    } catch {
      /* user cancelled */
    }
  };

  /* ───── INTRO ───── */
  if (step === 0) {
    return (
      <div className="min-h-[100dvh] bg-surface-base flex flex-col relative overflow-hidden">
        {/* Ambient glow */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[600px] h-[600px] rounded-full bg-primary-500/8 blur-[120px] pointer-events-none" />

        <header className="relative z-10 p-5 sm:p-6">
          <Link href="/welcome" className="inline-block">
            <Image src="/logo-lumeon.png" alt="Lumeon" width={600} height={122} className="h-6 w-auto" priority />
          </Link>
        </header>

        <main className="relative z-10 flex-1 flex items-center justify-center px-5 pb-20">
          <div className="max-w-md w-full text-center space-y-10">
            {/* Icon cluster */}
            <div className="relative mx-auto w-28 h-28">
              <div
                className="absolute inset-0 rounded-3xl rotate-6 opacity-60"
                style={{ background: "linear-gradient(135deg, #8B5CF6 0%, #00E5FF 100%)" }}
              />
              <div
                className="relative w-full h-full rounded-3xl flex items-center justify-center"
                style={{ background: "linear-gradient(135deg, #8B5CF6 0%, #7C3AED 100%)" }}
              >
                <Brain className="w-14 h-14 text-white" />
              </div>
              {/* Floating particles */}
              <div className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-neon-blue/30 animate-pulse" />
              <div className="absolute -bottom-1 -left-3 w-4 h-4 rounded-full bg-primary-400/40 animate-pulse" style={{ animationDelay: "1s" }} />
            </div>

            <div className="space-y-4">
              <h1 className="text-3xl sm:text-4xl font-black text-white leading-tight">
                Qual o seu nível de{" "}
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-primary-400 to-[#00E5FF]">
                  organização pessoal?
                </span>
              </h1>
              <p className="text-[#8A8F98] text-base sm:text-lg leading-relaxed max-w-sm mx-auto">
                6 perguntas rápidas. Resultado personalizado. Descubra o que está travando sua consistência.
              </p>
            </div>

            <div className="space-y-4">
              <button
                onClick={() => setStep(1)}
                className="group w-full sm:w-auto px-10 py-4.5 rounded-2xl font-bold text-white text-lg transition-all duration-300 hover:scale-[1.03] active:scale-[0.97] relative overflow-hidden"
                style={{
                  background: "linear-gradient(135deg, #8B5CF6 0%, #7C3AED 100%)",
                  boxShadow: "0 0 30px rgba(139, 92, 246, 0.4), 0 4px 20px rgba(139, 92, 246, 0.2)",
                }}
              >
                <span className="relative z-10 flex items-center justify-center gap-2">
                  Começar diagnóstico
                  <ChevronRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
                </span>
              </button>

              <p className="text-[#8A8F98] text-sm flex items-center justify-center gap-2">
                <Timer className="w-3.5 h-3.5" />
                Leva menos de 2 minutos
              </p>
            </div>
          </div>
        </main>
      </div>
    );
  }

  /* ───── CALCULATING ───── */
  if (step === totalQuestions + 1) {
    return (
      <div className="min-h-[100dvh] bg-surface-base flex items-center justify-center px-5">
        <div className="text-center space-y-8">
          {/* Pulsing brain */}
          <div className="relative mx-auto w-20 h-20">
            <div className="absolute inset-0 rounded-2xl bg-primary-500/20 animate-ping" style={{ animationDuration: "1.5s" }} />
            <div
              className="relative w-full h-full rounded-2xl flex items-center justify-center"
              style={{ background: "linear-gradient(135deg, #8B5CF6 0%, #7C3AED 100%)" }}
            >
              <Brain className="w-10 h-10 text-white" />
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-white text-xl font-bold">Analisando suas respostas...</p>
            <p className="text-[#8A8F98] text-sm">Cruzando dados de 6 áreas da sua vida</p>
          </div>

          {/* Progress dots */}
          <div className="flex items-center justify-center gap-2">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="w-2.5 h-2.5 rounded-full bg-primary-500"
                style={{
                  animation: "pulse 1.2s ease-in-out infinite",
                  animationDelay: `${i * 0.3}s`,
                }}
              />
            ))}
          </div>
        </div>
      </div>
    );
  }

  /* ───── RESULTS ───── */
  if (step === totalQuestions + 2) {
    return (
      <div className="min-h-[100dvh] bg-surface-base relative overflow-hidden">
        {/* Ambient glow matching score color */}
        <div
          className="absolute top-0 left-1/2 -translate-x-1/2 w-[500px] h-[500px] rounded-full blur-[140px] pointer-events-none transition-opacity duration-1000"
          style={{ background: config.glowColor, opacity: showResults ? 0.6 : 0 }}
        />

        <header className="relative z-10 p-5 sm:p-6 flex items-center justify-between">
          <Link href="/welcome" className="inline-block">
            <Image src="/logo-lumeon.png" alt="Lumeon" width={600} height={122} className="h-6 w-auto" priority />
          </Link>
          <button
            onClick={handleShare}
            className="flex items-center gap-2 px-3 py-2 rounded-xl text-[#8A8F98] text-sm hover:text-white hover:bg-surface-card transition-all"
          >
            <Share2 className="w-4 h-4" />
            Compartilhar
          </button>
        </header>

        <main
          className={`relative z-10 max-w-lg mx-auto px-5 pb-20 transition-all duration-700 ${showResults ? "opacity-100 translate-y-0" : "opacity-0 translate-y-4"}`}
        >
          {/* Score display */}
          <div className="text-center pt-4 pb-8">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-surface-card border border-slate-700/50 mb-6">
              <span className="text-sm">{config.emoji}</span>
              <span className="text-sm font-medium" style={{ color: config.color }}>
                Índice de Fragmentação
              </span>
            </div>

            {/* Big score */}
            <div className="relative mb-4">
              <AnimatedScore target={score} color={config.color} />
              <span className="text-2xl text-[#8A8F98] font-bold">/18</span>
            </div>

            {/* Progress bar */}
            <div className="w-full max-w-xs mx-auto h-3 bg-surface-card rounded-full overflow-hidden mb-6">
              <div
                className={`h-full rounded-full bg-gradient-to-r ${config.gradient} transition-all duration-1000 ease-out`}
                style={{ width: showResults ? `${percentage}%` : "0%" }}
              />
            </div>

            <h2 className="text-2xl sm:text-3xl font-black text-white mb-3">{config.title}</h2>
            <p className="text-[#8A8F98] text-sm leading-relaxed max-w-sm mx-auto">{config.description}</p>
          </div>

          {/* Verdict callout */}
          <div
            className="rounded-2xl p-5 mb-8 border"
            style={{
              borderColor: `${config.color}30`,
              background: `linear-gradient(135deg, ${config.color}08 0%, transparent 100%)`,
            }}
          >
            <p className="text-white text-base font-semibold text-center leading-relaxed">
              &ldquo;{config.verdict}&rdquo;
            </p>
          </div>

          {/* Weak areas */}
          <div className="mb-10">
            <h3 className="text-xs font-bold text-[#8A8F98] uppercase tracking-widest mb-4">
              Seus pontos críticos
            </h3>
            <div className="space-y-3">
              {weakAreas.map(({ area }, i) => {
                const insight = insightCards[area];
                if (!insight) return null;
                const Icon = insight.icon;
                return (
                  <div
                    key={area}
                    className="bg-surface-card border border-slate-700/40 rounded-2xl p-4 flex gap-4 items-start transition-all duration-500"
                    style={{
                      transitionDelay: `${i * 150}ms`,
                      opacity: showResults ? 1 : 0,
                      transform: showResults ? "translateY(0)" : "translateY(12px)",
                    }}
                  >
                    <div className={`w-10 h-10 rounded-xl ${insight.bg} flex items-center justify-center flex-shrink-0`}>
                      <Icon className={`w-5 h-5 ${insight.color}`} />
                    </div>
                    <div>
                      <p className="text-white text-sm font-bold">{insight.title}</p>
                      <p className="text-[#8A8F98] text-xs mt-1 leading-relaxed">{insight.text}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Lumeon solution */}
          <div className="mb-10">
            <div className="text-center mb-6">
              <h3 className="text-xl font-black text-white">
                O Lumeon resolve{" "}
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-primary-400 to-[#00E5FF]">
                  exatamente isso.
                </span>
              </h3>
              <p className="text-[#8A8F98] text-sm mt-1">Um sistema. Tudo conectado. Com gamificação real.</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {solutionItems.map(({ icon: Icon, text }, i) => (
                <div
                  key={i}
                  className="flex items-center gap-3 bg-surface-card border border-slate-700/30 rounded-xl p-3.5 transition-all duration-500"
                  style={{
                    transitionDelay: `${(i + 3) * 100}ms`,
                    opacity: showResults ? 1 : 0,
                    transform: showResults ? "translateY(0)" : "translateY(8px)",
                  }}
                >
                  <div className="w-8 h-8 rounded-lg bg-primary-500/10 flex items-center justify-center flex-shrink-0">
                    <Icon className="w-4 h-4 text-primary-400" />
                  </div>
                  <p className="text-[#EDEDED] text-sm leading-snug">{text}</p>
                </div>
              ))}
            </div>
          </div>

          {/* CTAs */}
          <div className="space-y-3">
            <Link
              href="/cadastro"
              className="group flex items-center justify-center gap-2 w-full py-4.5 rounded-2xl font-bold text-white text-base transition-all duration-300 hover:scale-[1.02] active:scale-[0.97]"
              style={{
                background: "linear-gradient(135deg, #8B5CF6 0%, #7C3AED 100%)",
                boxShadow: "0 0 30px rgba(139, 92, 246, 0.4), 0 4px 20px rgba(139, 92, 246, 0.2)",
              }}
            >
              Começar agora — é grátis
              <ChevronRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
            </Link>

            <Link
              href="/lp"
              className="flex items-center justify-center gap-2 w-full py-3.5 rounded-2xl font-medium text-[#8A8F98] text-sm border border-slate-700/50 transition-all duration-200 hover:border-primary-500/40 hover:text-white"
            >
              Ver como o Lumeon funciona
              <ArrowLeft className="w-4 h-4 rotate-180" />
            </Link>

            <p className="text-center text-[#8A8F98] text-xs pt-1">
              Sem cartão de crédito. Setup em 2 minutos.
            </p>
          </div>
        </main>
      </div>
    );
  }

  /* ───── QUESTIONS ───── */
  const questionIndex = step - 1;
  const currentQuestion = questions[questionIndex];
  const progress = step / totalQuestions;

  return (
    <div ref={containerRef} className="min-h-[100dvh] bg-surface-base flex flex-col relative overflow-hidden">
      {/* Subtle ambient based on progress */}
      <div
        className="absolute top-0 right-0 w-[400px] h-[400px] rounded-full blur-[120px] pointer-events-none transition-all duration-700"
        style={{
          background: `rgba(139, 92, 246, ${0.05 + progress * 0.08})`,
        }}
      />

      {/* Header */}
      <header className="relative z-10 p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onClick={handleBack}
              className="w-11 h-11 rounded-xl flex items-center justify-center text-[#8A8F98] hover:text-white hover:bg-surface-card transition-all active:scale-95"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <Link href="/welcome" className="inline-block">
              <Image src="/logo-lumeon.png" alt="Lumeon" width={600} height={122} className="h-5 w-auto opacity-60" priority />
            </Link>
          </div>
          <span className="text-sm font-bold text-[#8A8F98] tabular-nums">
            {step}/{totalQuestions}
          </span>
        </div>

        {/* Progress bar */}
        <div className="h-1.5 bg-surface-card rounded-full overflow-hidden">
          <div
            className="h-full rounded-full transition-all duration-500 ease-out"
            style={{
              width: `${progress * 100}%`,
              background: "linear-gradient(90deg, #8B5CF6 0%, #00E5FF 100%)",
              boxShadow: "0 0 10px rgba(139, 92, 246, 0.5)",
            }}
          />
        </div>
      </header>

      {/* Question */}
      <main className="relative z-10 flex-1 flex flex-col justify-center px-5 pb-20 max-w-lg mx-auto w-full">
        <div
          className={`space-y-8 transition-all duration-250 ${
            transitioning
              ? direction === "forward"
                ? "opacity-0 translate-x-6"
                : "opacity-0 -translate-x-6"
              : "opacity-100 translate-x-0"
          }`}
        >
          {/* Question text */}
          <div className="space-y-2">
            <h2 className="text-2xl sm:text-3xl font-black text-white leading-tight">
              {currentQuestion.question}
            </h2>
            <p className="text-[#8A8F98] text-sm">{currentQuestion.subtitle}</p>
          </div>

          {/* Options */}
          <div className="space-y-3">
            {currentQuestion.options.map((option, optIdx) => {
              const isSelected = answers[questionIndex] === optIdx;
              return (
                <button
                  key={optIdx}
                  onClick={() => handleAnswer(questionIndex, optIdx)}
                  className={`group w-full text-left min-h-[64px] px-5 py-4 rounded-2xl border-2 transition-all duration-200 active:scale-[0.98] ${
                    isSelected
                      ? "bg-primary-500/10 border-primary-500 shadow-[0_0_20px_rgba(139,92,246,0.15)]"
                      : "bg-surface-card border-slate-700/40 hover:border-primary-500/40 hover:bg-surface-elevated"
                  }`}
                >
                  <div className="flex items-center gap-4">
                    <span className="text-2xl flex-shrink-0">{option.emoji}</span>
                    <span className={`text-base font-semibold ${isSelected ? "text-white" : "text-[#EDEDED]"}`}>
                      {option.label}
                    </span>
                    {isSelected && (
                      <div className="ml-auto w-6 h-6 rounded-full bg-primary-500 flex items-center justify-center flex-shrink-0">
                        <Check className="w-3.5 h-3.5 text-white" />
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </main>
    </div>
  );
}
