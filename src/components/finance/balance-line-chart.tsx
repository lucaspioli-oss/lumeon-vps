"use client";

import { useState, useRef, useCallback, useEffect } from "react";
import { useTranslations } from "next-intl";

interface BalanceLineChartProps {
  data: { date: string; balance: number }[];
  valuesHidden?: boolean;
}

export function BalanceLineChart({ data, valuesHidden }: BalanceLineChartProps) {
  const t = useTranslations("finance");
  const svgRef = useRef<SVGSVGElement>(null);
  const lineRef = useRef<SVGPathElement>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [pathLength, setPathLength] = useState(0);
  const [animated, setAnimated] = useState(false);
  const [transitioning, setTransitioning] = useState(false);

  useEffect(() => {
    if (data.length === 1) {
      // Single data point: no line to animate, just show the dot
      setPathLength(0);
      setTransitioning(false);
      setAnimated(true);
      return;
    }
    if (lineRef.current && data.length > 1) {
      const len = lineRef.current.getTotalLength();
      setPathLength(len);
      // Phase 1: snap to hidden (no transition)
      setTransitioning(false);
      setAnimated(false);
      // Phase 2: after paint, enable transition and animate in
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          setTransitioning(true);
          setAnimated(true);
        });
      });
    }
  }, [data]);

  const handleMouseMove = useCallback(
    (e: React.MouseEvent<SVGSVGElement>) => {
      const svg = svgRef.current;
      if (!svg || data.length < 2) return;
      const W = 800, PL = 70, PR = 20;
      const cW = W - PL - PR;
      const rect = svg.getBoundingClientRect();
      const mouseX = ((e.clientX - rect.left) / rect.width) * W;
      let closest = 0;
      let closestDist = Infinity;
      for (let i = 0; i < data.length; i++) {
        const px = PL + (i / Math.max(data.length - 1, 1)) * cW;
        const dist = Math.abs(px - mouseX);
        if (dist < closestDist) {
          closestDist = dist;
          closest = i;
        }
      }
      setHoverIdx(closest);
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

  const W = 800, H = 200, PL = 70, PR = 20, PT = 20, PB = 30;
  const cW = W - PL - PR;
  const cH = H - PT - PB;

  const values = data.map((d) => d.balance);
  const minVal = Math.min(...values, 0);
  const rangeMax = Math.max(...values, 0);
  const range = rangeMax - minVal || 1;

  const toX = (i: number) => PL + (i / Math.max(data.length - 1, 1)) * cW;
  const toY = (v: number) => PT + cH - ((v - minVal) / range) * cH;

  const pts = data.map((d, i) => ({ x: toX(i), y: toY(d.balance) }));
  const linePath = pts.map((p, i) => (i === 0 ? `M ${p.x} ${p.y}` : `L ${p.x} ${p.y}`)).join(" ");
  const areaPath = `${linePath} L ${pts[pts.length - 1].x} ${toY(Math.min(0, minVal))} L ${pts[0].x} ${toY(Math.min(0, minVal))} Z`;

  const lastBalance = values[values.length - 1];
  // Softer orange instead of alert-red for negative values
  const lineColor = lastBalance >= 0 ? "#10b981" : "#f59e0b";

  // Y-axis ticks
  const yTickCount = 4;
  const yTicks: number[] = [];
  for (let i = 0; i <= yTickCount; i++) {
    yTicks.push(minVal + (range / yTickCount) * i);
  }

  // X-axis: show ~6 labels max
  const xStep = Math.max(1, Math.ceil(data.length / 6));
  const xLabelIndices = data.map((_, i) => i).filter((i) => i % xStep === 0 || i === data.length - 1);

  const formatShort = (v: number) => {
    if (valuesHidden) return "•••";
    const abs = Math.abs(v);
    if (abs >= 1000) return `${(v / 1000).toFixed(1)}k`;
    return v.toFixed(0);
  };

  const formatCurrency = (v: number) =>
    valuesHidden ? "R$ ••••" : new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

  const formatDate = (d: string) => {
    const parts = d.split("-");
    if (parts.length === 3) return `${parts[2]}/${parts[1]}`;
    if (parts.length === 2) return `${parts[1]}/${parts[0]}`;
    return d;
  };

  const monthNames = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

  const formatDateFull = (d: string) => {
    const parts = d.split("-");
    if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
    if (parts.length === 2) {
      const mi = parseInt(parts[1]) - 1;
      return `${monthNames[mi]}/${parts[0]}`;
    }
    return d;
  };

  // Zero line
  const hasNegative = minVal < 0;
  const zeroY = toY(0);

  // Tooltip info
  const hoverData = hoverIdx !== null ? data[hoverIdx] : null;
  const hoverPt = hoverIdx !== null ? pts[hoverIdx] : null;
  const hoverChange = hoverIdx !== null && hoverIdx > 0
    ? data[hoverIdx].balance - data[hoverIdx - 1].balance
    : null;

  // Tooltip human text
  const hoverBalanceText = hoverData
    ? hoverData.balance >= 0
      ? t("charts.earnedThanSpent", { amount: formatCurrency(hoverData.balance) })
      : t("charts.spentThanEarned", { amount: formatCurrency(Math.abs(hoverData.balance)) })
    : "";
  const hoverAccumText = hoverData
    ? t("charts.accumulatedPattern", { amount: formatCurrency(hoverData.balance) })
    : "";

  // Tooltip position (keep within bounds)
  const tooltipW = 220;
  const tooltipH = 62;
  let tooltipX = hoverPt ? hoverPt.x - tooltipW / 2 : 0;
  if (tooltipX < PL) tooltipX = PL;
  if (tooltipX + tooltipW > W - PR) tooltipX = W - PR - tooltipW;
  const tooltipY = hoverPt
    ? hoverPt.y - tooltipH - 14 < PT
      ? hoverPt.y + 14
      : hoverPt.y - tooltipH - 14
    : 0;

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
        <linearGradient id="blcGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={lineColor} stopOpacity="0.25" />
          <stop offset="80%" stopColor={lineColor} stopOpacity="0.03" />
          <stop offset="100%" stopColor={lineColor} stopOpacity="0" />
        </linearGradient>
        <filter id="blcGlow" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="3" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <filter id="blcDotGlow" x="-100%" y="-100%" width="300%" height="300%">
          <feGaussianBlur stdDeviation="2" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        {/* Clip that reveals area from left to right */}
        <clipPath id="blcReveal">
          <rect
            x={PL}
            y={0}
            width={cW + PR}
            height={H}
            style={{
              transform: animated ? "scaleX(1)" : "scaleX(0)",
              transformOrigin: `${PL}px 0`,
              transition: transitioning ? "transform 1.6s cubic-bezier(0.22, 0.61, 0.36, 1)" : "none",
            }}
          />
        </clipPath>
      </defs>

      {/* Horizontal grid lines */}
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

      {/* Zero line with label */}
      {hasNegative && zeroY >= PT && zeroY <= PT + cH && (
        <>
          <line x1={PL} y1={zeroY} x2={W - PR} y2={zeroY} stroke="#4A4D55" strokeWidth="1" strokeDasharray="4 4" />
          <text
            x={W - PR}
            y={zeroY - 5}
            fill="#5A5D65"
            fontSize="8"
            fontFamily="system-ui"
            textAnchor="end"
          >
            {t("charts.balanced")}
          </text>
        </>
      )}

      {/* X-axis labels */}
      {xLabelIndices.map((idx) => (
        <text
          key={`xl-${idx}`}
          x={toX(idx)}
          y={H - 5}
          fill="#3A3D45"
          fontSize="10"
          fontFamily="system-ui"
          textAnchor="middle"
        >
          {formatDate(data[idx].date)}
        </text>
      ))}

      {/* Area fill (revealed by clip) */}
      <path d={areaPath} fill="url(#blcGrad)" clipPath="url(#blcReveal)" />

      {/* Line (draw animation) */}
      <path
        ref={lineRef}
        d={linePath}
        fill="none"
        stroke={lineColor}
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        filter="url(#blcGlow)"
        style={pathLength > 0 ? {
          strokeDasharray: pathLength,
          strokeDashoffset: animated ? 0 : pathLength,
          transition: transitioning ? "stroke-dashoffset 1.6s cubic-bezier(0.22, 0.61, 0.36, 1)" : "none",
        } : { opacity: 0 }}
      />

      {/* Dots (non-hovered) — appear sequentially with line draw */}
      {pts.map((p, i) => {
        const isLast = i === pts.length - 1;
        const isHovered = i === hoverIdx;
        if (isHovered) return null;
        // Each dot appears proportionally along the 1.6s animation
        const dotDelay = data.length > 1 ? (i / (data.length - 1)) * 1.4 : 0;
        return (
          <g
            key={`dot-${i}`}
            style={{
              opacity: animated ? 1 : 0,
              transform: animated ? "scale(1)" : "scale(0)",
              transformOrigin: `${p.x}px ${p.y}px`,
              transition: transitioning
                ? `opacity 0.3s ease ${dotDelay}s, transform 0.3s cubic-bezier(0.34, 1.56, 0.64, 1) ${dotDelay}s`
                : "none",
            }}
          >
            <circle cx={p.x} cy={p.y} r={isLast ? 4.5 : 2.5} fill={lineColor} filter="url(#blcDotGlow)" />
            {isLast && hoverIdx === null && (
              <circle cx={p.x} cy={p.y} r="7" fill="none" stroke={lineColor} strokeWidth="1" opacity="0.4" />
            )}
          </g>
        );
      })}

      {/* Last value label (hidden when hovering, fades in after draw) */}
      {hoverIdx === null && pts.length > 0 && (
        <text
          x={Math.min(pts[pts.length - 1].x, W - PR - 30)}
          y={Math.max(pts[pts.length - 1].y - 12, PT + 5)}
          fill={lineColor}
          fontSize="12"
          fontWeight="bold"
          textAnchor="middle"
          fontFamily="system-ui"
          style={{
            opacity: animated ? 1 : 0,
            transition: transitioning ? "opacity 0.4s ease 1.5s" : "none",
          }}
        >
          {formatShort(lastBalance)}
        </text>
      )}

      {/* === Hover elements === */}
      {hoverPt && hoverData && (
        <>
          {/* Vertical crosshair line */}
          <line
            x1={hoverPt.x}
            y1={PT}
            x2={hoverPt.x}
            y2={PT + cH}
            stroke="#555"
            strokeWidth="1"
            strokeDasharray="3 3"
            opacity="0.6"
          />

          {/* Hover dot (bigger + ring) */}
          <circle cx={hoverPt.x} cy={hoverPt.y} r="5" fill={lineColor} filter="url(#blcDotGlow)" />
          <circle cx={hoverPt.x} cy={hoverPt.y} r="9" fill="none" stroke={lineColor} strokeWidth="1.5" opacity="0.5" />

          {/* Tooltip box */}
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
            <text
              x={tooltipX + 12}
              y={tooltipY + 18}
              fill="#8A8F98"
              fontSize="10"
              fontFamily="system-ui"
            >
              {formatDateFull(hoverData.date)}
            </text>
            {/* Human-readable balance text */}
            <text
              x={tooltipX + 12}
              y={tooltipY + 36}
              fill={hoverData.balance >= 0 ? "#10b981" : "#f59e0b"}
              fontSize="11"
              fontWeight="bold"
              fontFamily="system-ui"
            >
              {valuesHidden ? "R$ ••••" : hoverBalanceText}
            </text>
            {/* Accumulated pattern */}
            <text
              x={tooltipX + 12}
              y={tooltipY + 52}
              fill="#5A5D65"
              fontSize="9"
              fontFamily="system-ui"
            >
              {valuesHidden ? "•••" : hoverAccumText}
            </text>
          </g>
        </>
      )}
    </svg>
  );
}
