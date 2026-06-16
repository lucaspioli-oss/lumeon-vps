"use client";

import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useRef,
  type ReactNode,
} from "react";
import { usePathname } from "next/navigation";
import { buildTutorialSteps, type TutorialStep } from "@/lib/tutorial-steps";

interface TutorialContextValue {
  /** Whether the tutorial is currently active/showing */
  isTutorialActive: boolean;
  /** Current step object (or null) */
  currentStep: TutorialStep | null;
  /** Current step index (0-based) */
  currentStepIndex: number;
  /** Total steps for this user */
  totalSteps: number;
  /** Advance to the next step. Completes tutorial if on last step. */
  nextStep: () => void;
  /** Go back to the previous step */
  prevStep: () => void;
  /** Skip/dismiss the entire tutorial */
  skipTutorial: () => void;
  /** Re-start the tutorial (for settings page) */
  restartTutorial: () => void;
  /** Whether we are still loading the initial data */
  isLoading: boolean;
}

const TutorialContext = createContext<TutorialContextValue | null>(null);

export function TutorialProvider({ children }: { children: ReactNode }) {
  const [steps, setSteps] = useState<TutorialStep[]>([]);
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [isTutorialActive, setIsTutorialActive] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [hasChecked, setHasChecked] = useState(false);
  const hasCheckedRef = useRef(false);

  // Fetch tutorial state on mount — roda UMA vez por montagem.
  // deps = [] DE PROPÓSITO: se 'hasChecked' (state) estivesse nas deps, o
  // setHasChecked(true) do finally re-rodaria este efeito e o cleanup marcaria
  // cancelled=true ANTES do setTimeout de 800ms disparar — cancelando a ativação
  // e fazendo o tutorial nunca aparecer (bug do auto-start pós-onboarding).
  useEffect(() => {
    if (hasCheckedRef.current) return;
    hasCheckedRef.current = true;

    let cancelled = false;
    const fetchTutorialState = async () => {
      try {
        const res = await fetch("/api/tutorial");
        if (!res.ok) {
          setIsLoading(false);
          setHasChecked(true);
          return;
        }
        const data = await res.json();

        if (cancelled) return;

        // Restart explícito via ?restartTutorial=1 (vindo de Configurações).
        // Tem precedência sobre tutorialCompleted — força reinício mesmo
        // se o user já fez antes. Limpa o query param da URL após.
        const url = new URL(window.location.href);
        const forceRestart = url.searchParams.get("restartTutorial") === "1";
        if (forceRestart) {
          url.searchParams.delete("restartTutorial");
          window.history.replaceState({}, "", url.toString());
        }

        const shouldStart =
          data.onboardingCompleted &&
          (forceRestart || !data.tutorialCompleted);

        if (shouldStart) {
          const userSteps = buildTutorialSteps(data.selectedFeatures || []);
          if (userSteps.length > 0) {
            setSteps(userSteps);
            setCurrentStepIndex(0);
            // Small delay to let dashboard render first
            setTimeout(() => {
              if (!cancelled) {
                setIsTutorialActive(true);
              }
            }, 800);
          }
        }
      } catch {
        // silently fail — tutorial is non-critical
      } finally {
        if (!cancelled) {
          setIsLoading(false);
          setHasChecked(true);
        }
      }
    };

    fetchTutorialState();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const completeTutorial = useCallback(async () => {
    setIsTutorialActive(false);
    try {
      await fetch("/api/tutorial", { method: "POST" });
    } catch {
      // non-critical
    }
  }, []);

  const nextStep = useCallback(() => {
    setCurrentStepIndex((prev) => {
      const next = prev + 1;
      if (next >= steps.length) {
        completeTutorial();
        return prev;
      }
      return next;
    });
  }, [steps.length, completeTutorial]);

  const prevStep = useCallback(() => {
    setCurrentStepIndex((prev) => Math.max(0, prev - 1));
  }, []);

  const skipTutorial = useCallback(() => {
    completeTutorial();
  }, [completeTutorial]);

  const restartTutorial = useCallback(async () => {
    try {
      const res = await fetch("/api/tutorial");
      if (!res.ok) return;
      const data = await res.json();
      const userSteps = buildTutorialSteps(data.selectedFeatures || []);
      if (userSteps.length > 0) {
        setSteps(userSteps);
        setCurrentStepIndex(0);
        // Espera o DOM da página de destino montar antes de ativar — o
        // measureTarget precisa dos elementos #tutorial-* renderizados.
        setTimeout(() => {
          setIsTutorialActive(true);
        }, 400);
      }
    } catch {
      // non-critical
    }
  }, []);

  // Detecta ?restartTutorial=1 vindo de outras páginas (ex: Configurações).
  // O check inicial cobre o primeiro mount; este useEffect cobre navegações
  // posteriores (quando hasChecked já é true).
  const pathname = usePathname();
  useEffect(() => {
    if (!hasChecked) return; // primeiro mount já tratou
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    if (url.searchParams.get("restartTutorial") !== "1") return;
    url.searchParams.delete("restartTutorial");
    window.history.replaceState({}, "", url.toString());
    restartTutorial();
  }, [pathname, hasChecked, restartTutorial]);

  const currentStep =
    isTutorialActive && steps.length > 0 ? steps[currentStepIndex] ?? null : null;

  return (
    <TutorialContext.Provider
      value={{
        isTutorialActive,
        currentStep,
        currentStepIndex,
        totalSteps: steps.length,
        nextStep,
        prevStep,
        skipTutorial,
        restartTutorial,
        isLoading,
      }}
    >
      {children}
    </TutorialContext.Provider>
  );
}

export function useTutorial() {
  const ctx = useContext(TutorialContext);
  if (!ctx) throw new Error("useTutorial must be used within TutorialProvider");
  return ctx;
}
