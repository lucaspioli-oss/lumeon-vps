"use client";

import { useEffect, useState } from "react";

interface FinanceMiniChartProps {
  data: number[];
  className?: string;
}

export function FinanceMiniChart({ data, className = "" }: FinanceMiniChartProps) {
  const [points, setPoints] = useState<string>("");

  useEffect(() => {
    if (data.length === 0) return;

    const width = 200;
    const height = 60;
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
    <svg
      width="100%"
      height="60"
      viewBox="0 0 200 60"
      className={className}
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
        points={`0,60 ${points} 200,60`}
        fill={strokeColor}
        opacity="0.1"
      />
    </svg>
  );
}
