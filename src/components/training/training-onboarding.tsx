"use client";

import { useState, useMemo } from "react";
import { ChevronLeft, ChevronRight, Sparkles } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { OnboardingStep } from "./onboarding-step";
import { cn } from "@/lib/utils";
import { DotSpinner } from "@/components/ui/dot-spinner";
import type {
  TrainingType,
  TrainingSport,
  TrainingGoal,
  TrainingLevel,
  TrainingEquipmentItem,
  TrainingOnboardingData,
} from "@/types/training";

interface TrainingOnboardingProps {
  onComplete: () => void;
  onCancel: () => void;
}

// ==================== CONSTANTS ====================

// Labels/descriptions are resolved at render via the "training" namespace.
// `labelKey`/`descKey` point into onboarding.* in messages/{locale}/training.json.

const TRAINING_TYPE_OPTIONS: { value: TrainingType; labelKey: string; icon: string; descKey: string }[] = [
  { value: "musculacao", labelKey: "onboarding.types.musculacao.label", icon: "🏋️", descKey: "onboarding.types.musculacao.description" },
  { value: "funcional", labelKey: "onboarding.types.funcional.label", icon: "💪", descKey: "onboarding.types.funcional.description" },
  { value: "calistenia", labelKey: "onboarding.types.calistenia.label", icon: "🤸", descKey: "onboarding.types.calistenia.description" },
  { value: "esporte", labelKey: "onboarding.types.esporte.label", icon: "🥊", descKey: "onboarding.types.esporte.description" },
  { value: "casa", labelKey: "onboarding.types.casa.label", icon: "🏠", descKey: "onboarding.types.casa.description" },
];

const GOALS_BY_TYPE: Record<TrainingType, { value: TrainingGoal; labelKey: string; descKey: string }[]> = {
  musculacao: [
    { value: "hipertrofia", labelKey: "onboarding.goals.hipertrofia.label", descKey: "onboarding.goals.hipertrofia.description" },
    { value: "forca", labelKey: "onboarding.goals.forca.label", descKey: "onboarding.goals.forca.description" },
    { value: "emagrecimento", labelKey: "onboarding.goals.emagrecimento.label", descKey: "onboarding.goals.emagrecimento.description" },
    { value: "definicao", labelKey: "onboarding.goals.definicao.label", descKey: "onboarding.goals.definicao.description" },
    { value: "saude_geral", labelKey: "onboarding.goals.saude_geral.label", descKey: "onboarding.goals.saude_geral.description" },
  ],
  funcional: [
    { value: "condicionamento", labelKey: "onboarding.goals.condicionamento.label", descKey: "onboarding.goals.condicionamento.description" },
    { value: "emagrecimento", labelKey: "onboarding.goals.emagrecimentoBurn.label", descKey: "onboarding.goals.emagrecimentoBurn.description" },
    { value: "mobilidade", labelKey: "onboarding.goals.mobilidade.label", descKey: "onboarding.goals.mobilidade.description" },
    { value: "saude_geral", labelKey: "onboarding.goals.saude_geral.label", descKey: "onboarding.goals.saude_geral.description" },
  ],
  calistenia: [
    { value: "forca", labelKey: "onboarding.goals.forcaShort.label", descKey: "onboarding.goals.forcaShort.description" },
    { value: "progressoes", labelKey: "onboarding.goals.progressoes.label", descKey: "onboarding.goals.progressoes.description" },
    { value: "resistencia", labelKey: "onboarding.goals.resistencia.label", descKey: "onboarding.goals.resistencia.description" },
    { value: "definicao", labelKey: "onboarding.goals.definicaoBody.label", descKey: "onboarding.goals.definicaoBody.description" },
  ],
  esporte: [
    { value: "condicionamento", labelKey: "onboarding.goals.condicionamentoSport.label", descKey: "onboarding.goals.condicionamentoSport.description" },
    { value: "forca", labelKey: "onboarding.goals.forcaPotencia.label", descKey: "onboarding.goals.forcaPotencia.description" },
    { value: "prevencao_lesao", labelKey: "onboarding.goals.prevencao_lesao.label", descKey: "onboarding.goals.prevencao_lesao.description" },
    { value: "performance", labelKey: "onboarding.goals.performance.label", descKey: "onboarding.goals.performance.description" },
  ],
  casa: [
    { value: "emagrecimento", labelKey: "onboarding.goals.emagrecimento.label", descKey: "onboarding.goals.emagrecimento.description" },
    { value: "tonificacao", labelKey: "onboarding.goals.tonificacao.label", descKey: "onboarding.goals.tonificacao.description" },
    { value: "manutencao", labelKey: "onboarding.goals.manutencao.label", descKey: "onboarding.goals.manutencao.description" },
    { value: "saude_geral", labelKey: "onboarding.goals.saude_geral.label", descKey: "onboarding.goals.saude_geral.description" },
  ],
};

const SPORT_OPTIONS: { value: TrainingSport; labelKey: string; icon: string }[] = [
  { value: "boxe", labelKey: "onboarding.sports.boxe", icon: "🥊" },
  { value: "muay_thai", labelKey: "onboarding.sports.muay_thai", icon: "🦵" },
  { value: "jiu_jitsu", labelKey: "onboarding.sports.jiu_jitsu", icon: "🤼" },
  { value: "mma", labelKey: "onboarding.sports.mma", icon: "👊" },
  { value: "futebol", labelKey: "onboarding.sports.futebol", icon: "⚽" },
  { value: "basquete", labelKey: "onboarding.sports.basquete", icon: "🏀" },
  { value: "natacao", labelKey: "onboarding.sports.natacao", icon: "🏊" },
  { value: "tenis", labelKey: "onboarding.sports.tenis", icon: "🎾" },
  { value: "outro", labelKey: "onboarding.sports.outro", icon: "📝" },
];

const SPORT_FOCUS_OPTIONS: Record<string, { value: string; labelKey: string; descKey: string }[]> = {
  boxe: [
    { value: "potencia_soco", labelKey: "onboarding.sportFocus.boxe.potencia_soco.label", descKey: "onboarding.sportFocus.boxe.potencia_soco.description" },
    { value: "footwork", labelKey: "onboarding.sportFocus.boxe.footwork.label", descKey: "onboarding.sportFocus.boxe.footwork.description" },
    { value: "resistencia_rounds", labelKey: "onboarding.sportFocus.resistanceRounds.label", descKey: "onboarding.sportFocus.resistanceRounds.description" },
    { value: "geral", labelKey: "onboarding.sportFocus.general.label", descKey: "onboarding.sportFocus.general.description" },
  ],
  muay_thai: [
    { value: "chutes_potencia", labelKey: "onboarding.sportFocus.muay_thai.chutes_potencia.label", descKey: "onboarding.sportFocus.muay_thai.chutes_potencia.description" },
    { value: "clinch_forca", labelKey: "onboarding.sportFocus.muay_thai.clinch_forca.label", descKey: "onboarding.sportFocus.muay_thai.clinch_forca.description" },
    { value: "resistencia_rounds", labelKey: "onboarding.sportFocus.resistanceRounds.label", descKey: "onboarding.sportFocus.resistanceRounds.description" },
    { value: "geral", labelKey: "onboarding.sportFocus.general.label", descKey: "onboarding.sportFocus.general.description" },
  ],
  jiu_jitsu: [
    { value: "grip_forca", labelKey: "onboarding.sportFocus.jiu_jitsu.grip_forca.label", descKey: "onboarding.sportFocus.jiu_jitsu.grip_forca.description" },
    { value: "explosao_guard", labelKey: "onboarding.sportFocus.jiu_jitsu.explosao_guard.label", descKey: "onboarding.sportFocus.jiu_jitsu.explosao_guard.description" },
    { value: "resistencia_rolar", labelKey: "onboarding.sportFocus.jiu_jitsu.resistencia_rolar.label", descKey: "onboarding.sportFocus.jiu_jitsu.resistencia_rolar.description" },
    { value: "geral", labelKey: "onboarding.sportFocus.general.label", descKey: "onboarding.sportFocus.general.description" },
  ],
  mma: [
    { value: "striking_power", labelKey: "onboarding.sportFocus.mma.striking_power.label", descKey: "onboarding.sportFocus.mma.striking_power.description" },
    { value: "wrestling_forca", labelKey: "onboarding.sportFocus.mma.wrestling_forca.label", descKey: "onboarding.sportFocus.mma.wrestling_forca.description" },
    { value: "cardio_mma", labelKey: "onboarding.sportFocus.mma.cardio_mma.label", descKey: "onboarding.sportFocus.mma.cardio_mma.description" },
    { value: "geral", labelKey: "onboarding.sportFocus.general.label", descKey: "onboarding.sportFocus.general.description" },
  ],
  futebol: [
    { value: "aceleracao", labelKey: "onboarding.sportFocus.futebol.aceleracao.label", descKey: "onboarding.sportFocus.futebol.aceleracao.description" },
    { value: "forca_pernas", labelKey: "onboarding.sportFocus.futebol.forca_pernas.label", descKey: "onboarding.sportFocus.futebol.forca_pernas.description" },
    { value: "resistencia_campo", labelKey: "onboarding.sportFocus.futebol.resistencia_campo.label", descKey: "onboarding.sportFocus.futebol.resistencia_campo.description" },
    { value: "geral", labelKey: "onboarding.sportFocus.general.label", descKey: "onboarding.sportFocus.general.description" },
  ],
  basquete: [
    { value: "salto_explosao", labelKey: "onboarding.sportFocus.basquete.salto_explosao.label", descKey: "onboarding.sportFocus.basquete.salto_explosao.description" },
    { value: "agilidade_lateral", labelKey: "onboarding.sportFocus.basquete.agilidade_lateral.label", descKey: "onboarding.sportFocus.basquete.agilidade_lateral.description" },
    { value: "resistencia_quadra", labelKey: "onboarding.sportFocus.basquete.resistencia_quadra.label", descKey: "onboarding.sportFocus.basquete.resistencia_quadra.description" },
    { value: "geral", labelKey: "onboarding.sportFocus.general.label", descKey: "onboarding.sportFocus.general.description" },
  ],
  natacao: [
    { value: "forca_bracos", labelKey: "onboarding.sportFocus.natacao.forca_bracos.label", descKey: "onboarding.sportFocus.natacao.forca_bracos.description" },
    { value: "core_rotacao", labelKey: "onboarding.sportFocus.natacao.core_rotacao.label", descKey: "onboarding.sportFocus.natacao.core_rotacao.description" },
    { value: "resistencia_agua", labelKey: "onboarding.sportFocus.natacao.resistencia_agua.label", descKey: "onboarding.sportFocus.natacao.resistencia_agua.description" },
    { value: "geral", labelKey: "onboarding.sportFocus.general.label", descKey: "onboarding.sportFocus.general.description" },
  ],
  tenis: [
    { value: "potencia_raquete", labelKey: "onboarding.sportFocus.tenis.potencia_raquete.label", descKey: "onboarding.sportFocus.tenis.potencia_raquete.description" },
    { value: "agilidade_quadra", labelKey: "onboarding.sportFocus.tenis.agilidade_quadra.label", descKey: "onboarding.sportFocus.tenis.agilidade_quadra.description" },
    { value: "resistencia_sets", labelKey: "onboarding.sportFocus.tenis.resistencia_sets.label", descKey: "onboarding.sportFocus.tenis.resistencia_sets.description" },
    { value: "geral", labelKey: "onboarding.sportFocus.general.label", descKey: "onboarding.sportFocus.general.description" },
  ],
};

const LEVEL_OPTIONS: { value: TrainingLevel; labelKey: string; descKey: string }[] = [
  { value: "iniciante", labelKey: "onboarding.levels.iniciante.label", descKey: "onboarding.levels.iniciante.description" },
  { value: "intermediario", labelKey: "onboarding.levels.intermediario.label", descKey: "onboarding.levels.intermediario.description" },
  { value: "avancado", labelKey: "onboarding.levels.avancado.label", descKey: "onboarding.levels.avancado.description" },
];

const FREQUENCY_OPTIONS = [2, 3, 4, 5, 6];
const TIME_OPTIONS = [30, 45, 60, 75, 90];

const EQUIPMENT_ITEMS: { value: TrainingEquipmentItem; labelKey: string; icon: string }[] = [
  { value: "halteres", labelKey: "onboarding.equipment.halteres", icon: "🏋️" },
  { value: "elasticos", labelKey: "onboarding.equipment.elasticos", icon: "🔗" },
  { value: "barra_fixa", labelKey: "onboarding.equipment.barra_fixa", icon: "💪" },
  { value: "colchonete", labelKey: "onboarding.equipment.colchonete", icon: "🧘" },
  { value: "banco", labelKey: "onboarding.equipment.banco", icon: "🪑" },
  { value: "kettlebell", labelKey: "onboarding.equipment.kettlebell", icon: "🔔" },
  { value: "nenhum", labelKey: "onboarding.equipment.nenhum", icon: "🤸" },
];

// Types that need equipment selection
const NEEDS_EQUIPMENT: TrainingType[] = ["casa", "calistenia", "funcional"];

type StepId = "tipo" | "objetivo" | "esporte" | "foco" | "nivel_freq" | "equipamento" | "tempo_contexto";

// ==================== COMPONENT ====================

export function TrainingOnboarding({
  onComplete,
  onCancel,
}: TrainingOnboardingProps) {
  const t = useTranslations("training");
  const tCommon = useTranslations("common");
  const [stepIndex, setStepIndex] = useState(0);
  const [loading, setLoading] = useState(false);

  // Form data
  const [trainingType, setTrainingType] = useState<TrainingType>("musculacao");
  const [goal, setGoal] = useState<TrainingGoal>("hipertrofia");
  const [sport, setSport] = useState<TrainingSport>("boxe");
  const [sportFocusList, setSportFocusList] = useState<string[]>([]);
  const [sportCustom, setSportCustom] = useState("");
  const [level, setLevel] = useState<TrainingLevel>("iniciante");
  const [frequency, setFrequency] = useState(4);
  const [equipmentItems, setEquipmentItems] = useState<TrainingEquipmentItem[]>([]);
  const [availableTime, setAvailableTime] = useState(60);
  const [context, setContext] = useState("");

  // Dynamic step list
  const steps = useMemo<StepId[]>(() => {
    const s: StepId[] = ["tipo"];
    if (trainingType === "esporte") {
      s.push("esporte");
      if (sport !== "outro") s.push("foco");
    } else {
      s.push("objetivo");
    }
    s.push("nivel_freq");
    if (NEEDS_EQUIPMENT.includes(trainingType)) s.push("equipamento");
    s.push("tempo_contexto");
    return s;
  }, [trainingType, sport]);

  const currentStep = steps[stepIndex];
  const totalSteps = steps.length;
  const isLastStep = stepIndex === totalSteps - 1;

  const toggleEquipmentItem = (item: TrainingEquipmentItem) => {
    if (item === "nenhum") {
      setEquipmentItems(["nenhum"]);
      return;
    }
    setEquipmentItems((prev) => {
      const without = prev.filter((i) => i !== "nenhum");
      return without.includes(item)
        ? without.filter((i) => i !== item)
        : [...without, item];
    });
  };

  // When training type changes, reset goal to first option of that type
  const handleTypeChange = (type: TrainingType) => {
    setTrainingType(type);
    const firstGoal = GOALS_BY_TYPE[type][0];
    if (firstGoal) setGoal(firstGoal.value);
    // Reset equipment if switching away from equipment-needed type
    if (!NEEDS_EQUIPMENT.includes(type)) {
      setEquipmentItems([]);
    }
  };

  const handleBack = () => {
    if (stepIndex > 0) setStepIndex(stepIndex - 1);
  };

  const handleNext = () => {
    if (!isLastStep) setStepIndex(stepIndex + 1);
  };

  const handleGenerate = async () => {
    setLoading(true);
    try {
      // Map equipment
      let equipment: TrainingOnboardingData["equipment"] = "academia_completa";
      if (NEEDS_EQUIPMENT.includes(trainingType)) {
        if (equipmentItems.includes("nenhum") || equipmentItems.length === 0) {
          equipment = "peso_corporal";
        } else {
          equipment = "home_gym";
        }
      }

      const payload: TrainingOnboardingData = {
        trainingType,
        goal: trainingType === "esporte" ? "performance" as TrainingGoal : goal,
        level,
        frequency,
        equipment,
        availableTime,
        sport: trainingType === "esporte" ? sport : undefined,
        sportFocus: trainingType === "esporte" && sport !== "outro" && sportFocusList.length > 0 ? sportFocusList.join(",") : undefined,
        sportCustom: trainingType === "esporte" && sport === "outro" ? sportCustom.trim() || undefined : undefined,
        equipmentItems: NEEDS_EQUIPMENT.includes(trainingType) ? equipmentItems : undefined,
        limitations: context.trim() || undefined,
      };

      const res = await fetch("/api/training/plan/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        throw new Error(t("onboarding.generateError"));
      }

      onComplete();
    } catch (err) {
      console.error("Failed to generate training plan:", err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-white dark:bg-surface-card rounded-2xl w-full max-w-lg p-6 max-h-[90vh] overflow-y-auto">
      {/* Progress bar */}
      <div className="flex gap-1.5 mb-6">
        {Array.from({ length: totalSteps }).map((_, i) => (
          <div
            key={i}
            className={cn(
              "h-1.5 flex-1 rounded-full transition-colors",
              i <= stepIndex ? "bg-primary-500" : "bg-zinc-700"
            )}
          />
        ))}
      </div>

      {/* Loading overlay */}
      {loading && (
        <div className="flex flex-col items-center justify-center py-16 gap-4">
          <DotSpinner size="lg" className="text-primary-500" />
          <p className="text-sm text-zinc-400">{t("onboarding.generatingTitle")}</p>
          <p className="text-xs text-zinc-500">{t("onboarding.generatingSubtitle")}</p>
        </div>
      )}

      {/* Step: Tipo de Treino */}
      {!loading && currentStep === "tipo" && (
        <OnboardingStep
          title={t("onboarding.typeStep.title")}
          subtitle={t("onboarding.typeStep.subtitle")}
        >
          <div className="flex flex-col gap-2">
            {TRAINING_TYPE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => handleTypeChange(opt.value)}
                className={cn(
                  "py-3 px-4 rounded-xl font-medium transition-all text-left flex items-center gap-3",
                  trainingType === opt.value
                    ? "bg-primary-600 text-white glow-sm"
                    : "bg-zinc-800 text-zinc-400 border border-zinc-700 hover:bg-zinc-700"
                )}
              >
                <span className="text-xl">{opt.icon}</span>
                <div>
                  <span className="text-sm font-semibold block">{t(opt.labelKey)}</span>
                  <span
                    className={cn(
                      "text-xs mt-0.5 block",
                      trainingType === opt.value ? "text-white/70" : "text-zinc-500"
                    )}
                  >
                    {t(opt.descKey)}
                  </span>
                </div>
              </button>
            ))}
          </div>
        </OnboardingStep>
      )}

      {/* Step: Objetivo (adaptive) */}
      {!loading && currentStep === "objetivo" && (
        <OnboardingStep
          title={t("onboarding.goalStep.title")}
          subtitle={t("onboarding.goalStep.subtitle")}
        >
          <div className="grid grid-cols-2 gap-2">
            {GOALS_BY_TYPE[trainingType].map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setGoal(opt.value)}
                className={cn(
                  "py-3 px-4 rounded-xl font-medium transition-all text-left",
                  goal === opt.value
                    ? "bg-primary-600 text-white glow-sm"
                    : "bg-zinc-800 text-zinc-400 border border-zinc-700 hover:bg-zinc-700"
                )}
              >
                <span className="text-sm font-semibold block">{t(opt.labelKey)}</span>
                <span
                  className={cn(
                    "text-xs mt-0.5 block",
                    goal === opt.value ? "text-white/70" : "text-zinc-500"
                  )}
                >
                  {t(opt.descKey)}
                </span>
              </button>
            ))}
          </div>
        </OnboardingStep>
      )}

      {/* Step: Esporte (conditional) */}
      {!loading && currentStep === "esporte" && (
        <OnboardingStep
          title={t("onboarding.sportStep.title")}
          subtitle={t("onboarding.sportStep.subtitle")}
        >
          <div className="grid grid-cols-2 gap-2">
            {SPORT_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => { setSport(opt.value); setSportFocusList([]); }}
                className={cn(
                  "py-3 px-4 rounded-xl font-medium transition-all text-left flex items-center gap-2",
                  sport === opt.value
                    ? "bg-primary-600 text-white glow-sm"
                    : "bg-zinc-800 text-zinc-400 border border-zinc-700 hover:bg-zinc-700"
                )}
              >
                <span className="text-lg">{opt.icon}</span>
                <span className="text-sm font-semibold">{t(opt.labelKey)}</span>
              </button>
            ))}
          </div>
          {sport === "outro" && (
            <input
              type="text"
              value={sportCustom}
              onChange={(e) => setSportCustom(e.target.value)}
              placeholder={t("onboarding.sportStep.customPlaceholder")}
              maxLength={50}
              className={cn(
                "w-full mt-3 px-4 py-3 rounded-xl border transition-colors",
                "bg-zinc-800 border-zinc-700",
                "text-zinc-100 placeholder-zinc-500",
                "focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
              )}
            />
          )}
        </OnboardingStep>
      )}

      {/* Step: Foco Esportivo (conditional, multi-select com prioridade) */}
      {!loading && currentStep === "foco" && SPORT_FOCUS_OPTIONS[sport] && (
        <OnboardingStep
          title={t("onboarding.focusStep.title")}
          subtitle={t("onboarding.focusStep.subtitle")}
        >
          <div className="flex flex-col gap-2">
            {SPORT_FOCUS_OPTIONS[sport].map((opt) => {
              const idx = sportFocusList.indexOf(opt.value);
              const isSelected = idx !== -1;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    setSportFocusList((prev) =>
                      prev.includes(opt.value)
                        ? prev.filter((v) => v !== opt.value)
                        : [...prev, opt.value]
                    );
                  }}
                  className={cn(
                    "py-3 px-4 rounded-xl font-medium transition-all text-left flex items-center gap-3",
                    isSelected
                      ? "bg-primary-600 text-white glow-sm"
                      : "bg-zinc-800 text-zinc-400 border border-zinc-700 hover:bg-zinc-700"
                  )}
                >
                  <span
                    className={cn(
                      "w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0",
                      isSelected
                        ? "bg-white/20 text-white"
                        : "bg-zinc-700 text-zinc-500"
                    )}
                  >
                    {isSelected ? idx + 1 : ""}
                  </span>
                  <div>
                    <span className="text-sm font-semibold block">{t(opt.labelKey)}</span>
                    <span
                      className={cn(
                        "text-xs mt-0.5 block",
                        isSelected ? "text-white/70" : "text-zinc-500"
                      )}
                    >
                      {t(opt.descKey)}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
          {sportFocusList.length === 0 && (
            <p className="text-xs text-zinc-500 mt-2">{t("onboarding.selectAtLeastOne")}</p>
          )}
        </OnboardingStep>
      )}

      {/* Step: Nível + Frequência (combined) */}
      {!loading && currentStep === "nivel_freq" && (
        <OnboardingStep
          title={t("onboarding.levelFreqStep.title")}
          subtitle={t("onboarding.levelFreqStep.subtitle")}
        >
          <div className="space-y-5">
            {/* Level */}
            <div>
              <p className="text-xs text-zinc-400 font-medium mb-2 uppercase tracking-wider">{t("onboarding.levelFreqStep.experienceLabel")}</p>
              <div className="flex flex-col gap-2">
                {LEVEL_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setLevel(opt.value)}
                    className={cn(
                      "py-3 px-4 rounded-xl font-medium transition-all text-left",
                      level === opt.value
                        ? "bg-primary-600 text-white glow-sm"
                        : "bg-zinc-800 text-zinc-400 border border-zinc-700 hover:bg-zinc-700"
                    )}
                  >
                    <span className="text-sm font-semibold block">{t(opt.labelKey)}</span>
                    <span
                      className={cn(
                        "text-xs mt-0.5 block",
                        level === opt.value ? "text-white/70" : "text-zinc-500"
                      )}
                    >
                      {t(opt.descKey)}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Frequency */}
            <div>
              <p className="text-xs text-zinc-400 font-medium mb-2 uppercase tracking-wider">{t("onboarding.levelFreqStep.frequencyLabel")}</p>
              <div className="grid grid-cols-5 gap-2">
                {FREQUENCY_OPTIONS.map((num) => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => setFrequency(num)}
                    className={cn(
                      "py-4 rounded-xl font-bold text-lg transition-all",
                      frequency === num
                        ? "bg-primary-600 text-white glow-sm"
                        : "bg-zinc-800 text-zinc-400 border border-zinc-700 hover:bg-zinc-700"
                    )}
                  >
                    {t("onboarding.levelFreqStep.frequencyValue", { count: num })}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </OnboardingStep>
      )}

      {/* Step: Equipamento (conditional) */}
      {!loading && currentStep === "equipamento" && (
        <OnboardingStep
          title={t("onboarding.equipmentStep.title")}
          subtitle={t("onboarding.equipmentStep.subtitle")}
        >
          <div className="grid grid-cols-2 gap-2">
            {EQUIPMENT_ITEMS.map((item) => (
              <button
                key={item.value}
                type="button"
                onClick={() => toggleEquipmentItem(item.value)}
                className={cn(
                  "py-3 px-4 rounded-xl font-medium transition-all text-left flex items-center gap-2",
                  equipmentItems.includes(item.value)
                    ? "bg-primary-600 text-white glow-sm"
                    : "bg-zinc-800 text-zinc-400 border border-zinc-700 hover:bg-zinc-700"
                )}
              >
                <span className="text-lg">{item.icon}</span>
                <span className="text-sm font-semibold">{t(item.labelKey)}</span>
              </button>
            ))}
          </div>
          {equipmentItems.length === 0 && (
            <p className="text-xs text-zinc-500 mt-2">
              {t("onboarding.selectAtLeastOne")}
            </p>
          )}
        </OnboardingStep>
      )}

      {/* Step: Tempo + Contexto (combined) */}
      {!loading && currentStep === "tempo_contexto" && (
        <OnboardingStep
          title={t("onboarding.timeContextStep.title")}
          subtitle={t("onboarding.timeContextStep.subtitle")}
        >
          <div className="space-y-5">
            {/* Time */}
            <div>
              <p className="text-xs text-zinc-400 font-medium mb-2 uppercase tracking-wider">{t("onboarding.timeContextStep.timeLabel")}</p>
              <div className="grid grid-cols-5 gap-2">
                {TIME_OPTIONS.map((min) => (
                  <button
                    key={min}
                    type="button"
                    onClick={() => setAvailableTime(min)}
                    className={cn(
                      "py-4 rounded-xl font-semibold transition-all text-sm",
                      availableTime === min
                        ? "bg-primary-600 text-white glow-sm"
                        : "bg-zinc-800 text-zinc-400 border border-zinc-700 hover:bg-zinc-700"
                    )}
                  >
                    {t("onboarding.timeContextStep.timeValue", { min })}
                  </button>
                ))}
              </div>
            </div>

            {/* Context */}
            <div>
              <p className="text-xs text-zinc-400 font-medium mb-2 uppercase tracking-wider">
                {t("onboarding.timeContextStep.contextLabel")} <span className="text-zinc-600">{t("onboarding.timeContextStep.contextOptional")}</span>
              </p>
              <textarea
                value={context}
                onChange={(e) => setContext(e.target.value)}
                placeholder={t("onboarding.timeContextStep.contextPlaceholder")}
                maxLength={500}
                rows={3}
                className={cn(
                  "w-full px-4 py-3 rounded-xl border transition-colors resize-none",
                  "bg-zinc-800 border-zinc-700",
                  "text-zinc-100 placeholder-zinc-500",
                  "focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                )}
              />
              <p className="text-xs text-zinc-500 mt-1">
                {t("onboarding.timeContextStep.charCount", { count: context.length })}
              </p>
            </div>
          </div>
        </OnboardingStep>
      )}

      {/* Navigation */}
      {!loading && (
        <div className="flex items-center justify-between mt-6 gap-3">
          {stepIndex > 0 ? (
            <Button variant="secondary" onClick={handleBack} className="gap-1">
              <ChevronLeft className="w-4 h-4" />
              {tCommon("back")}
            </Button>
          ) : (
            <Button variant="ghost" onClick={onCancel}>
              {tCommon("cancel")}
            </Button>
          )}

          {!isLastStep ? (
            <Button onClick={handleNext} className="gap-1">
              {tCommon("continue")}
              <ChevronRight className="w-4 h-4" />
            </Button>
          ) : (
            <Button onClick={handleGenerate} className="gap-2 glow-sm">
              <Sparkles className="w-4 h-4" />
              {t("onboarding.generatePlan")}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
