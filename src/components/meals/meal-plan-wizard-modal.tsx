"use client";

import { useState, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { X, ChevronLeft, ChevronRight, Sparkles } from "lucide-react";
import { GeneratingOverlay } from "./generating-overlay";
import { cn } from "@/lib/utils";
import { calculateTDEE, calculateTDEEWithDeadline, validateDeadline } from "@/lib/tdee";
import type {
  MealPlanOnboarding,
  MealPlanObjective,
  MealPlanMealsPerDay,
  DietaryStyleOption,
  RestrictionOption,
  Gender,
  ActivityLevel,
} from "@/types/meal-plan";

interface MealPlanWizardModalProps {
  isOpen: boolean;
  onClose: () => void;
  onGenerate: (payload: MealPlanOnboarding) => Promise<void>;
  generating: boolean;
  initialData?: MealPlanOnboarding | null;
}

const OBJECTIVES: { value: MealPlanObjective; label: string; emoji: string }[] = [
  { value: "emagrecer", label: "Perder peso", emoji: "🏃" },
  { value: "manter", label: "Manter peso", emoji: "⚖️" },
  { value: "ganhar_massa", label: "Ganhar massa", emoji: "💪" },
  { value: "energia", label: "Mais energia", emoji: "⚡" },
  { value: "equilibrar", label: "Equilibrar", emoji: "🥗" },
];

const MEALS_OPTIONS: { value: MealPlanMealsPerDay; label: string }[] = [
  { value: 3, label: "3 refeições" },
  { value: 4, label: "4 refeições" },
  { value: 5, label: "5 refeições" },
];

const DIETARY_STYLES: { value: DietaryStyleOption; label: string; emoji: string }[] = [
  { value: "simples", label: "Simples", emoji: "🍳" },
  { value: "rapida", label: "Rápida", emoji: "⏱️" },
  { value: "barata", label: "Econômica", emoji: "💰" },
  { value: "variada", label: "Variada", emoji: "🌈" },
];

const RESTRICTIONS: { value: RestrictionOption; label: string; emoji: string }[] = [
  { value: "nenhuma", label: "Nenhuma", emoji: "✅" },
  { value: "vegetariano", label: "Vegetariano", emoji: "🥬" },
  { value: "vegano", label: "Vegano", emoji: "🌱" },
  { value: "lactose", label: "Sem lactose", emoji: "🥛" },
  { value: "gluten", label: "Sem glúten", emoji: "🌾" },
  { value: "outra", label: "Outra", emoji: "📝" },
];

const GENDERS: { value: Gender; label: string; emoji: string }[] = [
  { value: "male", label: "Masculino", emoji: "♂️" },
  { value: "female", label: "Feminino", emoji: "♀️" },
];

const ACTIVITY_LEVELS: { value: ActivityLevel; label: string; emoji: string }[] = [
  { value: "sedentary", label: "Sedentário", emoji: "🪑" },
  { value: "light", label: "Leve", emoji: "🚶" },
  { value: "moderate", label: "Moderado", emoji: "🏃" },
  { value: "active", label: "Ativo", emoji: "💪" },
  { value: "very_active", label: "Muito ativo", emoji: "🏋️" },
];

const DEADLINE_OPTIONS: { value: number; label: string }[] = [
  { value: 4, label: "1 mês" },
  { value: 8, label: "2 meses" },
  { value: 12, label: "3 meses" },
  { value: 16, label: "4 meses" },
  { value: 24, label: "6 meses" },
  { value: 36, label: "9 meses" },
  { value: 48, label: "1 ano" },
];

const TOTAL_STEPS = 4;

export function MealPlanWizardModal({
  isOpen,
  onClose,
  onGenerate,
  generating,
  initialData,
}: MealPlanWizardModalProps) {
  const [step, setStep] = useState(0);
  const [objective, setObjective] = useState<MealPlanObjective>(
    initialData?.objective ?? "equilibrar"
  );
  const [mealsPerDay, setMealsPerDay] = useState<MealPlanMealsPerDay>(
    initialData?.mealsPerDay ?? 4
  );
  const [gender, setGender] = useState<Gender | null>(
    initialData?.gender ?? null
  );
  const [activityLevel, setActivityLevel] = useState<ActivityLevel>(
    initialData?.activityLevel ?? "moderate"
  );
  const [heightCm, setHeightCm] = useState<string>(
    initialData?.heightCm?.toString() ?? ""
  );
  const [weightKg, setWeightKg] = useState<string>(
    initialData?.weightKg?.toString() ?? ""
  );
  const [age, setAge] = useState<string>(
    initialData?.age?.toString() ?? ""
  );
  const [goalWeightKg, setGoalWeightKg] = useState<string>(
    initialData?.goalWeightKg?.toString() ?? ""
  );
  const [deadlineWeeks, setDeadlineWeeks] = useState<number | null>(
    initialData?.deadlineWeeks ?? null
  );
  const [dietaryStyle, setDietaryStyle] = useState<DietaryStyleOption[]>(
    initialData?.dietaryStyle ?? []
  );
  const [restrictions, setRestrictions] = useState<RestrictionOption[]>(
    initialData?.restrictions ?? ["nenhuma"]
  );
  const [notes, setNotes] = useState<string>(initialData?.notes ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});

  const needsDeadline = objective === "emagrecer" || objective === "ganhar_massa";

  // Real-time TDEE preview (uses deadline-based calc when available)
  const tdeePreview = useMemo(() => {
    const w = Number(weightKg);
    const h = Number(heightCm);
    const a = Number(age);
    const g = gender ?? "male";
    const al = activityLevel;
    if (w > 0 && h > 0 && a > 0) {
      const gw = Number(goalWeightKg);
      if (needsDeadline && gw > 0 && deadlineWeeks && deadlineWeeks > 0) {
        return calculateTDEEWithDeadline(w, h, a, objective, gw, deadlineWeeks, g, al);
      }
      return calculateTDEE(w, h, a, objective, gw || undefined, g, al);
    }
    return null;
  }, [weightKg, heightCm, age, goalWeightKg, objective, deadlineWeeks, needsDeadline, gender, activityLevel]);

  // Deadline validation
  const deadlineValidation = useMemo(() => {
    const w = Number(weightKg);
    const gw = Number(goalWeightKg);
    if (!needsDeadline || !deadlineWeeks || w <= 0 || gw <= 0 || w === gw) return null;
    return validateDeadline(w, gw, deadlineWeeks, objective);
  }, [weightKg, goalWeightKg, deadlineWeeks, objective, needsDeadline]);

  if (!isOpen) return null;

  const toggleDietaryStyle = (value: DietaryStyleOption) => {
    setDietaryStyle((prev) =>
      prev.includes(value) ? prev.filter((v) => v !== value) : [...prev, value]
    );
  };

  const toggleRestriction = (value: RestrictionOption) => {
    if (value === "nenhuma") {
      setRestrictions(["nenhuma"]);
      return;
    }
    setRestrictions((prev) => {
      const without = prev.filter((v) => v !== "nenhuma");
      if (without.includes(value)) {
        const result = without.filter((v) => v !== value);
        return result.length === 0 ? ["nenhuma"] : result;
      }
      return [...without, value];
    });
  };

  const validateStep = (): boolean => {
    const newErrors: Record<string, string> = {};

    if (step === 1) {
      if (heightCm) {
        const h = Number(heightCm);
        if (isNaN(h) || h < 80 || h > 250) {
          newErrors.heightCm = "Entre 80 e 250 cm";
        }
      }
      if (weightKg) {
        const w = Number(weightKg);
        if (isNaN(w) || w < 20 || w > 300) {
          newErrors.weightKg = "Entre 20 e 300 kg";
        }
      }
      if (age) {
        const a = Number(age);
        if (isNaN(a) || a < 10 || a > 120) {
          newErrors.age = "Entre 10 e 120 anos";
        }
      }
      if (goalWeightKg) {
        const g = Number(goalWeightKg);
        if (isNaN(g) || g < 20 || g > 300) {
          newErrors.goalWeightKg = "Entre 20 e 300 kg";
        }
      }
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleNext = () => {
    if (!validateStep()) return;
    if (step < TOTAL_STEPS - 1) setStep(step + 1);
  };

  const handleBack = () => {
    if (step > 0) setStep(step - 1);
  };

  const handleGenerate = async () => {
    if (!validateStep()) return;

    const payload: MealPlanOnboarding = {
      objective,
      mealsPerDay,
      gender: gender ?? undefined,
      activityLevel,
      heightCm: heightCm ? Number(heightCm) : undefined,
      weightKg: weightKg ? Number(weightKg) : undefined,
      age: age ? Number(age) : undefined,
      goalWeightKg: goalWeightKg ? Number(goalWeightKg) : undefined,
      deadlineWeeks: needsDeadline && deadlineWeeks ? deadlineWeeks : undefined,
      dietaryStyle,
      restrictions,
      notes: notes.trim() || undefined,
      locale: "pt-BR",
    };

    await onGenerate(payload);
  };

  const handleClose = () => {
    if (generating) return;
    setStep(0);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
      onClick={handleClose}
    >
      <div
        className="bg-white dark:bg-surface-card rounded-2xl w-full max-w-lg p-6 animate-in slide-in-from-bottom duration-300 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-xl font-bold text-zinc-900 dark:text-zinc-100">
            Plano Alimentar
          </h2>
          <button
            onClick={handleClose}
            disabled={generating}
            className="p-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors disabled:opacity-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Progress */}
        <div className="flex gap-1.5 mb-6">
          {Array.from({ length: TOTAL_STEPS }).map((_, i) => (
            <div
              key={i}
              className={cn(
                "h-1.5 flex-1 rounded-full transition-colors",
                i <= step
                  ? "bg-primary-500"
                  : "bg-zinc-200 dark:bg-zinc-700"
              )}
            />
          ))}
        </div>

        {/* Generating overlay */}
        {generating && (
          <GeneratingOverlay active={generating} type="generate" />
        )}

        {/* Step 0: Objective + Meals Per Day */}
        {!generating && step === 0 && (
          <div className="space-y-5">
            <div>
              <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-3">
                Qual é o seu objetivo?
              </label>
              <div className="grid grid-cols-2 gap-2">
                {OBJECTIVES.map((obj) => (
                  <button
                    key={obj.value}
                    type="button"
                    onClick={() => setObjective(obj.value)}
                    className={cn(
                      "py-3 px-4 rounded-xl font-medium transition-all text-sm text-left",
                      objective === obj.value
                        ? "bg-primary-600 text-white glow-sm"
                        : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-700"
                    )}
                  >
                    <span className="mr-2">{obj.emoji}</span>
                    {obj.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-3">
                Refeições por dia
              </label>
              <div className="grid grid-cols-3 gap-2">
                {MEALS_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setMealsPerDay(opt.value)}
                    className={cn(
                      "py-3 px-3 rounded-xl font-medium transition-all text-sm",
                      mealsPerDay === opt.value
                        ? "bg-primary-600 text-white glow-sm"
                        : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-700"
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Step 1: Biometrics (Gender, Activity Level, Height, Weight, Age, Goal Weight) */}
        {!generating && step === 1 && (
          <div className="space-y-4">
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              Preencha para calcular suas metas de calorias e macros.
            </p>

            {/* Gender */}
            <div>
              <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">
                Sexo biológico (opcional)
              </label>
              <div className="grid grid-cols-2 gap-2">
                {GENDERS.map((g) => (
                  <button
                    key={g.value}
                    type="button"
                    onClick={() => setGender(gender === g.value ? null : g.value)}
                    className={cn(
                      "py-2.5 px-3 rounded-xl font-medium transition-all text-sm",
                      gender === g.value
                        ? "bg-primary-600 text-white glow-sm"
                        : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-700"
                    )}
                  >
                    <span className="mr-1.5">{g.emoji}</span>
                    {g.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Activity Level */}
            <div>
              <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">
                Nível de atividade
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {ACTIVITY_LEVELS.map((al) => (
                  <button
                    key={al.value}
                    type="button"
                    onClick={() => setActivityLevel(al.value)}
                    className={cn(
                      "py-2 px-2 rounded-xl font-medium transition-all text-xs",
                      activityLevel === al.value
                        ? "bg-primary-600 text-white glow-sm"
                        : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-700"
                    )}
                  >
                    <span className="mr-1">{al.emoji}</span>
                    {al.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Input
                label="Idade"
                type="number"
                placeholder="Ex: 25"
                value={age}
                onChange={(e) => setAge(e.target.value)}
                error={errors.age}
              />
              <Input
                label="Altura (cm)"
                type="number"
                placeholder="Ex: 175"
                value={heightCm}
                onChange={(e) => setHeightCm(e.target.value)}
                error={errors.heightCm}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Input
                label="Peso atual (kg)"
                type="number"
                placeholder="Ex: 67"
                value={weightKg}
                onChange={(e) => setWeightKg(e.target.value)}
                error={errors.weightKg}
              />
              <Input
                label="Peso meta (kg)"
                type="number"
                placeholder="Ex: 71"
                value={goalWeightKg}
                onChange={(e) => setGoalWeightKg(e.target.value)}
                error={errors.goalWeightKg}
              />
            </div>

            {/* Deadline selector — only for weight change objectives */}
            {needsDeadline && Number(weightKg) > 0 && Number(goalWeightKg) > 0 && Number(weightKg) !== Number(goalWeightKg) && (
              <div>
                <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">
                  Em quanto tempo quer atingir {Number(goalWeightKg)}kg?
                </label>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-1.5">
                  {DEADLINE_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setDeadlineWeeks(opt.value)}
                      className={cn(
                        "py-2 px-2 rounded-lg font-medium transition-all text-xs",
                        deadlineWeeks === opt.value
                          ? "bg-primary-600 text-white glow-sm"
                          : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-700"
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {/* Deadline validation feedback */}
                {deadlineValidation && (
                  <div className={cn(
                    "mt-2 px-3 py-2 rounded-lg text-xs font-medium",
                    deadlineValidation.status === "healthy" && "bg-green-950/30 border border-green-800/30 text-green-400",
                    deadlineValidation.status === "aggressive" && "bg-yellow-950/30 border border-yellow-800/30 text-yellow-400",
                    deadlineValidation.status === "unrealistic" && "bg-red-950/30 border border-red-800/30 text-red-400"
                  )}>
                    {deadlineValidation.status === "healthy" && "✅ "}
                    {deadlineValidation.status === "aggressive" && "⚠️ "}
                    {deadlineValidation.status === "unrealistic" && "🚫 "}
                    {deadlineValidation.message}
                    {deadlineValidation.status !== "healthy" && deadlineValidation.suggestedWeeks !== deadlineWeeks && (
                      <button
                        type="button"
                        onClick={() => setDeadlineWeeks(deadlineValidation.suggestedWeeks)}
                        className="ml-2 underline hover:text-zinc-800 dark:hover:text-zinc-100 transition-colors"
                      >
                        Usar {deadlineValidation.suggestedWeeks} sem
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* TDEE Preview */}
            {tdeePreview && (
              <div className="bg-primary-500/10 border border-primary-500/30 rounded-xl p-3">
                <p className="text-xs font-semibold text-primary-400 mb-1.5">Meta diária estimada</p>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 text-center">
                  <div>
                    <p className="text-lg font-bold text-zinc-800 dark:text-zinc-100">{tdeePreview.dailyCalories}</p>
                    <p className="text-[10px] text-zinc-400">kcal</p>
                  </div>
                  <div>
                    <p className="text-lg font-bold text-blue-400">{tdeePreview.dailyProteinG}g</p>
                    <p className="text-[10px] text-zinc-400">proteína</p>
                  </div>
                  <div>
                    <p className="text-lg font-bold text-yellow-400">{tdeePreview.dailyCarbsG}g</p>
                    <p className="text-[10px] text-zinc-400">carbs</p>
                  </div>
                  <div>
                    <p className="text-lg font-bold text-orange-400">{tdeePreview.dailyFatG}g</p>
                    <p className="text-[10px] text-zinc-400">gordura</p>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Step 2: Dietary Style + Restrictions */}
        {!generating && step === 2 && (
          <div className="space-y-5">
            <div>
              <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-3">
                Estilo de alimentação preferido
              </label>
              <div className="grid grid-cols-2 gap-2">
                {DIETARY_STYLES.map((style) => (
                  <button
                    key={style.value}
                    type="button"
                    onClick={() => toggleDietaryStyle(style.value)}
                    className={cn(
                      "py-3 px-4 rounded-xl font-medium transition-all text-sm text-left",
                      dietaryStyle.includes(style.value)
                        ? "bg-primary-600 text-white glow-sm"
                        : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-700"
                    )}
                  >
                    <span className="mr-2">{style.emoji}</span>
                    {style.label}
                  </button>
                ))}
              </div>
              <p className="text-xs text-zinc-500 mt-2">Selecione quantos quiser</p>
            </div>

            <div>
              <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-3">
                Restrições alimentares
              </label>
              <div className="grid grid-cols-2 gap-2">
                {RESTRICTIONS.map((r) => (
                  <button
                    key={r.value}
                    type="button"
                    onClick={() => toggleRestriction(r.value)}
                    className={cn(
                      "py-3 px-4 rounded-xl font-medium transition-all text-sm text-left",
                      restrictions.includes(r.value)
                        ? "bg-primary-600 text-white glow-sm"
                        : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-700"
                    )}
                  >
                    <span className="mr-2">{r.emoji}</span>
                    {r.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Step 3: Notes + Confirmation */}
        {!generating && step === 3 && (
          <div className="space-y-5">
            <div>
              <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">
                Observações (opcional)
              </label>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Ex: Prefiro alimentos sem açúcar, gosto de ovos no café..."
                maxLength={500}
                rows={3}
                className={cn(
                  "w-full px-4 py-2 rounded-xl border transition-colors resize-none",
                  "bg-white dark:bg-zinc-800",
                  "border-zinc-300 dark:border-zinc-600",
                  "text-zinc-900 dark:text-zinc-100",
                  "placeholder-zinc-400 dark:placeholder-zinc-500",
                  "focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                )}
              />
              <p className="text-xs text-zinc-500 mt-1">{notes.length}/500</p>
            </div>

            {/* Summary */}
            <div className="bg-zinc-50 dark:bg-zinc-800/50 rounded-xl p-4 space-y-2">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 mb-2">
                Resumo
              </h3>
              <div className="text-sm text-zinc-600 dark:text-zinc-400 space-y-1">
                <p>
                  <span className="font-medium text-zinc-900 dark:text-zinc-200">Objetivo:</span>{" "}
                  {OBJECTIVES.find((o) => o.value === objective)?.label}
                </p>
                <p>
                  <span className="font-medium text-zinc-900 dark:text-zinc-200">Refeições:</span>{" "}
                  {mealsPerDay} por dia
                </p>
                {gender && (
                  <p>
                    <span className="font-medium text-zinc-900 dark:text-zinc-200">Sexo:</span>{" "}
                    {GENDERS.find((g) => g.value === gender)?.label}
                  </p>
                )}
                <p>
                  <span className="font-medium text-zinc-900 dark:text-zinc-200">Atividade:</span>{" "}
                  {ACTIVITY_LEVELS.find((al) => al.value === activityLevel)?.label}
                </p>
                {age && (
                  <p>
                    <span className="font-medium text-zinc-900 dark:text-zinc-200">Idade:</span>{" "}
                    {age} anos
                  </p>
                )}
                {heightCm && (
                  <p>
                    <span className="font-medium text-zinc-900 dark:text-zinc-200">Altura:</span>{" "}
                    {heightCm} cm
                  </p>
                )}
                {weightKg && (
                  <p>
                    <span className="font-medium text-zinc-900 dark:text-zinc-200">Peso atual:</span>{" "}
                    {weightKg} kg
                  </p>
                )}
                {goalWeightKg && (
                  <p>
                    <span className="font-medium text-zinc-900 dark:text-zinc-200">Peso meta:</span>{" "}
                    {goalWeightKg} kg
                  </p>
                )}
                {needsDeadline && deadlineWeeks && (
                  <p>
                    <span className="font-medium text-zinc-900 dark:text-zinc-200">Prazo:</span>{" "}
                    {DEADLINE_OPTIONS.find((d) => d.value === deadlineWeeks)?.label ?? `${deadlineWeeks} semanas`}
                    {deadlineValidation && (
                      <span className={cn(
                        "ml-2 text-xs",
                        deadlineValidation.status === "healthy" ? "text-green-400" :
                        deadlineValidation.status === "aggressive" ? "text-yellow-400" : "text-red-400"
                      )}>
                        ({deadlineValidation.ratePerWeek} kg/sem)
                      </span>
                    )}
                  </p>
                )}
                {dietaryStyle.length > 0 && (
                  <p>
                    <span className="font-medium text-zinc-900 dark:text-zinc-200">Estilo:</span>{" "}
                    {dietaryStyle
                      .map((s) => DIETARY_STYLES.find((d) => d.value === s)?.label)
                      .join(", ")}
                  </p>
                )}
                <p>
                  <span className="font-medium text-zinc-900 dark:text-zinc-200">Restrições:</span>{" "}
                  {restrictions
                    .map((r) => RESTRICTIONS.find((re) => re.value === r)?.label)
                    .join(", ")}
                </p>
              </div>

              {/* TDEE in summary */}
              {tdeePreview && (
                <div className="mt-3 pt-3 border-t border-zinc-200 dark:border-zinc-700">
                  <p className="text-xs font-semibold text-primary-400 mb-1">Meta diária</p>
                  <p className="text-sm text-zinc-600 dark:text-zinc-300">
                    ~{tdeePreview.dailyCalories} kcal | {tdeePreview.dailyProteinG}g prot | {tdeePreview.dailyCarbsG}g carb | {tdeePreview.dailyFatG}g fat
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Navigation */}
        {!generating && (
          <div className="flex items-center justify-between mt-6 gap-3">
            {step > 0 ? (
              <Button
                variant="secondary"
                onClick={handleBack}
                className="gap-1"
              >
                <ChevronLeft className="w-4 h-4" />
                Voltar
              </Button>
            ) : (
              <div />
            )}

            {step < TOTAL_STEPS - 1 ? (
              <Button onClick={handleNext} className="gap-1">
                Próximo
                <ChevronRight className="w-4 h-4" />
              </Button>
            ) : (
              <Button
                onClick={handleGenerate}
                className="gap-2 glow-sm"
              >
                <Sparkles className="w-4 h-4" />
                Gerar Plano
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
