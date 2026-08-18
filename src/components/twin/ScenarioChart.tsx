import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { formatShortDate, inr, inrCompact } from "@/lib/format";
import type { ForecastResult } from "@/lib/twin/risk";

/** Baseline vs stressed projected cash, plotted against the safe-cash threshold. */
export function ScenarioChart({
  baseline,
  stressed,
  currency = "INR",
}: {
  baseline: ForecastResult;
  stressed: ForecastResult;
  currency?: string;
}) {
  const stressedByDate = new Map(stressed.series.map((p) => [p.date, p.balance]));
  const data = baseline.series.map((p) => ({
    date: p.date,
    baseline: p.balance,
    stressed: stressedByDate.get(p.date) ?? null,
  }));

  return (
    <div className="h-[280px] w-full sm:h-[340px]">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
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
              name === "baseline" ? "Baseline cash" : "Stressed cash",
            ]}
          />
          <ReferenceLine
            y={stressed.threshold.value}
            stroke="var(--color-warning)"
            strokeDasharray="6 4"
            strokeWidth={1.5}
          />
          <Line
            type="monotone"
            dataKey="baseline"
            stroke="var(--color-muted-foreground)"
            strokeWidth={2}
            strokeDasharray="5 4"
            dot={false}
            isAnimationActive={false}
            connectNulls
          />
          <Line
            type="monotone"
            dataKey="stressed"
            stroke="var(--color-primary)"
            strokeWidth={2.25}
            dot={false}
            isAnimationActive={false}
            connectNulls
          />
          {stressed.gapDate && stressed.gapBalance !== null ? (
            <ReferenceDot
              x={stressed.gapDate}
              y={stressed.gapBalance}
              r={5}
              fill="var(--color-destructive)"
              stroke="var(--color-background)"
              strokeWidth={2}
            />
          ) : null}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
