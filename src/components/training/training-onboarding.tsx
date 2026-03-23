"use client";

import { useState, useMemo } from "react";
import { ChevronLeft, ChevronRight, Sparkles } from "lucide-react";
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

const TRAINING_TYPE_OPTIONS: { value: TrainingType; label: string; icon: string; description: string }[] = [
  { value: "musculacao", label: "Musculação", icon: "🏋️", description: "Academia ou aparelhos" },
  { value: "funcional", label: "Funcional", icon: "💪", description: "Circuitos e condicionamento" },
  { value: "calistenia", label: "Calistenia", icon: "🤸", description: "Peso corporal e progressões" },
  { value: "esporte", label: "Esporte", icon: "🥊", description: "Complementar para um esporte" },
  { value: "casa", label: "Treino em Casa", icon: "🏠", description: "Com o que você tem em casa" },
];

const GOALS_BY_TYPE: Record<TrainingType, { value: TrainingGoal; label: string; description: string }[]> = {
  musculacao: [
    { value: "hipertrofia", label: "Ganhar Massa", description: "Aumentar músculos" },
    { value: "forca", label: "Ficar Mais Forte", description: "Aumentar carga" },
    { value: "emagrecimento", label: "Emagrecer", description: "Perder gordura" },
    { value: "definicao", label: "Definir", description: "Músculos mais visíveis" },
    { value: "saude_geral", label: "Saúde Geral", description: "Bem-estar" },
  ],
  funcional: [
    { value: "condicionamento", label: "Condicionamento", description: "Fôlego e resistência" },
    { value: "emagrecimento", label: "Emagrecer", description: "Queimar gordura" },
    { value: "mobilidade", label: "Mobilidade", description: "Flexibilidade e movimento" },
    { value: "saude_geral", label: "Saúde Geral", description: "Bem-estar" },
  ],
  calistenia: [
    { value: "forca", label: "Força", description: "Ficar mais forte" },
    { value: "progressoes", label: "Aprender Movimentos", description: "Muscle-up, handstand..." },
    { value: "resistencia", label: "Resistência", description: "Mais reps, mais séries" },
    { value: "definicao", label: "Definir", description: "Corpo definido" },
  ],
  esporte: [
    { value: "condicionamento", label: "Condicionamento", description: "Fôlego pro esporte" },
    { value: "forca", label: "Força", description: "Mais potência" },
    { value: "prevencao_lesao", label: "Prevenir Lesões", description: "Fortalecer articulações" },
    { value: "performance", label: "Performance", description: "Render mais no esporte" },
  ],
  casa: [
    { value: "emagrecimento", label: "Emagrecer", description: "Perder gordura" },
    { value: "tonificacao", label: "Tonificar", description: "Corpo firme" },
    { value: "manutencao", label: "Manter Forma", description: "Não perder o shape" },
    { value: "saude_geral", label: "Saúde Geral", description: "Bem-estar" },
  ],
};

const SPORT_OPTIONS: { value: TrainingSport; label: string; icon: string }[] = [
  { value: "boxe", label: "Boxe", icon: "🥊" },
  { value: "muay_thai", label: "Muay Thai", icon: "🦵" },
  { value: "jiu_jitsu", label: "Jiu-Jitsu", icon: "🤼" },
  { value: "mma", label: "MMA", icon: "👊" },
  { value: "futebol", label: "Futebol", icon: "⚽" },
  { value: "basquete", label: "Basquete", icon: "🏀" },
  { value: "natacao", label: "Natação", icon: "🏊" },
  { value: "tenis", label: "Tênis", icon: "🎾" },
  { value: "outro", label: "Outro", icon: "📝" },
];

const SPORT_FOCUS_OPTIONS: Record<string, { value: string; label: string; description: string }[]> = {
  boxe: [
    { value: "potencia_soco", label: "Potência de Soco", description: "Explosão e força no golpe" },
    { value: "footwork", label: "Footwork e Agilidade", description: "Movimentação no ringue" },
    { value: "resistencia_rounds", label: "Resistência", description: "Aguentar mais rounds" },
    { value: "geral", label: "Completo", description: "Um pouco de tudo" },
  ],
  muay_thai: [
    { value: "chutes_potencia", label: "Potência de Chutes", description: "Low kicks, middle kicks" },
    { value: "clinch_forca", label: "Clinch e Força", description: "Dominar no clinch" },
    { value: "resistencia_rounds", label: "Resistência", description: "Aguentar mais rounds" },
    { value: "geral", label: "Completo", description: "Um pouco de tudo" },
  ],
  jiu_jitsu: [
    { value: "grip_forca", label: "Grip e Força", description: "Pegada forte e controle" },
    { value: "explosao_guard", label: "Explosão", description: "Raspagens e finalizações" },
    { value: "resistencia_rolar", label: "Resistência", description: "Aguentar mais rounds de rola" },
    { value: "geral", label: "Completo", description: "Um pouco de tudo" },
  ],
  mma: [
    { value: "striking_power", label: "Potência de Golpes", description: "Socos e chutes mais fortes" },
    { value: "wrestling_forca", label: "Wrestling e Força", description: "Quedas e controle" },
    { value: "cardio_mma", label: "Cardio MMA", description: "Aguentar 3-5 rounds" },
    { value: "geral", label: "Completo", description: "Um pouco de tudo" },
  ],
  futebol: [
    { value: "aceleracao", label: "Aceleração", description: "Sprints mais explosivos" },
    { value: "forca_pernas", label: "Força de Pernas", description: "Chute e salto mais fortes" },
    { value: "resistencia_campo", label: "Resistência", description: "Correr o jogo todo" },
    { value: "geral", label: "Completo", description: "Um pouco de tudo" },
  ],
  basquete: [
    { value: "salto_explosao", label: "Salto e Explosão", description: "Impulsão vertical" },
    { value: "agilidade_lateral", label: "Agilidade Lateral", description: "Marcação e mudança de direção" },
    { value: "resistencia_quadra", label: "Resistência", description: "Manter intensidade" },
    { value: "geral", label: "Completo", description: "Um pouco de tudo" },
  ],
  natacao: [
    { value: "forca_bracos", label: "Força de Braçada", description: "Mais potência na água" },
    { value: "core_rotacao", label: "Core e Rotação", description: "Estabilidade e giro" },
    { value: "resistencia_agua", label: "Resistência", description: "Nadar mais e melhor" },
    { value: "geral", label: "Completo", description: "Um pouco de tudo" },
  ],
  tenis: [
    { value: "potencia_raquete", label: "Potência de Golpe", description: "Saque e forehand mais fortes" },
    { value: "agilidade_quadra", label: "Agilidade", description: "Movimentação na quadra" },
    { value: "resistencia_sets", label: "Resistência", description: "Aguentar sets longos" },
    { value: "geral", label: "Completo", description: "Um pouco de tudo" },
  ],
};

const LEVEL_OPTIONS: { value: TrainingLevel; label: string; description: string }[] = [
  { value: "iniciante", label: "Iniciante", description: "Menos de 6 meses treinando" },
  { value: "intermediario", label: "Intermediário", description: "6 meses a 2 anos treinando" },
  { value: "avancado", label: "Avançado", description: "Mais de 2 anos treinando" },
];

const FREQUENCY_OPTIONS = [2, 3, 4, 5, 6];
const TIME_OPTIONS = [30, 45, 60, 75, 90];

const EQUIPMENT_ITEMS: { value: TrainingEquipmentItem; label: string; icon: string }[] = [
  { value: "halteres", label: "Halteres", icon: "🏋️" },
  { value: "elasticos", label: "Elásticos", icon: "🔗" },
  { value: "barra_fixa", label: "Barra Fixa", icon: "💪" },
  { value: "colchonete", label: "Colchonete", icon: "🧘" },
  { value: "banco", label: "Banco", icon: "🪑" },
  { value: "kettlebell", label: "Kettlebell", icon: "🔔" },
  { value: "nenhum", label: "Só meu corpo", icon: "🤸" },
];

// Types that need equipment selection
const NEEDS_EQUIPMENT: TrainingType[] = ["casa", "calistenia", "funcional"];

type StepId = "tipo" | "objetivo" | "esporte" | "foco" | "nivel_freq" | "equipamento" | "tempo_contexto";

// ==================== COMPONENT ====================

export function TrainingOnboarding({
  onComplete,
  onCancel,
}: TrainingOnboardingProps) {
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
        throw new Error("Erro ao gerar plano");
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
          <p className="text-sm text-zinc-400">Gerando seu plano de treino...</p>
          <p className="text-xs text-zinc-500">Isso pode levar alguns segundos</p>
        </div>
      )}

      {/* Step: Tipo de Treino */}
      {!loading && currentStep === "tipo" && (
        <OnboardingStep
          title="Como você quer treinar?"
          subtitle="Escolha o estilo principal do seu treino"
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
                  <span className="text-sm font-semibold block">{opt.label}</span>
                  <span
                    className={cn(
                      "text-xs mt-0.5 block",
                      trainingType === opt.value ? "text-white/70" : "text-zinc-500"
                    )}
                  >
                    {opt.description}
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
          title="Qual é o seu objetivo?"
          subtitle="Escolha o principal foco do seu treino"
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
                <span className="text-sm font-semibold block">{opt.label}</span>
                <span
                  className={cn(
                    "text-xs mt-0.5 block",
                    goal === opt.value ? "text-white/70" : "text-zinc-500"
                  )}
                >
                  {opt.description}
                </span>
              </button>
            ))}
          </div>
        </OnboardingStep>
      )}

      {/* Step: Esporte (conditional) */}
      {!loading && currentStep === "esporte" && (
        <OnboardingStep
          title="Qual esporte?"
          subtitle="O treino vai ser adaptado para ele"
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
                <span className="text-sm font-semibold">{opt.label}</span>
              </button>
            ))}
          </div>
          {sport === "outro" && (
            <input
              type="text"
              value={sportCustom}
              onChange={(e) => setSportCustom(e.target.value)}
              placeholder="Qual esporte?"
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
          title="Qual o seu foco?"
          subtitle="Toque para selecionar — o primeiro é a prioridade principal"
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
                    <span className="text-sm font-semibold block">{opt.label}</span>
                    <span
                      className={cn(
                        "text-xs mt-0.5 block",
                        isSelected ? "text-white/70" : "text-zinc-500"
                      )}
                    >
                      {opt.description}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
          {sportFocusList.length === 0 && (
            <p className="text-xs text-zinc-500 mt-2">Selecione pelo menos uma opção</p>
          )}
        </OnboardingStep>
      )}

      {/* Step: Nível + Frequência (combined) */}
      {!loading && currentStep === "nivel_freq" && (
        <OnboardingStep
          title="Experiência e frequência"
          subtitle="Isso ajuda a ajustar a intensidade"
        >
          <div className="space-y-5">
            {/* Level */}
            <div>
              <p className="text-xs text-zinc-400 font-medium mb-2 uppercase tracking-wider">Experiência</p>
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
                    <span className="text-sm font-semibold block">{opt.label}</span>
                    <span
                      className={cn(
                        "text-xs mt-0.5 block",
                        level === opt.value ? "text-white/70" : "text-zinc-500"
                      )}
                    >
                      {opt.description}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Frequency */}
            <div>
              <p className="text-xs text-zinc-400 font-medium mb-2 uppercase tracking-wider">Quantos dias por semana?</p>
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
                    {num}x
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
          title="O que você tem disponível?"
          subtitle="Selecione tudo que você tem"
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
                <span className="text-sm font-semibold">{item.label}</span>
              </button>
            ))}
          </div>
          {equipmentItems.length === 0 && (
            <p className="text-xs text-zinc-500 mt-2">
              Selecione pelo menos uma opção
            </p>
          )}
        </OnboardingStep>
      )}

      {/* Step: Tempo + Contexto (combined) */}
      {!loading && currentStep === "tempo_contexto" && (
        <OnboardingStep
          title="Tempo e detalhes"
          subtitle="Quase lá!"
        >
          <div className="space-y-5">
            {/* Time */}
            <div>
              <p className="text-xs text-zinc-400 font-medium mb-2 uppercase tracking-wider">Tempo por treino</p>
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
                    {min}min
                  </button>
                ))}
              </div>
            </div>

            {/* Context */}
            <div>
              <p className="text-xs text-zinc-400 font-medium mb-2 uppercase tracking-wider">
                Algo mais que a gente precisa saber? <span className="text-zinc-600">(opcional)</span>
              </p>
              <textarea
                value={context}
                onChange={(e) => setContext(e.target.value)}
                placeholder={`Ex: "Tenho dor no ombro", "Quero focar em socos", "Treino de manhã antes do trabalho"...`}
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
                {context.length}/500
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
              Voltar
            </Button>
          ) : (
            <Button variant="ghost" onClick={onCancel}>
              Cancelar
            </Button>
          )}

          {!isLastStep ? (
            <Button onClick={handleNext} className="gap-1">
              Continuar
              <ChevronRight className="w-4 h-4" />
            </Button>
          ) : (
            <Button onClick={handleGenerate} className="gap-2 glow-sm">
              <Sparkles className="w-4 h-4" />
              Gerar Plano
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
