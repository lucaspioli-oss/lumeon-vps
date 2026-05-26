"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import { useTranslations } from "next-intl";
import { useTutorial } from "@/contexts/tutorial-context";
import { ChevronLeft, ChevronRight, X, Sparkles } from "lucide-react";

interface TargetRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

type TooltipPlacement = "top" | "bottom" | "left" | "right";

const PADDING = 8; // padding around the highlighted element
const TOOLTIP_GAP = 12; // gap between highlight and tooltip
const VIEWPORT_MARGIN = 16; // min distance from viewport edges

export function TutorialOverlay() {
  const t = useTranslations("tutorial");
  const {
    isTutorialActive,
    currentStep,
    currentStepIndex,
    totalSteps,
    nextStep,
    prevStep,
    skipTutorial,
  } = useTutorial();

  const [targetRect, setTargetRect] = useState<TargetRect | null>(null);
  const [tooltipPlacement, setTooltipPlacement] = useState<TooltipPlacement>("bottom");
  const [isVisible, setIsVisible] = useState(false);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const prevStepRef = useRef<string | null>(null);

  // Measure the target element and compute tooltip placement
  const measureTarget = useCallback(() => {
    if (!currentStep) return;

    // Pode haver múltiplos elementos com o mesmo ID (variantes mobile vs desktop
    // ocultas por lg:hidden / hidden lg:block). getElementById sempre retorna
    // o primeiro do DOM, podendo cair no oculto. Pegamos o primeiro com área
    // > 0 (visível no breakpoint atual).
    const candidates = document.querySelectorAll<HTMLElement>(
      `[id="${CSS.escape(currentStep.targetId)}"]`,
    );
    let el: HTMLElement | null = null;
    let rect: DOMRect | null = null;
    for (const candidate of candidates) {
      const r = candidate.getBoundingClientRect();
      if (r.width > 0 || r.height > 0) {
        el = candidate;
        rect = r;
        break;
      }
    }

    if (!el || !rect) {
      // Nenhum variante visível — centraliza o card.
      setTargetRect(null);
      setTooltipPlacement("bottom");
      return;
    }

    setTargetRect({
      top: rect.top + window.scrollY,
      left: rect.left + window.scrollX,
      width: rect.width,
      height: rect.height,
    });

    // Scroll element into view if needed
    const viewportTop = window.scrollY;
    const viewportBottom = viewportTop + window.innerHeight;
    const elTop = rect.top + window.scrollY;
    const elBottom = elTop + rect.height;

    if (elTop < viewportTop + 80 || elBottom > viewportBottom - 120) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      // Re-measure after scroll
      setTimeout(() => {
        const newRect = el.getBoundingClientRect();
        setTargetRect({
          top: newRect.top + window.scrollY,
          left: newRect.left + window.scrollX,
          width: newRect.width,
          height: newRect.height,
        });
      }, 400);
    }

    // Determine placement
    if (currentStep.position) {
      setTooltipPlacement(currentStep.position);
    } else {
      // Auto: prefer bottom, fall back to top if not enough space
      const spaceBelow = window.innerHeight - rect.bottom;
      const spaceAbove = rect.top;
      if (spaceBelow > 220) {
        setTooltipPlacement("bottom");
      } else if (spaceAbove > 220) {
        setTooltipPlacement("top");
      } else {
        setTooltipPlacement("bottom");
      }
    }
  }, [currentStep]);

  // When step changes, handle transition
  useEffect(() => {
    if (!currentStep || !isTutorialActive) {
      setIsVisible(false);
      return;
    }

    const stepId = currentStep.id;
    if (prevStepRef.current && prevStepRef.current !== stepId) {
      // Transitioning between steps
      setIsTransitioning(true);
      setIsVisible(false);
      const timer = setTimeout(() => {
        measureTarget();
        setIsTransitioning(false);
        setIsVisible(true);
      }, 200);
      prevStepRef.current = stepId;
      return () => clearTimeout(timer);
    } else {
      // First step or same step
      prevStepRef.current = stepId;
      measureTarget();
      const timer = setTimeout(() => setIsVisible(true), 100);
      return () => clearTimeout(timer);
    }
  }, [currentStep, isTutorialActive, measureTarget]);

  // Re-measure on resize/scroll
  useEffect(() => {
    if (!isTutorialActive) return;

    const handleResize = () => measureTarget();
    window.addEventListener("resize", handleResize);
    window.addEventListener("scroll", handleResize, { passive: true });
    return () => {
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("scroll", handleResize);
    };
  }, [isTutorialActive, measureTarget]);

  // Keyboard navigation
  useEffect(() => {
    if (!isTutorialActive) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        skipTutorial();
      } else if (e.key === "ArrowRight" || e.key === "Enter") {
        nextStep();
      } else if (e.key === "ArrowLeft") {
        prevStep();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isTutorialActive, nextStep, prevStep, skipTutorial]);

  if (!isTutorialActive || !currentStep) return null;

  const isLastStep = currentStepIndex === totalSteps - 1;
  const isFirstStep = currentStepIndex === 0;

  // Compute cutout position (viewport-relative for the SVG overlay)
  const cutout = targetRect
    ? {
        x: targetRect.left - window.scrollX - PADDING,
        y: targetRect.top - window.scrollY - PADDING,
        w: targetRect.width + PADDING * 2,
        h: targetRect.height + PADDING * 2,
      }
    : null;

  // Compute tooltip position
  const computeTooltipStyle = (): React.CSSProperties => {
    if (!targetRect) {
      // Center in viewport
      return {
        position: "fixed",
        top: "50%",
        left: "50%",
        transform: "translate(-50%, -50%)",
        maxWidth: "min(360px, calc(100vw - 32px))",
      };
    }

    const viewportRect = {
      top: targetRect.top - window.scrollY,
      left: targetRect.left - window.scrollX,
      width: targetRect.width,
      height: targetRect.height,
    };

    const style: React.CSSProperties = {
      position: "fixed",
      maxWidth: "min(360px, calc(100vw - 32px))",
    };

    switch (tooltipPlacement) {
      case "bottom":
        style.top = viewportRect.top + viewportRect.height + PADDING + TOOLTIP_GAP;
        style.left = Math.max(
          VIEWPORT_MARGIN,
          Math.min(
            viewportRect.left + viewportRect.width / 2 - 180,
            window.innerWidth - VIEWPORT_MARGIN - 360
          )
        );
        break;
      case "top":
        style.bottom =
          window.innerHeight -
          viewportRect.top +
          PADDING +
          TOOLTIP_GAP;
        style.left = Math.max(
          VIEWPORT_MARGIN,
          Math.min(
            viewportRect.left + viewportRect.width / 2 - 180,
            window.innerWidth - VIEWPORT_MARGIN - 360
          )
        );
        break;
      case "right":
        style.top = Math.max(
          VIEWPORT_MARGIN,
          viewportRect.top + viewportRect.height / 2 - 80
        );
        style.left = viewportRect.left + viewportRect.width + PADDING + TOOLTIP_GAP;
        break;
      case "left":
        style.top = Math.max(
          VIEWPORT_MARGIN,
          viewportRect.top + viewportRect.height / 2 - 80
        );
        style.right =
          window.innerWidth -
          viewportRect.left +
          PADDING +
          TOOLTIP_GAP;
        break;
    }

    return style;
  };

  const slideDir =
    tooltipPlacement === "top"
      ? "translate-y-2"
      : tooltipPlacement === "bottom"
      ? "-translate-y-2"
      : tooltipPlacement === "left"
      ? "translate-x-2"
      : "-translate-x-2";

  return (
    <div
      className="fixed inset-0 z-[9999]"
      style={{ pointerEvents: "auto" }}
      aria-live="polite"
      role="dialog"
      aria-label={t("ariaLabel")}
    >
      {/* Dark overlay with cutout */}
      <svg
        className={`fixed inset-0 w-full h-full transition-opacity duration-300 ${
          isVisible && !isTransitioning ? "opacity-100" : "opacity-0"
        }`}
        style={{ pointerEvents: "none" }}
      >
        <defs>
          <mask id="tutorial-mask">
            <rect x="0" y="0" width="100%" height="100%" fill="white" />
            {cutout && (
              <rect
                x={cutout.x}
                y={cutout.y}
                width={cutout.w}
                height={cutout.h}
                rx="12"
                ry="12"
                fill="black"
              />
            )}
          </mask>
        </defs>
        <rect
          x="0"
          y="0"
          width="100%"
          height="100%"
          fill="rgba(0, 0, 0, 0.65)"
          mask="url(#tutorial-mask)"
        />
      </svg>

      {/* Glow border around the highlighted element */}
      {cutout && (
        <div
          className={`fixed rounded-xl pointer-events-none transition-all duration-300 ${
            isVisible && !isTransitioning ? "opacity-100" : "opacity-0"
          }`}
          style={{
            top: cutout.y - 2,
            left: cutout.x - 2,
            width: cutout.w + 4,
            height: cutout.h + 4,
            border: "2px solid rgba(139, 92, 246, 0.6)",
            boxShadow:
              "0 0 20px rgba(139, 92, 246, 0.3), 0 0 40px rgba(139, 92, 246, 0.15), inset 0 0 20px rgba(139, 92, 246, 0.1)",
          }}
        />
      )}

      {/* Transparent click area over the cutout (blocks interaction with underlying elements) */}
      {cutout && (
        <div
          className="fixed"
          style={{
            top: cutout.y,
            left: cutout.x,
            width: cutout.w,
            height: cutout.h,
            pointerEvents: "auto",
          }}
          onClick={(e) => e.stopPropagation()}
        />
      )}

      {/* Click handler on the backdrop to prevent interaction */}
      <div
        className="fixed inset-0"
        style={{ pointerEvents: "auto" }}
        onClick={(e) => e.stopPropagation()}
      />

      {/* Tooltip card */}
      <div
        ref={tooltipRef}
        className={`z-[10000] transition-all duration-300 ${
          isVisible && !isTransitioning
            ? `opacity-100 translate-x-0 translate-y-0`
            : `opacity-0 ${slideDir}`
        }`}
        style={{
          ...computeTooltipStyle(),
          pointerEvents: "auto",
        }}
      >
        <div className="bg-[#0F172A] border border-slate-700/60 rounded-xl shadow-2xl shadow-black/40 overflow-hidden">
          {/* Header accent line */}
          <div className="h-1 bg-gradient-to-r from-primary-500 via-primary-400 to-violet-400" />

          <div className="p-5">
            {/* Step counter */}
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-primary-400" />
                <span className="text-xs font-semibold text-primary-400 tracking-wide uppercase">
                  {t("stepCounter", { current: currentStepIndex + 1, total: totalSteps })}
                </span>
              </div>
              <button
                onClick={skipTutorial}
                className="text-zinc-500 hover:text-zinc-300 transition-colors p-1 -mr-1"
                aria-label={t("closeTutorial")}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Title */}
            <h3 className="text-lg font-bold text-[#EDEDED] mb-1.5">
              {currentStep.title}
            </h3>

            {/* Description */}
            <p className="text-sm text-[#8A8F98] leading-relaxed mb-5">
              {currentStep.description}
            </p>

            {/* Progress dots */}
            <div className="flex items-center gap-1.5 mb-4">
              {Array.from({ length: totalSteps }).map((_, i) => (
                <div
                  key={i}
                  className={`h-1 rounded-full transition-all duration-300 ${
                    i === currentStepIndex
                      ? "w-6 bg-primary-500"
                      : i < currentStepIndex
                      ? "w-2 bg-primary-700"
                      : "w-2 bg-slate-700"
                  }`}
                />
              ))}
            </div>

            {/* Actions */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                {!isFirstStep && (
                  <button
                    onClick={prevStep}
                    className="flex items-center gap-1 text-sm text-zinc-400 hover:text-zinc-200 transition-colors px-2 py-1.5 rounded-lg hover:bg-slate-800"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    {t("back")}
                  </button>
                )}
              </div>

              <div className="flex items-center gap-3">
                {!isLastStep && (
                  <button
                    onClick={skipTutorial}
                    className="text-sm text-zinc-500 hover:text-zinc-300 transition-colors"
                  >
                    {t("skip")}
                  </button>
                )}
                <button
                  onClick={nextStep}
                  className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold transition-all ${
                    isLastStep
                      ? "bg-gradient-to-r from-primary-600 to-primary-500 hover:from-primary-500 hover:to-primary-400 text-white shadow-lg shadow-primary-500/25"
                      : "bg-primary-600 hover:bg-primary-500 text-white"
                  }`}
                >
                  {isLastStep ? t("start") : t("next")}
                  {!isLastStep && <ChevronRight className="w-4 h-4" />}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
