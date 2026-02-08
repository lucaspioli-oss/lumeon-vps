"use client";

interface IncomeExpenseBarChartProps {
  data: { date: string; income: number; expense: number }[];
  valuesHidden?: boolean;
}

export function IncomeExpenseBarChart({ data, valuesHidden }: IncomeExpenseBarChartProps) {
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

  const formatDate = (d: string) => {
    const parts = d.split("-");
    return `${parts[2]}/${parts[1]}`;
  };

  // X labels: show ~8 max
  const xStep = Math.max(1, Math.ceil(data.length / 8));

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="w-full h-auto"
      preserveAspectRatio="xMidYMid meet"
    >
      <defs>
        <filter id="iebGlow" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="2" result="b" />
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

      {/* Bars */}
      {data.map((d, i) => {
        const cx = PL + groupW * i + groupW / 2;
        const incomeH = (d.income / maxVal) * cH;
        const expenseH = (d.expense / maxVal) * cH;

        return (
          <g key={`bar-${i}`}>
            {/* Income bar (green) */}
            {d.income > 0 && (
              <rect
                x={cx - barW - gap / 2}
                y={baseY - incomeH}
                width={barW}
                height={incomeH}
                rx="3"
                fill="#10b981"
                opacity="0.85"
                filter="url(#iebGlow)"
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
                opacity="0.85"
                filter="url(#iebGlow)"
              />
            )}
          </g>
        );
      })}

      {/* X-axis labels */}
      {data.map((d, i) => {
        if (i % xStep !== 0 && i !== data.length - 1) return null;
        const cx = PL + groupW * i + groupW / 2;
        return (
          <text
            key={`xl-${i}`}
            x={cx}
            y={H - 5}
            fill="#3A3D45"
            fontSize="10"
            fontFamily="system-ui"
            textAnchor="middle"
          >
            {formatDate(d.date)}
          </text>
        );
      })}

      {/* Legend */}
      <circle cx={PL + 5} cy={PT - 3} r="4" fill="#10b981" />
      <text x={PL + 14} y={PT + 1} fill="#6B7280" fontSize="10" fontFamily="system-ui">Receitas</text>
      <circle cx={PL + 75} cy={PT - 3} r="4" fill="#ef4444" />
      <text x={PL + 84} y={PT + 1} fill="#6B7280" fontSize="10" fontFamily="system-ui">Despesas</text>
    </svg>
  );
}
