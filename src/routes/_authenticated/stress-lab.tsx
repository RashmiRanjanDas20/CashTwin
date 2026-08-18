import { useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";

import { PageHeader } from "@/components/layout/PageHeader";
import { EmptyState } from "@/components/common/EmptyState";
import { ScenarioChart } from "@/components/twin/ScenarioChart";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Slider } from "@/components/ui/slider";
import { supabase } from "@/integrations/supabase/client";
import { useActiveTwin } from "@/hooks/useActiveTwin";
import { formatDate, inr } from "@/lib/format";
import { getTwinInput } from "@/lib/twin.functions";
import type { TwinScenario } from "@/lib/twin/engine";
import { RESILIENCE_DISCLAIMER, type Level } from "@/lib/twin/risk";
import { buildScenarioComparison } from "@/lib/twin/scenario";
import { readStressScenario, saveStressScenario } from "@/lib/twin/stress-store";

export const Route = createFileRoute("/_authenticated/stress-lab")({
  head: () => ({
    meta: [
      { title: "Stress Lab — CashTwin" },
      {
        name: "description",
        content:
          "Simulate customer payment delays, revenue shocks and expense shocks, and watch your cash-flow digital twin react.",
      },
      { property: "og:title", content: "Stress Lab — CashTwin" },
      {
        property: "og:description",
        content: "Interactive what-if simulation for MSME working capital and liquidity.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: StressLab,
});

const BASELINE: TwinScenario = {
  paymentDelayDays: 0,
  revenueShockPercent: 0,
  expenseShockPercent: 0,
};

const levelTone: Record<Level, string> = {
  low: "text-success",
  medium: "text-warning",
  high: "text-destructive",
  unknown: "text-muted-foreground",
};

function ComparisonRow({
  label,
  baseline,
  stressed,
  changed,
  hint,
  tone,
}: {
  label: string;
  baseline: string;
  stressed: string;
  changed: boolean;
  hint?: string | undefined;
  tone?: string | undefined;
}) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-baseline gap-3 border-b border-border/60 py-2.5 last:border-0">
      <div className="min-w-0">
        <p className="truncate text-sm font-medium">{label}</p>
        {hint ? <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p> : null}
      </div>
      <span className="numeric text-right text-sm text-muted-foreground tabular-nums">{baseline}</span>
      <span
        className={`numeric min-w-24 text-right text-sm font-semibold tabular-nums ${
          changed ? (tone ?? "text-foreground") : "text-muted-foreground"
        }`}
      >
        {stressed}
      </span>
    </div>
  );
}

function StressLab() {
  const { businessId, isPending: workspacePending } = useActiveTwin(90);
  const fetchInput = useServerFn(getTwinInput);
  const [scenario, setScenario] = useState<TwinScenario>(BASELINE);
  const [hydrated, setHydrated] = useState(false);

  // Restore the session's temporary scenario after hydration (survives tab
  // navigation and refresh; cleared on sign-out). Never a data snapshot.
  useEffect(() => {
    if (!businessId || hydrated) return;
    const stored = readStressScenario(businessId);
    if (stored) setScenario(stored);
    setHydrated(true);
  }, [businessId, hydrated]);

  const inputQuery = useQuery({
    queryKey: ["twin-input", businessId],
    queryFn: async () => {
      const { data } = await supabase.auth.getSession();
      if (!data.session) throw new Error("Not signed in.");
      return fetchInput({ data: { businessId: businessId!, horizonDays: 90 } });
    },
    enabled: !!businessId,
  });

  const twinInput = inputQuery.data;

  // Hand the current scenario to the C7 Decisions page (session-only, read-only).
  useEffect(() => {
    if (!hydrated) return;
    saveStressScenario(businessId, scenario);
  }, [businessId, scenario, hydrated]);

  // Pure, in-memory recalculation — no database writes on slider movement.
  const comparison = useMemo(
    () => (twinInput ? buildScenarioComparison(twinInput, scenario, 90) : null),
    [twinInput, scenario],
  );

  const loading = workspacePending || inputQuery.isPending;
  const currency = comparison?.currency ?? "INR";
  const base = comparison?.baseline.metrics;
  const stress = comparison?.stressed.metrics;

  const controls = [
    {
      id: "payment-delay",
      label: "Payment delay",
      min: 0,
      max: 60,
      step: 1,
      value: scenario.paymentDelayDays,
      display: `${scenario.paymentDelayDays} days`,
      set: (v: number) => setScenario((s) => ({ ...s, paymentDelayDays: v })),
      help: "Expected customer inflows arrive this many days later.",
    },
    {
      id: "revenue-shock",
      label: "Revenue shock",
      min: -30,
      max: 20,
      step: 1,
      value: scenario.revenueShockPercent,
      display: `${scenario.revenueShockPercent > 0 ? "+" : ""}${scenario.revenueShockPercent}%`,
      set: (v: number) => setScenario((s) => ({ ...s, revenueShockPercent: v })),
      help: "Scales expected inflow amounts.",
    },
    {
      id: "expense-shock",
      label: "Expense shock",
      min: -20,
      max: 20,
      step: 1,
      value: scenario.expenseShockPercent,
      display: `${scenario.expenseShockPercent > 0 ? "+" : ""}${scenario.expenseShockPercent}%`,
      set: (v: number) => setScenario((s) => ({ ...s, expenseShockPercent: v })),
      help: "Scales expected outflow amounts.",
    },
  ];

  return (
    <>
      <PageHeader
        title="Stress Lab"
        description="What if your assumptions change? Scenario assumptions are temporary — your financial records are never modified."
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => setScenario(BASELINE)}
            disabled={comparison?.isBaseline ?? true}
          >
            Reset scenario
          </Button>
        }
      />

      {!loading && !twinInput ? (
        <EmptyState
          title="No financial data yet"
          description="Import your Excel workbook in Financial Data to stress-test your cash position."
        />
      ) : null}

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-1">
          <CardHeader>
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
              <div className="min-w-0">
                <CardTitle className="text-base">Scenario controls</CardTitle>
                <CardDescription className="mt-1">Adjust assumptions to stress-test.</CardDescription>
              </div>
              <Badge variant={comparison?.isBaseline ? "outline" : "secondary"} className="shrink-0">
                {comparison?.isBaseline ? "Baseline" : "Scenario active"}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-7">
            {controls.map((c) => (
              <div key={c.id} className="space-y-3">
                <div className="flex items-baseline justify-between gap-3">
                  <Label htmlFor={c.id} className="min-w-0 truncate">
                    {c.label}
                  </Label>
                  <span className="numeric shrink-0 text-sm font-medium">{c.display}</span>
                </div>
                <Slider
                  id={c.id}
                  aria-label={c.label}
                  value={[c.value]}
                  onValueChange={(v) => c.set(v[0] ?? 0)}
                  min={c.min}
                  max={c.max}
                  step={c.step}
                  disabled={!twinInput}
                />
                <p className="text-xs text-muted-foreground">{c.help}</p>
              </div>
            ))}
          </CardContent>
        </Card>

        <div className="grid gap-4 xl:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Baseline vs current scenario</CardTitle>
              <CardDescription className="mt-1">
                Dashed line is the untouched baseline; solid line is the stressed projection against your
                safe-cash threshold.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {loading ? (
                <Skeleton className="h-[280px] w-full sm:h-[340px]" />
              ) : comparison && comparison.stressed.metrics.available ? (
                <ScenarioChart
                  baseline={comparison.baseline.analysis.forecast}
                  stressed={comparison.stressed.analysis.forecast}
                  currency={currency}
                />
              ) : (
                <p className="py-10 text-center text-sm text-muted-foreground">
                  {comparison?.stressed.analysis.forecast.reason ??
                    "Confirm a starting cash balance to project the cash curve."}
                </p>
              )}
            </CardContent>
          </Card>

          {comparison ? (
            <Alert>
              <AlertTitle>Liquidity outlook</AlertTitle>
              <AlertDescription>{comparison.explanation}</AlertDescription>
            </Alert>
          ) : null}

          <Card>
            <CardHeader>
              <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-baseline gap-3">
                <CardTitle className="text-base">Metrics</CardTitle>
                <span className="text-xs uppercase tracking-wide text-muted-foreground">Baseline</span>
                <span className="min-w-24 text-right text-xs uppercase tracking-wide text-muted-foreground">
                  Scenario
                </span>
              </div>
            </CardHeader>
            <CardContent className="pt-0">
              {loading || !base || !stress ? (
                <Skeleton className="h-56 w-full" />
              ) : (
                <>
                  <ComparisonRow
                    label="Expected inflows"
                    baseline={inr(base.expectedInflows, currency)}
                    stressed={inr(stress.expectedInflows, currency)}
                    changed={base.expectedInflows !== stress.expectedInflows}
                    tone={stress.expectedInflows < base.expectedInflows ? "text-destructive" : "text-success"}
                  />
                  <ComparisonRow
                    label="Expected outflows"
                    baseline={inr(base.expectedOutflows, currency)}
                    stressed={inr(stress.expectedOutflows, currency)}
                    changed={base.expectedOutflows !== stress.expectedOutflows}
                    tone={stress.expectedOutflows > base.expectedOutflows ? "text-destructive" : "text-success"}
                  />
                  <ComparisonRow
                    label="Minimum projected cash"
                    hint={stress.minimumCashDate ? `Lowest on ${formatDate(stress.minimumCashDate)}` : undefined}
                    baseline={base.minimumCash === null ? "—" : inr(base.minimumCash, currency)}
                    stressed={stress.minimumCash === null ? "—" : inr(stress.minimumCash, currency)}
                    changed={base.minimumCash !== stress.minimumCash}
                    tone={
                      (stress.minimumCash ?? 0) < (base.minimumCash ?? 0)
                        ? "text-destructive"
                        : "text-success"
                    }
                  />
                  <ComparisonRow
                    label="Liquidity-gap date"
                    baseline={formatDate(base.gapDate)}
                    stressed={formatDate(stress.gapDate)}
                    changed={base.gapDate !== stress.gapDate}
                    tone="text-destructive"
                  />
                  <ComparisonRow
                    label="Liquidity shortfall"
                    baseline={base.shortfall === null ? "—" : inr(base.shortfall, currency)}
                    stressed={stress.shortfall === null ? "—" : inr(stress.shortfall, currency)}
                    changed={base.shortfall !== stress.shortfall}
                    tone="text-destructive"
                  />
                  <ComparisonRow
                    label="Days below safe-cash threshold"
                    hint={`Safe-cash threshold ${inr(stress.safeCashThreshold, currency)}`}
                    baseline={String(base.daysBelowThreshold)}
                    stressed={String(stress.daysBelowThreshold)}
                    changed={base.daysBelowThreshold !== stress.daysBelowThreshold}
                    tone="text-destructive"
                  />
                  <ComparisonRow
                    label="Liquidity risk"
                    baseline={base.liquidityLevel}
                    stressed={stress.liquidityLevel}
                    changed={base.liquidityLevel !== stress.liquidityLevel}
                    tone={levelTone[stress.liquidityLevel]}
                  />
                  <ComparisonRow
                    label="Delayed-payment risk"
                    hint="From actual payment history — unchanged by scenario assumptions"
                    baseline={base.delayedPaymentLevel}
                    stressed={stress.delayedPaymentLevel}
                    changed={base.delayedPaymentLevel !== stress.delayedPaymentLevel}
                    tone={levelTone[stress.delayedPaymentLevel]}
                  />
                  <ComparisonRow
                    label="Customer concentration"
                    hint="From the actual receivables structure"
                    baseline={base.concentrationLevel}
                    stressed={stress.concentrationLevel}
                    changed={base.concentrationLevel !== stress.concentrationLevel}
                    tone={levelTone[stress.concentrationLevel]}
                  />
                  <ComparisonRow
                    label="Resilience score"
                    hint={`Band: ${stress.resilienceBand}`}
                    baseline={base.resilienceScore === null ? "—" : `${base.resilienceScore}/100`}
                    stressed={stress.resilienceScore === null ? "—" : `${stress.resilienceScore}/100`}
                    changed={base.resilienceScore !== stress.resilienceScore}
                    tone={
                      (stress.resilienceScore ?? 0) < (base.resilienceScore ?? 0)
                        ? "text-destructive"
                        : "text-success"
                    }
                  />
                  <p className="pt-3 text-xs text-muted-foreground">{RESILIENCE_DISCLAIMER}</p>
                </>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
