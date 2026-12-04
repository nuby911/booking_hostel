import { useState } from "react";
import { formatRupiah } from "@/lib/format";

export interface RevenueChartPoint {
  month: string;
  label: string;
  revenue: number;
  bookings: number;
}

export interface RevenueChartProps {
  data: RevenueChartPoint[];
}

function formatCompactRp(value: number): string {
  if (value >= 1_000_000) {
    const m = value / 1_000_000;
    return `${Number.isInteger(m) ? m : m.toFixed(1)} jt`;
  }
  if (value >= 1_000) {
    return `${Math.round(value / 1_000)} rb`;
  }
  return String(value);
}

export function RevenueChart({ data }: RevenueChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const maxVal = Math.max(
    1,
    ...data.map((d) => d.revenue),
  );
  const niceMax = Math.ceil(maxVal / 500_000) * 500_000 || 500_000;
  const ticks = [0, 0.25, 0.5, 0.75, 1];

  const activePoint = hoveredIdx !== null ? data[hoveredIdx] : null;

  return (
    <div className="space-y-3">
      <div className="flex h-6 items-center justify-between text-xs text-[#525252] tabular-nums">
        <span>6 Bulan</span>
        {activePoint ? (
          <span className="font-semibold text-[#0A0A0A]">
            {activePoint.label}: {formatRupiah(activePoint.revenue)} (
            {activePoint.bookings})
          </span>
        ) : (
          <span>
            Maks. {formatRupiah(Math.max(0, ...data.map((d) => d.revenue)))}
          </span>
        )}
      </div>

      <div className="w-full overflow-x-auto">
        <svg
          viewBox="0 0 600 220"
          className="h-52 w-full min-w-[320px]"
          role="img"
          aria-label="Grafik pendapatan 6 bulan"
        >
          {/* Horizontal gridlines */}
          {ticks.map((t) => {
            const y = 180 - t * 150;
            const val = niceMax * t;
            return (
              <g key={t}>
                <line
                  x1="56"
                  y1={y}
                  x2="584"
                  y2={y}
                  stroke="#E5E7EB"
                  strokeWidth="1"
                />
                <text
                  x="48"
                  y={y + 4}
                  textAnchor="end"
                  fontSize="10"
                  fill="#525252"
                >
                  {formatCompactRp(val)}
                </text>
              </g>
            );
          })}

          {/* Flat solid blue bars (zero gradients) */}
          {data.map((point, idx) => {
            const slotWidth = 520 / Math.max(1, data.length);
            const barWidth = Math.min(48, slotWidth * 0.52);
            const x = 60 + idx * slotWidth + (slotWidth - barWidth) / 2;
            const barHeight =
              point.revenue > 0
                ? Math.max(4, (point.revenue / niceMax) * 150)
                : 0;
            const y = 180 - barHeight;
            const isActive = hoveredIdx === idx;

            return (
              <g
                key={point.month}
                tabIndex={0}
                className="cursor-pointer outline-none"
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                onFocus={() => setHoveredIdx(idx)}
                onBlur={() => setHoveredIdx(null)}
              >
                <rect
                  x={60 + idx * slotWidth}
                  y={20}
                  width={slotWidth}
                  height={165}
                  fill="transparent"
                />
                {barHeight > 0 ? (
                  <rect
                    x={x}
                    y={y}
                    width={barWidth}
                    height={barHeight}
                    rx="4"
                    ry="4"
                    fill={isActive ? "#1D4ED8" : "#2563EB"}
                    style={{ transition: "fill 120ms ease" }}
                  />
                ) : (
                  <rect
                    x={x}
                    y={178}
                    width={barWidth}
                    height={2}
                    fill="#E5E7EB"
                  />
                )}
                <text
                  x={x + barWidth / 2}
                  y="200"
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight={isActive ? "600" : "400"}
                  fill={isActive ? "#0A0A0A" : "#525252"}
                >
                  {point.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
