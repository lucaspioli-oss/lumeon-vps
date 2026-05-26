"use client";

import { useState, useCallback, useMemo, useEffect } from "react";
import { useTranslations } from "next-intl";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

interface CategoryData {
  name: string;
  emoji: string;
  amount: number;
  color: string;
  percentage: number;
}

interface GroupData {
  id: string;
  name: string;
  emoji: string;
  color: string;
  amount: number;
  percentage: number;
  subcategories: CategoryData[];
}

interface CategoryDonutChartProps {
  data: CategoryData[];
  groups?: GroupData[];
  total: number;
  onCategoryClick?: (name: string, emoji: string, color: string, groupId?: string) => void;
  valuesHidden?: boolean;
  emptyLabel?: string;
}

const COLOR_MAP: Record<string, string> = {
  red: "#ef4444",
  orange: "#f97316",
  yellow: "#eab308",
  green: "#22c55e",
  blue: "#3b82f6",
  purple: "#a855f7",
  pink: "#ec4899",
};

function resolveColor(color: string): string {
  if (color.startsWith("#")) return color;
  return COLOR_MAP[color] || "#8B5CF6";
}

const formatCurrencyRaw = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

const formatShortRaw = (v: number) => {
  if (v >= 1000) return `R$${(v / 1000).toFixed(1)}k`;
  return `R$${v.toFixed(0)}`;
};

// ─── Donut SVG ───

interface DonutSegment {
  hex: string;
  percentage: number;
  name: string;
  emoji: string;
  amount: number;
  groupId?: string;
}

function DonutSvg({
  segments,
  total,
  valuesHidden,
  onSegmentClick,
}: {
  segments: DonutSegment[];
  total: number;
  valuesHidden?: boolean;
  onSegmentClick?: (name: string, emoji: string, color: string, groupId?: string) => void;
}) {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  // Reset hover when data changes
  useEffect(() => {
    setHoveredIndex(null);
  }, [segments]);

  const size = 180;
  const cx = size / 2;
  const cy = size / 2;
  const radius = 58;
  const strokeWidth = 20;
  const circumference = 2 * Math.PI * radius;
  const popDistance = 6;

  const arcs = useMemo(() => {
    // Filter out invalid segments (negative/zero)
    const validSegments = segments.filter((s) => s.percentage > 0 && s.amount > 0);
    if (validSegments.length === 0) return [];

    let accumulated = 0;
    return validSegments.map((seg) => {
      const pct = Math.max(0, seg.percentage / 100);
      const dashLength = pct * circumference;
      const dashGap = circumference - dashLength;
      const dashOffset = -accumulated * circumference + circumference * 0.25;

      // Midpoint angle: start from top (-π/2), sweep clockwise
      const startAngle = accumulated * 2 * Math.PI - Math.PI / 2;
      const midAngle = startAngle + (pct * Math.PI);

      accumulated += pct;

      return {
        ...seg,
        dashArray: `${dashLength} ${dashGap}`,
        dashOffset,
        midAngle,
        tx: Math.cos(midAngle) * popDistance,
        ty: Math.sin(midAngle) * popDistance,
      };
    });
  }, [segments, circumference]);

  // Tooltip position: place near the midpoint of the hovered arc, outside the ring
  const hoveredArc = hoveredIndex !== null && hoveredIndex < arcs.length ? arcs[hoveredIndex] : null;
  const tooltipRadius = radius + strokeWidth / 2 + 22;
  const tooltipRawX = hoveredArc ? cx + Math.cos(hoveredArc.midAngle) * tooltipRadius : 0;
  const tooltipRawY = hoveredArc ? cy + Math.sin(hoveredArc.midAngle) * tooltipRadius : 0;

  return (
    <div className="flex justify-center">
      <div className="relative">
        <svg viewBox={`0 0 ${size} ${size}`} className="w-36 h-36">
          <defs>
            <filter id="donutGlow" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="2" result="b" />
              <feMerge>
                <feMergeNode in="b" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            <filter id="donutShadow" x="-30%" y="-30%" width="160%" height="160%">
              <feDropShadow dx="0" dy="2" stdDeviation="3" floodColor="#000" floodOpacity="0.5" />
            </filter>
          </defs>
          <circle cx={cx} cy={cy} r={radius} fill="none" stroke="#1A1B20" strokeWidth={strokeWidth} />
          {arcs.map((arc, i) => {
            const isHovered = hoveredIndex === i;
            return (
              <circle
                key={i}
                cx={cx}
                cy={cy}
                r={radius}
                fill="none"
                stroke={arc.hex}
                strokeWidth={isHovered ? strokeWidth + 4 : strokeWidth}
                strokeDasharray={arc.dashArray}
                strokeDashoffset={arc.dashOffset}
                strokeLinecap="butt"
                filter={isHovered ? "url(#donutShadow)" : "url(#donutGlow)"}
                opacity={hoveredIndex === null || isHovered ? 0.95 : 0.5}
                style={{
                  transform: isHovered ? `translate(${arc.tx}px, ${arc.ty}px)` : "translate(0, 0)",
                  transformOrigin: `${cx}px ${cy}px`,
                  transition: "transform 0.25s cubic-bezier(0.34, 1.56, 0.64, 1), opacity 0.2s ease, stroke-width 0.2s ease",
                  cursor: "pointer",
                }}
                onMouseEnter={() => setHoveredIndex(i)}
                onMouseLeave={() => setHoveredIndex(null)}
                onClick={() => onSegmentClick?.(arc.name, arc.emoji, arc.hex, arc.groupId)}
              />
            );
          })}
          {/* Center text: show hovered category or total */}
          {hoveredArc ? (
            <>
              <text x={cx} y={cy - 8} fill="#EDEDED" fontSize="14" textAnchor="middle" fontFamily="system-ui">
                {hoveredArc.emoji}
              </text>
              <text x={cx} y={cy + 6} fill="#EDEDED" fontSize="9" fontWeight="bold" textAnchor="middle" fontFamily="system-ui">
                {valuesHidden ? "••••" : formatShortRaw(hoveredArc.amount)}
              </text>
              <text x={cx} y={cy + 17} fill={hoveredArc.hex} fontSize="8" fontWeight="bold" textAnchor="middle" fontFamily="system-ui">
                {hoveredArc.percentage.toFixed(1)}%
              </text>
            </>
          ) : (
            <>
              <text x={cx} y={cy - 3} fill="#EDEDED" fontSize="13" fontWeight="bold" textAnchor="middle" fontFamily="system-ui">
                {valuesHidden ? "••••" : formatShortRaw(total)}
              </text>
              <text x={cx} y={cy + 11} fill="#6B7280" fontSize="8" textAnchor="middle" fontFamily="system-ui">
                total
              </text>
            </>
          )}
        </svg>

        {/* Floating tooltip near the hovered slice */}
        {hoveredArc && (
          <div
            className="absolute pointer-events-none z-10"
            style={{
              left: `${(tooltipRawX / size) * 100}%`,
              top: `${(tooltipRawY / size) * 100}%`,
              transform: "translate(-50%, -50%)",
            }}
          >
            <div className="bg-[#18191E] border border-zinc-700/60 rounded-lg px-3 py-2 shadow-xl whitespace-nowrap">
              <div className="flex items-center gap-1.5 mb-0.5">
                <div className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: hoveredArc.hex }} />
                <span className="text-[11px] font-medium text-zinc-700 dark:text-zinc-200">{hoveredArc.name}</span>
              </div>
              <div className="text-xs font-bold text-zinc-800 dark:text-zinc-100">
                {valuesHidden ? "R$ ••••" : formatCurrencyRaw(hoveredArc.amount)}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Category Card (flat item) ───

function CategoryCard({ emoji, name, amount, color, percentage, onClick, valuesHidden }: {
  emoji: string;
  name: string;
  amount: number;
  color: string;
  percentage: number;
  onClick?: () => void;
  valuesHidden?: boolean;
}) {
  const hex = resolveColor(color);
  return (
    <button
      onClick={onClick}
      className={cn(
        "w-full text-left p-2.5 rounded-xl bg-zinc-800/40 transition-colors",
        onClick && "hover:bg-zinc-800/70 cursor-pointer active:scale-[0.98]",
        !onClick && "cursor-default"
      )}
    >
      <div className="flex items-center gap-2.5 mb-1.5">
        <span className="text-lg shrink-0">{emoji}</span>
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-zinc-700 dark:text-zinc-200 truncate">{name}</span>
            <span className="text-sm font-semibold text-zinc-800 dark:text-zinc-100 shrink-0 ml-2">
              {valuesHidden ? "R$ ••••" : formatCurrencyRaw(amount)}
            </span>
          </div>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <div className="flex-1 h-1.5 bg-zinc-200 dark:bg-zinc-700/50 rounded-full overflow-hidden">
          <div
            className="h-full rounded-full transition-all duration-500"
            style={{ width: `${Math.min(100, percentage)}%`, backgroundColor: hex }}
          />
        </div>
        <span className="text-[10px] font-medium text-zinc-500 shrink-0 w-8 text-right">
          {percentage.toFixed(0)}%
        </span>
      </div>
    </button>
  );
}

// ─── Expandable Group Card ───

function GroupCard({ group, displayName, expanded, onToggle, onSubcategoryClick, valuesHidden }: {
  group: GroupData;
  displayName: string;
  expanded: boolean;
  onToggle: () => void;
  onSubcategoryClick?: (name: string, emoji: string, color: string) => void;
  valuesHidden?: boolean;
}) {
  const hex = resolveColor(group.color);
  const hasSubs = group.subcategories.length > 1;

  const handleHeaderClick = () => {
    if (hasSubs) {
      onToggle();
    } else if (group.subcategories.length === 1 && onSubcategoryClick) {
      // Single subcategory: go directly to drill-down
      const sub = group.subcategories[0];
      onSubcategoryClick(sub.name, sub.emoji, sub.color);
    }
  };

  return (
    <div className="rounded-xl bg-zinc-800/40 overflow-hidden transition-colors">
      {/* Group header */}
      <button
        onClick={handleHeaderClick}
        className={cn(
          "w-full p-2.5 text-left transition-colors",
          (hasSubs || onSubcategoryClick) && "hover:bg-zinc-800/70 cursor-pointer active:scale-[0.98]",
          !hasSubs && !onSubcategoryClick && "cursor-default",
        )}
      >
        <div className="flex items-center gap-2.5 mb-1.5">
          <span className="text-lg shrink-0">{group.emoji}</span>
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-sm font-medium text-zinc-700 dark:text-zinc-200 truncate">{displayName}</span>
                {hasSubs && (
                  <ChevronDown className={cn(
                    "w-3.5 h-3.5 text-zinc-500 transition-transform shrink-0",
                    expanded && "rotate-180"
                  )} />
                )}
              </div>
              <span className="text-sm font-semibold text-zinc-800 dark:text-zinc-100 shrink-0 ml-2">
                {valuesHidden ? "R$ ••••" : formatCurrencyRaw(group.amount)}
              </span>
            </div>
            {/* Subtitle: show subcategory names for context */}
            {hasSubs && !expanded && (
              <p className="text-[10px] text-zinc-500 truncate mt-0.5">
                {group.subcategories.map((s) => s.name).join(", ")}
              </p>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex-1 h-1.5 bg-zinc-200 dark:bg-zinc-700/50 rounded-full overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{ width: `${Math.min(100, group.percentage)}%`, backgroundColor: hex }}
            />
          </div>
          <span className="text-[10px] font-medium text-zinc-500 shrink-0 w-8 text-right">
            {group.percentage.toFixed(0)}%
          </span>
        </div>
      </button>

      {/* Subcategories (expanded) */}
      {expanded && hasSubs && (
        <div className="border-t border-zinc-700/40 px-2.5 pb-2 pt-1.5 space-y-0.5">
          {group.subcategories.map((sub) => {
            const subHex = resolveColor(sub.color);
            return (
              <button
                key={sub.name}
                onClick={() => onSubcategoryClick?.(sub.name, sub.emoji, sub.color)}
                className={cn(
                  "w-full flex items-center gap-2 py-1.5 pl-2 pr-1 rounded-md transition-colors text-left",
                  onSubcategoryClick && "hover:bg-zinc-700/40 cursor-pointer active:scale-[0.98]"
                )}
              >
                <span className="text-sm shrink-0">{sub.emoji}</span>
                <span className="text-xs text-zinc-400 truncate flex-1">{sub.name}</span>
                <span className="text-xs font-medium text-zinc-600 dark:text-zinc-300 shrink-0">
                  {valuesHidden ? "R$ ••••" : formatCurrencyRaw(sub.amount)}
                </span>
                <div className="w-12 h-1 bg-zinc-200 dark:bg-zinc-700/50 rounded-full overflow-hidden shrink-0">
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${Math.min(100, sub.percentage)}%`, backgroundColor: subHex }}
                  />
                </div>
                <span className="text-[9px] text-zinc-500 shrink-0 w-6 text-right">
                  {sub.percentage.toFixed(0)}%
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ─── Main Component ───

export function CategoryDonutChart({ data, groups, total, onCategoryClick, valuesHidden, emptyLabel }: CategoryDonutChartProps) {
  const t = useTranslations("finance");
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set());

  // Reset expanded groups when data changes
  useEffect(() => {
    setExpandedGroups(new Set());
  }, [data, groups]);

  const toggleGroup = useCallback((id: string) => {
    setExpandedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  if (data.length === 0) {
    return (
      <div className="py-8 text-center text-zinc-500 text-sm">
        {emptyLabel ?? t("charts.noExpenseRegistered")}
      </div>
    );
  }

  const hasGroups = groups && groups.length > 0;

  // Resolve a macro group label to the active locale, keyed by the stable
  // group id (e.g. "alimentacao"). Falls back to the PT data label.
  const groupLabel = useCallback(
    (groupId: string, fallback: string) =>
      t.has(`categories.groups.${groupId}`) ? t(`categories.groups.${groupId}`) : fallback,
    [t],
  );

  // Build donut segments — always use macro groups when available
  const donutSegments: DonutSegment[] = hasGroups
    ? groups!.map((g) => ({ hex: resolveColor(g.color), percentage: g.percentage, name: groupLabel(g.id, g.name), emoji: g.emoji, amount: g.amount, groupId: g.id }))
    : data.map((c) => ({ hex: resolveColor(c.color), percentage: c.percentage, name: c.name, emoji: c.emoji, amount: c.amount }));

  return (
    <div className="space-y-4">
      {/* Donut */}
      <DonutSvg segments={donutSegments} total={total} valuesHidden={valuesHidden} onSegmentClick={onCategoryClick} />

      {/* List */}
      <div className="space-y-2">
        {hasGroups
          ? groups!.map((g) => (
              <GroupCard
                key={g.id}
                group={g}
                displayName={groupLabel(g.id, g.name)}
                expanded={expandedGroups.has(g.id)}
                onToggle={() => toggleGroup(g.id)}
                onSubcategoryClick={onCategoryClick}
                valuesHidden={valuesHidden}
              />
            ))
          : data.map((cat, i) => (
              <CategoryCard
                key={i}
                emoji={cat.emoji}
                name={cat.name}
                amount={cat.amount}
                color={cat.color}
                percentage={cat.percentage}
                onClick={onCategoryClick ? () => onCategoryClick(cat.name, cat.emoji, cat.color) : undefined}
                valuesHidden={valuesHidden}
              />
            ))
        }
      </div>
    </div>
  );
}
