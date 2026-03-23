"use client";

/**
 * Unified dot spinner loading indicator.
 * Replaces all Loader2 animate-spin instances for visual consistency.
 *
 * Sizes:
 * - "xs"  — 12px  (inline in small buttons, w-3)
 * - "sm"  — 16px  (buttons, w-4)
 * - "md"  — 32px  (section loading)
 * - "lg"  — 48px  (full page loading)
 *
 * Dots are positioned using top/left (sin/cos) so that `transform`
 * is free for the GPU-accelerated scale animation in `dot-pulse`.
 */

const SIZE_CONFIG = {
  xs: { container: 12, dots: 4, dotSize: 2, radius: 4 },
  sm: { container: 16, dots: 6, dotSize: 2.5, radius: 5.5 },
  md: { container: 32, dots: 8, dotSize: 5, radius: 12 },
  lg: { container: 48, dots: 8, dotSize: 7, radius: 18 },
} as const;

type SpinnerSize = keyof typeof SIZE_CONFIG;

interface DotSpinnerProps {
  size?: SpinnerSize;
  className?: string;
}

export function DotSpinner({ size = "md", className = "" }: DotSpinnerProps) {
  const config = SIZE_CONFIG[size];
  const angleStep = (2 * Math.PI) / config.dots;

  return (
    <div
      className={`relative inline-block ${className}`}
      style={{ width: config.container, height: config.container }}
    >
      {Array.from({ length: config.dots }).map((_, i) => {
        const angle = i * angleStep;
        const x = config.radius * Math.sin(angle);
        const y = -config.radius * Math.cos(angle);
        return (
          <div
            key={i}
            className="dot-spinner__dot"
            style={{
              width: config.dotSize,
              height: config.dotSize,
              top: `calc(50% + ${y}px - ${config.dotSize / 2}px)`,
              left: `calc(50% + ${x}px - ${config.dotSize / 2}px)`,
              animationDelay: `${i * (1.2 / config.dots)}s`,
            }}
          />
        );
      })}
    </div>
  );
}
