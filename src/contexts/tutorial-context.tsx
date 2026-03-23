"use client";

import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  type ReactNode,
} from "react";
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

  // Fetch tutorial state on mount
  useEffect(() => {
    if (hasChecked) return;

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

        // Only start tutorial if onboarding is done and tutorial is not completed
        if (data.onboardingCompleted && !data.tutorialCompleted) {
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
  }, [hasChecked]);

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
        setIsTutorialActive(true);
      }
    } catch {
      // non-critical
    }
  }, []);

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
