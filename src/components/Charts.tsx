import React, { useState } from 'react';

export interface ChartPoint {
  label: string;
  value: number;
}

export function AreaTrendChart({
  data,
  unit = '',
  height = 200,
}: {
  data: ChartPoint[];
  unit?: string;
  height?: number;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const safeData = data.length > 0 ? data : [{ label: '-', value: 0 }];
  const maxVal = Math.max(10, ...safeData.map((d) => d.value));
  const width = 560;
  const padX = 28;
  const padY = 22;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;

  const coords = safeData.map((d, idx) => {
    const x =
      safeData.length === 1
        ? padX + innerW / 2
        : padX + (idx / (safeData.length - 1)) * innerW;
    const y = padY + innerH - (d.value / maxVal) * innerH;
    return { x, y, ...d };
  });

  const linePath = coords
    .map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(' ');
  const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(padY + innerH).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padY + innerH).toFixed(1)} Z`;

  return (
    <div className="w-full relative">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto overflow-visible select-none"
        role="img"
      >
        <defs>
          <linearGradient id="edunovaAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--edunova-accent)" stopOpacity="0.32" />
            <stop offset="100%" stopColor="var(--edunova-accent)" stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {[0.25, 0.5, 0.75, 1].map((frac) => {
          const gy = padY + innerH * (1 - frac);
          return (
            <line
              key={frac}
              x1={padX}
              y1={gy}
              x2={width - padX}
              y2={gy}
              stroke="currentColor"
              strokeOpacity="0.08"
              strokeDasharray="4 4"
            />
          );
        })}

        <path d={areaPath} fill="url(#edunovaAreaGrad)" />
        <path
          d={linePath}
          fill="none"
          stroke="var(--edunova-accent)"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {coords.map((c, idx) => (
          <g
            key={`${c.label}-${idx}`}
            onMouseEnter={() => setHoverIdx(idx)}
            onMouseLeave={() => setHoverIdx(null)}
            className="cursor-pointer"
          >
            <circle
              cx={c.x}
              cy={c.y}
              r={hoverIdx === idx ? 6 : 3.5}
              fill="var(--edunova-accent)"
              stroke="#ffffff"
              strokeWidth="2"
            />
            <text
              x={c.x}
              y={height - 4}
              textAnchor="middle"
              className="fill-slate-500 dark:fill-slate-400 text-[10px]"
            >
              {c.label}
            </text>
          </g>
        ))}
      </svg>

      {hoverIdx !== null && coords[hoverIdx] && (
        <div className="mt-1 text-xs font-mono-tabular text-slate-600 dark:text-slate-300 flex items-center justify-end gap-2">
          <span>{coords[hoverIdx].label}</span>
          <span>·</span>
          <span className="font-semibold">
            {coords[hoverIdx].value.toLocaleString()} {unit}
          </span>
        </div>
      )}
    </div>
  );
}

export function BarMetricChart({
  data,
  unit = '',
}: {
  data: ChartPoint[];
  unit?: string;
}) {
  const safeData = data.length > 0 ? data : [{ label: '-', value: 0 }];
  const maxVal = Math.max(1, ...safeData.map((d) => d.value));

  return (
    <div className="space-y-2.5">
      {safeData.map((item, i) => {
        const pct = Math.max(4, Math.round((item.value / maxVal) * 100));
        return (
          <div key={`${item.label}-${i}`} className="space-y-1">
            <div className="flex items-center justify-between text-xs gap-3">
              <span className="text-slate-700 dark:text-slate-200 truncate font-medium">
                {item.label}
              </span>
              <span className="font-mono-tabular text-slate-900 dark:text-white font-semibold whitespace-nowrap shrink-0">
                {item.value.toLocaleString()} {unit}
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{ width: `${pct}%`, backgroundColor: 'var(--edunova-accent)' }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function ProgressRing({
  percentage,
  label,
  size = 84,
}: {
  percentage: number;
  label: string;
  size?: number;
}) {
  const clamped = Math.max(0, Math.min(100, percentage));
  const stroke = 7;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div className="flex items-center gap-3">
      <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeOpacity="0.12"
            strokeWidth={stroke}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="var(--edunova-accent)"
            strokeWidth={stroke}
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            strokeLinecap="round"
          />
        </svg>
        <span className="absolute text-sm font-bold font-mono-tabular text-slate-900 dark:text-white">
          {Math.round(clamped)}%
        </span>
      </div>
      <span className="text-xs font-medium text-slate-600 dark:text-slate-300">{label}</span>
    </div>
  );
}
