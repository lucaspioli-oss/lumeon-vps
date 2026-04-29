"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import {
  Flame,
  Utensils,
  Landmark,
  Droplet,
  ChevronRight,
  ChevronLeft,
  Check,
  Sparkles,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { OPEN_FINANCE_ENABLED } from "@/lib/feature-flags";

interface OnboardingClientProps {
  userName: string;
}

export default function OnboardingClient({ userName }: OnboardingClientProps) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [direction, setDirection] = useState<"forward" | "back">("forward");
  const [saving, setSaving] = useState(false);

  // Feature toggles
  const [macrosEnabled, setMacrosEnabled] = useState(false);
  const [mealPlanEnabled, setMealPlanEnabled] = useState(false);
  const [openFinanceEnabled, setOpenFinanceEnabled] = useState(false);

  // Macro goals
  const [calories, setCalories] = useState("");
  const [protein, setProtein] = useState("");
  const [carbs, setCarbs] = useState("");
  const [fat, setFat] = useState("");

  // Water
  const [waterGoalMl, setWaterGoalMl] = useState("2500");

  const showGoalsStep = macrosEnabled;
  const totalSteps = showGoalsStep ? 4 : 3;

  const handleComplete = async () => {
    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        onboardingCompleted: true,
        macrosDismissed: !macrosEnabled,
        mealPlanDismissed: !mealPlanEnabled,
        openFinanceEnabled,
      };

      if (waterGoalMl) {
        payload.waterGoalMl = parseInt(waterGoalMl) || 2500;
      }

      if (macrosEnabled && (calories || protein || carbs || fat)) {
        payload.macroGoals = {
          calories: parseInt(calories) || null,
          protein: parseInt(protein) || null,
          carbs: parseInt(carbs) || null,
          fat: parseInt(fat) || null,
        };
      }

      await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      router.push("/dash");
      router.refresh();
    } catch (error) {
      console.error("Error completing onboarding:", error);
      setSaving(false);
    }
  };

  const handleNext = () => {
    setDirection("forward");
    if (step === 1 && !showGoalsStep) {
      setStep(showGoalsStep ? 2 : totalSteps - 1);
    } else {
      setStep((s) => Math.min(s + 1, totalSteps - 1));
    }
  };

  const handleBack = () => {
    setDirection("back");
    if (step === totalSteps - 1 && !showGoalsStep) {
      setStep(1);
    } else {
      setStep((s) => Math.max(s - 1, 0));
    }
  };

  return (
    <div className="min-h-screen bg-surface-base flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        {/* Logo */}
        <div className="flex justify-center mb-8">
          <Image
            src="/logo-lumeon.png"
            alt="Lumeon"
            width={600}
            height={122}
            className="h-8 w-auto"
            priority
          />
        </div>

        {/* Progress bar */}
        <div className="mb-2">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-[#8A8F98]">Passo {step + 1} de {totalSteps}</span>
            <span className="text-xs text-[#8A8F98]">{Math.round(((step + 1) / totalSteps) * 100)}%</span>
          </div>
          <div className="flex gap-2 mb-6">
            {Array.from({ length: totalSteps }).map((_, i) => (
              <div
                key={i}
                className={cn(
                  "h-1.5 flex-1 rounded-full transition-all duration-500",
                  i <= step
                    ? "bg-primary-500"
                    : "bg-zinc-800"
                )}
              />
            ))}
          </div>
        </div>

        {/* Step 0: Welcome */}
        {step === 0 && (
          <div className="text-center space-y-6 onboarding-step-enter">
            <div className="w-20 h-20 mx-auto rounded-2xl bg-primary-500/20 flex items-center justify-center">
              <Sparkles className="w-10 h-10 text-primary-400" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-[#EDEDED] mb-2">
                Bem-vindo ao Lumeon, {userName}!
              </h1>
              <p className="text-[#8A8F98] text-sm leading-relaxed">
                Seu hub pessoal para organizar o dia, acompanhar metas e evoluir.
                Vamos configurar tudo em poucos passos.
              </p>
            </div>
            <Button
              onClick={handleNext}
              className="w-full gap-2"
            >
              Vamos começar <ChevronRight className="w-4 h-4" />
            </Button>
          </div>
        )}

        {/* Step 1: Choose features */}
        {step === 1 && (
          <div className="space-y-6 onboarding-step-enter">
            <div className="text-center">
              <h2 className="text-xl font-bold text-[#EDEDED] mb-1">
                O que você quer acompanhar?
              </h2>
              <p className="text-[#8A8F98] text-sm">
                Ative o que faz sentido pra você. Pode mudar depois nas configurações.
              </p>
            </div>

            <div className="space-y-3">
              <FeatureToggle
                icon={<Flame className="w-5 h-5" />}
                title="Macros & Calorias"
                description="Acompanhe proteína, carboidratos, gordura e calorias"
                enabled={macrosEnabled}
                onToggle={() => setMacrosEnabled(!macrosEnabled)}
              />
              <FeatureToggle
                icon={<Utensils className="w-5 h-5" />}
                title="Plano Alimentar com IA"
                description="Gere um plano alimentar personalizado com inteligência artificial"
                enabled={mealPlanEnabled}
                onToggle={() => setMealPlanEnabled(!mealPlanEnabled)}
              />
              {OPEN_FINANCE_ENABLED && (
                <FeatureToggle
                  icon={<Landmark className="w-5 h-5" />}
                  title="Open Finance"
                  description="Conecte suas contas bancárias para importar transações"
                  enabled={openFinanceEnabled}
                  onToggle={() => setOpenFinanceEnabled(!openFinanceEnabled)}
                />
              )}
            </div>

            <div className="flex gap-3">
              <Button variant="outline" onClick={handleBack} className="flex-1 gap-2">
                <ChevronLeft className="w-4 h-4" /> Voltar
              </Button>
              <Button onClick={handleNext} className="flex-1 gap-2">
                Continuar <ChevronRight className="w-4 h-4" />
              </Button>
            </div>
          </div>
        )}

        {/* Step 2: Goals (conditional — only if macros enabled) */}
        {step === 2 && showGoalsStep && (
          <div className="space-y-6 onboarding-step-enter">
            <div className="text-center">
              <h2 className="text-xl font-bold text-[#EDEDED] mb-1">
                Defina suas metas
              </h2>
              <p className="text-[#8A8F98] text-sm">
                Opcional — você pode pular e configurar depois.
              </p>
            </div>

            <Card className="p-4 space-y-4">
              <div className="flex items-center gap-2 mb-1">
                <Flame className="w-4 h-4 text-orange-400" />
                <span className="text-sm font-medium text-[#EDEDED]">Macros diários</span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-[#8A8F98] mb-1 block">Calorias (kcal)</label>
                  <Input
                    type="number"
                    placeholder="2000"
                    value={calories}
                    onChange={(e) => setCalories(e.target.value)}
                  />
                </div>
                <div>
                  <label className="text-xs text-[#8A8F98] mb-1 block">Proteína (g)</label>
                  <Input
                    type="number"
                    placeholder="150"
                    value={protein}
                    onChange={(e) => setProtein(e.target.value)}
                  />
                </div>
                <div>
                  <label className="text-xs text-[#8A8F98] mb-1 block">Carboidratos (g)</label>
                  <Input
                    type="number"
                    placeholder="250"
                    value={carbs}
                    onChange={(e) => setCarbs(e.target.value)}
                  />
                </div>
                <div>
                  <label className="text-xs text-[#8A8F98] mb-1 block">Gordura (g)</label>
                  <Input
                    type="number"
                    placeholder="70"
                    value={fat}
                    onChange={(e) => setFat(e.target.value)}
                  />
                </div>
              </div>
            </Card>

            <Card className="p-4 space-y-3">
              <div className="flex items-center gap-2 mb-1">
                <Droplet className="w-4 h-4 text-blue-400" />
                <span className="text-sm font-medium text-[#EDEDED]">Meta de água</span>
              </div>
              <div>
                <label className="text-xs text-[#8A8F98] mb-1 block">Meta diária (ml)</label>
                <Input
                  type="number"
                  placeholder="2500"
                  value={waterGoalMl}
                  onChange={(e) => setWaterGoalMl(e.target.value)}
                />
              </div>
            </Card>

            <div className="flex gap-3">
              <Button variant="outline" onClick={handleBack} className="flex-1 gap-2">
                <ChevronLeft className="w-4 h-4" /> Voltar
              </Button>
              <Button onClick={handleNext} className="flex-1 gap-2">
                Continuar <ChevronRight className="w-4 h-4" />
              </Button>
            </div>
          </div>
        )}

        {/* Final step: Ready */}
        {step === totalSteps - 1 && (
          <div className="text-center space-y-6 onboarding-step-enter">
            <div className="w-20 h-20 mx-auto rounded-2xl bg-green-500/20 flex items-center justify-center">
              <Check className="w-10 h-10 text-green-400" />
            </div>
            <div>
              <h2 className="text-2xl font-bold text-[#EDEDED] mb-2">
                Tudo pronto!
              </h2>
              <p className="text-[#8A8F98] text-sm leading-relaxed">
                Seu Lumeon está configurado. Comece registrando seus hábitos,
                refeições e tarefas do dia.
              </p>
            </div>

            <div className="space-y-2 text-left">
              {macrosEnabled && (
                <div className="flex items-center gap-2 text-sm text-[#8A8F98]">
                  <Check className="w-4 h-4 text-green-400 flex-shrink-0" />
                  <span>Macros & Calorias ativado</span>
                </div>
              )}
              {mealPlanEnabled && (
                <div className="flex items-center gap-2 text-sm text-[#8A8F98]">
                  <Check className="w-4 h-4 text-green-400 flex-shrink-0" />
                  <span>Plano Alimentar ativado</span>
                </div>
              )}
              {openFinanceEnabled && (
                <div className="flex items-center gap-2 text-sm text-[#8A8F98]">
                  <Check className="w-4 h-4 text-green-400 flex-shrink-0" />
                  <span>Open Finance ativado</span>
                </div>
              )}
              {!macrosEnabled && !mealPlanEnabled && !openFinanceEnabled && (
                <div className="flex items-center gap-2 text-sm text-[#8A8F98]">
                  <Check className="w-4 h-4 text-green-400 flex-shrink-0" />
                  <span>Configuração básica — ative mais recursos nas Configurações</span>
                </div>
              )}
            </div>

            <div className="flex gap-3">
              <Button variant="outline" onClick={handleBack} className="flex-1 gap-2">
                <ChevronLeft className="w-4 h-4" /> Voltar
              </Button>
              <Button
                onClick={handleComplete}
                disabled={saving}
                className="flex-1 gap-2"
              >
                {saving ? (
                  <>
                    <svg className="animate-spin -ml-1 mr-2 h-4 w-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                    </svg>
                    Salvando...
                  </>
                ) : (
                  <>Ir para o Dashboard <ChevronRight className="w-4 h-4" /></>
                )}
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function FeatureToggle({
  icon,
  title,
  description,
  enabled,
  onToggle,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  enabled: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className={cn(
        "w-full flex items-start gap-4 p-4 rounded-xl border transition-all text-left",
        enabled
          ? "border-primary-500/50 bg-primary-500/10"
          : "border-zinc-800 bg-surface-card hover:border-zinc-700"
      )}
    >
      <div
        className={cn(
          "w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0 transition-colors",
          enabled ? "bg-primary-500/20 text-primary-400" : "bg-zinc-800 text-zinc-500"
        )}
      >
        {icon}
      </div>
      <div className="flex-1 min-w-0">
        <p className={cn("font-medium text-sm", enabled ? "text-[#EDEDED]" : "text-zinc-400")}>
          {title}
        </p>
        <p className="text-xs text-[#8A8F98] mt-0.5">{description}</p>
      </div>
      <div
        className={cn(
          "w-5 h-5 rounded-full border-2 flex items-center justify-center flex-shrink-0 mt-0.5 transition-all",
          enabled
            ? "border-primary-500 bg-primary-500"
            : "border-zinc-600"
        )}
      >
        {enabled && <Check className="w-3 h-3 text-white" />}
      </div>
    </button>
  );
}
