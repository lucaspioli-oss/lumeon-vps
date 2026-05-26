"use client";

import { useState, useRef, useCallback, useEffect } from "react";
import { useTranslations } from "next-intl";

interface IncomeExpenseBarChartProps {
  data: { date: string; income: number; expense: number }[];
  valuesHidden?: boolean;
}

export function IncomeExpenseBarChart({ data, valuesHidden }: IncomeExpenseBarChartProps) {
  const t = useTranslations("finance");
  const svgRef = useRef<SVGSVGElement>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [animated, setAnimated] = useState(false);
  const [transitioning, setTransitioning] = useState(false);

  useEffect(() => {
    // Phase 1: snap bars to zero (no transition)
    setTransitioning(false);
    setAnimated(false);
    // Phase 2: after paint, enable transition and grow bars up
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        setTransitioning(true);
        setAnimated(true);
      });
    });
  }, [data]);

  const handleMouseMove = useCallback(
    (e: React.MouseEvent<SVGSVGElement>) => {
      const svg = svgRef.current;
      if (!svg || data.length === 0) return;
      const W = 800, PL = 70, PR = 20;
      const cW = W - PL - PR;
      const groupW = cW / data.length;
      const rect = svg.getBoundingClientRect();
      const mouseX = ((e.clientX - rect.left) / rect.width) * W;

      const idx = Math.floor((mouseX - PL) / groupW);
      if (idx >= 0 && idx < data.length) {
        setHoverIdx(idx);
      } else {
        setHoverIdx(null);
      }
    },
    [data]
  );

  const handleMouseLeave = useCallback(() => {
    setHoverIdx(null);
  }, []);

  if (data.length === 0) {
    return (
      <div className="py-12 text-center text-zinc-500">
        Nenhuma transacao registrada neste periodo
      </div>
    );
  }

  const W = 800, H = 200, PL = 70, PR = 20, PT = 15, PB = 30;
  const cW = W - PL - PR;
  const cH = H - PT - PB;

  const allValues = data.flatMap((d) => [d.income, d.expense]);
  const maxVal = Math.max(...allValues, 1);

  const groupW = cW / data.length;
  const barW = Math.min(groupW * 0.35, 30);
  const gap = 3;

  const toY = (v: number) => PT + cH - (v / maxVal) * cH;
  const baseY = PT + cH;

  // Y-axis ticks
  const yTickCount = 4;
  const yTicks: number[] = [];
  for (let i = 0; i <= yTickCount; i++) {
    yTicks.push((maxVal / yTickCount) * i);
  }

  const formatShort = (v: number) => {
    if (valuesHidden) return "•••";
    if (v >= 1000) return `${(v / 1000).toFixed(1)}k`;
    return v.toFixed(0);
  };

  const formatCurrency = (v: number) =>
    valuesHidden ? "R$ ••••" : new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

  const formatDate = (d: string) => {
    const parts = d.split("-");
    return `${parts[2]}/${parts[1]}`;
  };

  const formatDateFull = (d: string) => {
    const parts = d.split("-");
    if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
    return d;
  };

  // X labels: show ~8 max
  const xStep = Math.max(1, Math.ceil(data.length / 8));

  // Hover data
  const hoverData = hoverIdx !== null ? data[hoverIdx] : null;
  const hoverCx = hoverIdx !== null ? PL + groupW * hoverIdx + groupW / 2 : 0;

  // Tooltip positioning
  const tooltipW = 180;
  const tooltipH = 78;
  let tooltipX = hoverCx - tooltipW / 2;
  if (tooltipX < PL) tooltipX = PL;
  if (tooltipX + tooltipW > W - PR) tooltipX = W - PR - tooltipW;
  const tooltipY = 2;

  return (
    <svg
      ref={svgRef}
      viewBox={`0 0 ${W} ${H}`}
      className="w-full h-auto cursor-crosshair"
      preserveAspectRatio="xMidYMid meet"
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
    >
      <defs>
        <filter id="iebGlow" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="2" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <filter id="iebGlowHover" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="4" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* Horizontal grid */}
      {yTicks.map((v, i) => {
        const y = toY(v);
        return (
          <g key={`yg-${i}`}>
            <line x1={PL} y1={y} x2={W - PR} y2={y} stroke="#1A1B20" strokeWidth="0.8" />
            <text x={PL - 8} y={y + 4} fill="#3A3D45" fontSize="11" fontFamily="system-ui" textAnchor="end">
              {formatShort(v)}
            </text>
          </g>
        );
      })}

      {/* Hover highlight column */}
      {hoverIdx !== null && (
        <rect
          x={PL + groupW * hoverIdx}
          y={PT}
          width={groupW}
          height={cH}
          fill="#ffffff"
          opacity="0.03"
          rx="4"
        />
      )}

      {/* Bars */}
      {data.map((d, i) => {
        const cx = PL + groupW * i + groupW / 2;
        const incomeH = (d.income / maxVal) * cH;
        const expenseH = (d.expense / maxVal) * cH;
        const isHovered = i === hoverIdx;
        const isDimmed = hoverIdx !== null && !isHovered;
        // Stagger: each bar group gets a slight delay
        const staggerDelay = data.length > 1 ? (i / (data.length - 1)) * 0.4 : 0;

        return (
          <g
            key={`bar-${i}`}
            style={{
              opacity: isDimmed ? 0.35 : 1,
              transition: "opacity 0.2s ease",
            }}
          >
            {/* Income bar (green) */}
            {d.income > 0 && (
              <rect
                x={cx - barW - gap / 2}
                y={baseY - incomeH}
                width={barW}
                height={incomeH}
                rx="3"
                fill="#10b981"
                opacity={isHovered ? 1 : 0.85}
                filter={isHovered ? "url(#iebGlowHover)" : "url(#iebGlow)"}
                style={{
                  transform: animated ? "scaleY(1)" : "scaleY(0)",
                  transformOrigin: `${cx - barW / 2 - gap / 2}px ${baseY}px`,
                  transition: transitioning
                    ? `transform 0.6s cubic-bezier(0.34, 1.3, 0.64, 1) ${staggerDelay}s, opacity 0.2s ease`
                    : "none",
                }}
              />
            )}
            {/* Expense bar (red) */}
            {d.expense > 0 && (
              <rect
                x={cx + gap / 2}
                y={baseY - expenseH}
                width={barW}
                height={expenseH}
                rx="3"
                fill="#ef4444"
                opacity={isHovered ? 1 : 0.85}
                filter={isHovered ? "url(#iebGlowHover)" : "url(#iebGlow)"}
                style={{
                  transform: animated ? "scaleY(1)" : "scaleY(0)",
                  transformOrigin: `${cx + gap / 2 + barW / 2}px ${baseY}px`,
                  transition: transitioning
                    ? `transform 0.6s cubic-bezier(0.34, 1.3, 0.64, 1) ${staggerDelay + 0.05}s, opacity 0.2s ease`
                    : "none",
                }}
              />
            )}

            {/* Value labels on hover */}
            {isHovered && d.income > 0 && (
              <text
                x={cx - barW / 2 - gap / 2}
                y={baseY - incomeH - 5}
                fill="#10b981"
                fontSize="10"
                fontWeight="bold"
                fontFamily="system-ui"
                textAnchor="middle"
              >
                {formatShort(d.income)}
              </text>
            )}
            {isHovered && d.expense > 0 && (
              <text
                x={cx + barW / 2 + gap / 2}
                y={baseY - expenseH - 5}
                fill="#ef4444"
                fontSize="10"
                fontWeight="bold"
                fontFamily="system-ui"
                textAnchor="middle"
              >
                {formatShort(d.expense)}
              </text>
            )}
          </g>
        );
      })}

      {/* X-axis labels */}
      {data.map((d, i) => {
        if (i % xStep !== 0 && i !== data.length - 1) return null;
        const cx = PL + groupW * i + groupW / 2;
        const isHovered = i === hoverIdx;
        return (
          <text
            key={`xl-${i}`}
            x={cx}
            y={H - 5}
            fill={isHovered ? "#EDEDED" : "#3A3D45"}
            fontSize="10"
            fontWeight={isHovered ? "bold" : "normal"}
            fontFamily="system-ui"
            textAnchor="middle"
            style={{ transition: "fill 0.2s ease" }}
          >
            {formatDate(d.date)}
          </text>
        );
      })}

      {/* Legend */}
      <circle cx={PL + 5} cy={PT - 3} r="4" fill="#10b981" />
      <text x={PL + 14} y={PT + 1} fill="#6B7280" fontSize="10" fontFamily="system-ui">{t("charts.in")}</text>
      <circle cx={PL + 60} cy={PT - 3} r="4" fill="#ef4444" />
      <text x={PL + 69} y={PT + 1} fill="#6B7280" fontSize="10" fontFamily="system-ui">{t("charts.out")}</text>

      {/* Tooltip */}
      {hoverData && (
        <g>
          <rect
            x={tooltipX}
            y={tooltipY}
            width={tooltipW}
            height={tooltipH}
            rx="8"
            fill="#18191E"
            stroke="#2A2B32"
            strokeWidth="1"
            opacity="0.95"
          />
          {/* Date */}
          <text x={tooltipX + 12} y={tooltipY + 16} fill="#8A8F98" fontSize="10" fontFamily="system-ui">
            {formatDateFull(hoverData.date)}
          </text>
          {/* Income */}
          <circle cx={tooltipX + 16} cy={tooltipY + 31} r="3.5" fill="#10b981" />
          <text x={tooltipX + 24} y={tooltipY + 35} fill="#10b981" fontSize="12" fontWeight="bold" fontFamily="system-ui">
            {formatCurrency(hoverData.income)}
          </text>
          {/* Expense */}
          <circle cx={tooltipX + 16} cy={tooltipY + 48} r="3.5" fill="#ef4444" />
          <text x={tooltipX + 24} y={tooltipY + 52} fill="#ef4444" fontSize="12" fontWeight="bold" fontFamily="system-ui">
            {formatCurrency(hoverData.expense)}
          </text>
          {/* Net */}
          {(() => {
            const net = hoverData.income - hoverData.expense;
            const netColor = net >= 0 ? "#34d399" : "#f59e0b";
            return (
              <text x={tooltipX + 12} y={tooltipY + 70} fill={netColor} fontSize="10" fontFamily="system-ui">
                {net >= 0
                  ? t("charts.earnedMoreShort", { amount: formatCurrency(net) })
                  : t("charts.spentMoreShort", { amount: formatCurrency(Math.abs(net)) })}
              </text>
            );
          })()}
        </g>
      )}
    </svg>
  );
}
