import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { formatShortDate, inr, inrCompact } from "@/lib/format";
import type { ForecastResult } from "@/lib/twin/risk";

/** Baseline projected cash curve against the safe-cash threshold. */
export function ForecastChart({
  forecast,
  currency = "INR",
}: {
  forecast: ForecastResult;
  currency?: string;
}) {
  const data = forecast.series.map((p) => ({
    date: p.date,
    balance: p.balance,
    threshold: p.threshold,
  }));

  return (
    <div className="h-[280px] w-full sm:h-[340px]">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="cash-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--color-primary)" stopOpacity={0.28} />
              <stop offset="100%" stopColor="var(--color-primary)" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="var(--color-border)" strokeDasharray="3 3" vertical={false} />
          <XAxis
            dataKey="date"
            tickFormatter={formatShortDate}
            minTickGap={36}
            tickLine={false}
            axisLine={false}
            tick={{ fontSize: 11, fill: "var(--color-muted-foreground)" }}
          />
          <YAxis
            tickFormatter={(v: number) => inrCompact(v)}
            width={62}
            tickLine={false}
            axisLine={false}
            tick={{ fontSize: 11, fill: "var(--color-muted-foreground)" }}
          />
          <Tooltip
            contentStyle={{
              background: "var(--color-popover)",
              border: "1px solid var(--color-border)",
              borderRadius: 12,
              fontSize: 12,
              color: "var(--color-popover-foreground)",
            }}
            labelFormatter={(l: string) => formatShortDate(l)}
            formatter={(value: number, name: string) => [
              inr(value, currency),
              name === "balance" ? "Projected cash" : "Safe-cash threshold",
            ]}
          />
          <ReferenceLine
            y={forecast.threshold.value}
            stroke="var(--color-warning)"
            strokeDasharray="6 4"
            strokeWidth={1.5}
          />
          <Area
            type="monotone"
            dataKey="balance"
            stroke="var(--color-primary)"
            strokeWidth={2}
            fill="url(#cash-fill)"
            isAnimationActive={false}
            connectNulls
          />
          {forecast.gapDate && forecast.gapBalance !== null ? (
            <ReferenceDot
              x={forecast.gapDate}
              y={forecast.gapBalance}
              r={5}
              fill="var(--color-destructive)"
              stroke="var(--color-background)"
              strokeWidth={2}
            />
          ) : null}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
