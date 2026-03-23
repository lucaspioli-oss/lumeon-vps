"use client";

import { useEffect, useState } from "react";

interface FinanceMiniChartProps {
  data: number[];
  className?: string;
  labels?: { start?: string; end?: string };
}

export function FinanceMiniChart({ data, className = "", labels }: FinanceMiniChartProps) {
  const [points, setPoints] = useState<string>("");

  useEffect(() => {
    if (data.length === 0) return;

    const width = 200;
    const height = 48;
    const padding = 5;

    const max = Math.max(...data.map(Math.abs), 1);
    const min = Math.min(...data, 0);

    const chartPoints = data.map((value, index) => {
      const x = (index / (data.length - 1)) * (width - 2 * padding) + padding;
      const normalizedValue = ((value - min) / (max - min)) * (height - 2 * padding);
      const y = height - normalizedValue - padding;
      return `${x},${y}`;
    }).join(" ");

    setPoints(chartPoints);
  }, [data]);

  if (data.length === 0) return null;

  const hasPositive = data.some(v => v > 0);
  const strokeColor = hasPositive ? "#10b981" : "#ef4444";

  return (
    <div className={className}>
      <svg
        width="100%"
        height="48"
        viewBox="0 0 200 48"
        preserveAspectRatio="none"
      >
        <polyline
          points={points}
          fill="none"
          stroke={strokeColor}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.8"
        />
        <polyline
          points={`0,48 ${points} 200,48`}
          fill={strokeColor}
          opacity="0.1"
        />
      </svg>
      {labels && (
        <div className="flex items-center justify-between mt-1">
          <span className="text-[11px] text-zinc-400 dark:text-zinc-500">{labels.start}</span>
          <span className="text-[11px] text-zinc-400 dark:text-zinc-500">{labels.end}</span>
        </div>
      )}
    </div>
  );
}
