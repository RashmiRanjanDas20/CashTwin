import { useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Info, Sparkles } from "lucide-react";

import { PageHeader } from "@/components/layout/PageHeader";
import { EmptyState } from "@/components/common/EmptyState";
import { ScenarioChart } from "@/components/twin/ScenarioChart";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Slider } from "@/components/ui/slider";
import { useActiveTwin } from "@/hooks/useActiveTwin";
import { formatDate, inr } from "@/lib/format";
import { getTwinInput } from "@/lib/twin.functions";
import {
  evaluateDecisions,
  type DecisionEvaluation,
  type DecisionOptionId,
  type DecisionParamKey,
  type DecisionParams,
} from "@/lib/twin/decisions";
import {
  isStressScenarioActive,
  readContextChoice,
  readStressScenario,
  saveContextChoice,
} from "@/lib/twin/stress-store";
import { requireAccessToken } from "@/lib/supabase-session";

export const Route = createFileRoute("/_authenticated/options")({
  head: () => ({
    meta: [
      { title: "Decisions — CashTwin" },
      {
        name: "description",
        content:
          "Compare non-debt actions, invoice finance and working-capital planning options with estimated costs, projected impact, trade-offs and assumptions.",
      },
      { property: "og:title", content: "Decisions — CashTwin" },
      {
        property: "og:description",
        content:
          "Planning options built on your confirmed data: estimated cost, liquidity improvement and gap reduction for each.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Decisions,
});

function paramDisplay(key: DecisionParamKey, unit: string, value: number, currency: string) {
  if (unit === "currency") return inr(value, currency);
  if (unit === "days") return `${value} days`;
  if (unit === "months") return `${value} mo`;
  return `${value}%`;
}

function Delta({ value, currency }: { value: number | null; currency: string }) {
  if (value === null) return <span className="text-muted-foreground">—</span>;
  if (Math.abs(value) < 0.5) return <span className="text-muted-foreground">no change</span>;
  return (
    <span className={value > 0 ? "text-success" : "text-destructive"}>
      {value > 0 ? "+" : "−"}
      {inr(Math.abs(value), currency)}
    </span>
  );
}

function MetricRow({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string | undefined }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-3 border-b border-border/60 py-2 last:border-0">
      <div className="min-w-0">
        <p className="truncate text-sm">{label}</p>
        {hint ? <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p> : null}
      </div>
      <p className="numeric shrink-0 text-sm font-medium">{value}</p>
    </div>
  );
}

function OptionSummary({
  option,
  currency,
  selected,
  recommended,
  onSelect,
}: {
  option: DecisionEvaluation;
  currency: string;
  selected: boolean;
  recommended: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={`w-full rounded-xl border p-4 text-left transition-colors ${
        selected ? "border-primary bg-primary/5" : "border-border bg-surface/60 hover:bg-surface"
      }`}
    >
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">{option.name}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">{option.categoryLabel}</p>
        </div>
        {recommended ? (
          <Badge className="shrink-0 gap-1">
            <Sparkles className="size-3" aria-hidden /> Ranked first
          </Badge>
        ) : null}
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
        <div>
          <dt className="text-muted-foreground">Estimated cost</dt>
          <dd className="numeric mt-0.5">
            {option.applicable ? inr(option.estimatedCost, currency) : "—"}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Lowest cash change</dt>
          <dd className="numeric mt-0.5">
            <Delta value={option.applicable ? option.impact.minimumCashDelta : null} currency={currency} />
          </dd>
        </div>
      </dl>
    </button>
  );
}

function Decisions() {
  const { businessId, isPending: workspacePending } = useActiveTwin(90);
  const fetchInput = useServerFn(getTwinInput);
  const [selectedId, setSelectedId] = useState<DecisionOptionId>("receivable_acceleration");
  const [overrides, setOverrides] = useState<Partial<Record<DecisionOptionId, DecisionParams>>>({});
  const [useStress, setUseStress] = useState(false);

  const inputQuery = useQuery({
    queryKey: ["twin-input", businessId],
    queryFn: async () => {
      await requireAccessToken();
      return fetchInput({ data: { businessId: businessId!, horizonDays: 90 } });
    },
    enabled: !!businessId,
  });

  const twinInput = inputQuery.data;
  const stressScenario = useMemo(() => readStressScenario(businessId), [businessId]);
  const hasStress = isStressScenarioActive(stressScenario);

  // Restore this feature's own context choice (Decisions only).
  useEffect(() => {
    setUseStress(hasStress && readContextChoice(businessId, "decisions"));
  }, [businessId, hasStress]);

  const toggleContext = () => {
    setUseStress((v) => {
      const next = !v;
      saveContextChoice(businessId, "decisions", next);
      return next;
    });
  };


  // Pure, in-memory evaluation. Nothing is written: exploring an option never
  // touches invoices, receivables, expenses, payments or starting cash.
  const result = useMemo(
    () =>
      twinInput
        ? evaluateDecisions(twinInput, {
            horizonDays: 90,
            scenario: useStress && hasStress ? stressScenario! : undefined,
            params: overrides,
          })
        : null,
    [twinInput, overrides, useStress, hasStress, stressScenario],
  );

  const loading = workspacePending || inputQuery.isPending;
  const currency = result?.currency ?? "INR";
  const selected = result?.options.find((o) => o.id === selectedId) ?? null;
  const baseForecast = result?.baseline.forecast;

  const setParam = (key: DecisionParamKey, value: number) =>
    setOverrides((prev) => ({
      ...prev,
      [selectedId]: { ...(prev[selectedId] ?? selected?.params ?? {}), [key]: value },
    }));

  return (
    <>
      <PageHeader
        title="Decisions"
        description="Planning options built from your confirmed data, the digital twin and the current forecast. Exploring an option never changes a financial record."
        actions={
          hasStress ? (
            <Button variant={useStress ? "default" : "outline"} size="sm" onClick={() => setUseStress((v) => !v)}>
              {useStress ? "Using stress scenario" : "Use stress scenario"}
            </Button>
          ) : null
        }
      />

      <Alert className="mb-6">
        <Info className="size-4" aria-hidden />
        <AlertTitle>Planning simulations — not lending decisions</AlertTitle>
        <AlertDescription>
          CashTwin does not approve, arrange or execute any financing. Each option below is a temporary
          simulation on top of your confirmed data; your records and the baseline forecast stay unchanged.
        </AlertDescription>
      </Alert>

      {!loading && !twinInput ? (
        <EmptyState
          title="No financial data yet"
          description="Import your Excel workbook in Financial Data to see planning options for your cash position."
        />
      ) : null}

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="grid gap-4 xl:col-span-1">
          <Card>
            <CardHeader>
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
                <div className="min-w-0">
                  <CardTitle className="text-base">
                    {result?.basis === "scenario" ? "Stressed position" : "Baseline position"}
                  </CardTitle>
                  <CardDescription className="mt-1">
                    {result?.basis === "scenario"
                      ? "Options are compared against your current Stress Lab scenario."
                      : "Options are compared against your confirmed-data projection."}
                  </CardDescription>
                </div>
                <Badge variant={result?.basis === "scenario" ? "secondary" : "outline"} className="shrink-0">
                  {result?.basis === "scenario" ? "Scenario" : "Baseline"}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="pt-0">
              {loading || !baseForecast ? (
                <Skeleton className="h-32 w-full" />
              ) : (
                <>
                  <MetricRow
                    label="Lowest projected cash"
                    value={
                      baseForecast.lowest ? inr(baseForecast.lowest.balance, currency) : "—"
                    }
                    hint={baseForecast.lowest ? formatDate(baseForecast.lowest.date) : undefined}
                  />
                  <MetricRow
                    label="Liquidity-gap date"
                    value={baseForecast.gapDate ? formatDate(baseForecast.gapDate) : "None"}
                    hint="First date projected cash falls below the safe-cash threshold"
                  />
                  <MetricRow
                    label="Liquidity shortfall"
                    value={inr(baseForecast.shortfall ?? 0, currency)}
                    hint={`Against a safe-cash threshold of ${inr(baseForecast.threshold.value, currency)}`}
                  />
                  <MetricRow
                    label="Resilience indicator"
                    value={
                      result?.baseline.resilience.score !== null &&
                      result?.baseline.resilience.score !== undefined
                        ? `${result.baseline.resilience.score}/100`
                        : "—"
                    }
                    hint="Planning indicator — not a credit score"
                  />
                </>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Options</CardTitle>
              <CardDescription className="mt-1">
                Select an option to see its projected effect.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {loading || !result ? (
                <Skeleton className="h-64 w-full" />
              ) : (
                result.options.map((o) => (
                  <OptionSummary
                    key={o.id}
                    option={o}
                    currency={currency}
                    selected={o.id === selectedId}
                    recommended={o.id === result.recommendedId}
                    onSelect={() => setSelectedId(o.id)}
                  />
                ))
              )}
            </CardContent>
          </Card>
        </div>

        <div className="grid gap-4 xl:col-span-2">
          {result ? (
            <Alert>
              <Sparkles className="size-4" aria-hidden />
              <AlertTitle>Explainable ranking</AlertTitle>
              <AlertDescription>{result.recommendation}</AlertDescription>
            </Alert>
          ) : null}

          <Card>
            <CardHeader>
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
                <div className="min-w-0">
                  <CardTitle className="text-base">
                    {selected ? selected.name : "Option detail"}
                  </CardTitle>
                  <CardDescription className="mt-1">
                    {selected ? selected.action : "Select an option to explore it."}
                  </CardDescription>
                </div>
                {selected ? (
                  <Badge variant="outline" className="shrink-0">
                    {selected.categoryLabel}
                  </Badge>
                ) : null}
              </div>
            </CardHeader>
            <CardContent className="space-y-6">
              {loading || !selected || !result ? (
                <Skeleton className="h-72 w-full" />
              ) : (
                <>
                  <div className="grid gap-6 sm:grid-cols-2">
                    {selected.paramSpecs.map((spec) => (
                      <div key={spec.key} className="space-y-3">
                        <div className="flex items-baseline justify-between gap-3">
                          <Label htmlFor={spec.key} className="min-w-0 truncate">
                            {spec.label}
                          </Label>
                          <span className="numeric shrink-0 text-sm font-medium">
                            {paramDisplay(spec.key, spec.unit, selected.params[spec.key] ?? spec.min, currency)}
                          </span>
                        </div>
                        <Slider
                          id={spec.key}
                          aria-label={spec.label}
                          value={[selected.params[spec.key] ?? spec.min]}
                          onValueChange={(v) => setParam(spec.key, v[0] ?? spec.min)}
                          min={spec.min}
                          max={spec.max}
                          step={spec.step}
                        />
                        <p className="text-xs text-muted-foreground">{spec.help}</p>
                      </div>
                    ))}
                  </div>

                  <Separator />

                  {selected.impact.available ? (
                    <ScenarioChart
                      baseline={result.baseline.forecast}
                      stressed={selected.analysis.forecast}
                      currency={currency}
                    />
                  ) : (
                    <p className="py-10 text-center text-sm text-muted-foreground">
                      {selected.analysis.forecast.reason ??
                        "Confirm a starting cash balance to project this option."}
                    </p>
                  )}
                  <p className="text-xs text-muted-foreground">
                    Dashed line is the unchanged {result.basis === "scenario" ? "stressed" : "baseline"}{" "}
                    projection; solid line is the option outcome.
                  </p>

                  <Alert>
                    <AlertTitle>What this option changes</AlertTitle>
                    <AlertDescription>{selected.explanation}</AlertDescription>
                  </Alert>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <p className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                        Projected impact
                      </p>
                      <MetricRow
                        label="Lowest projected cash"
                        value={inr(selected.impact.minimumCash ?? 0, currency)}
                        hint={
                          selected.impact.minimumCashDate
                            ? formatDate(selected.impact.minimumCashDate)
                            : undefined
                        }
                      />
                      <MetricRow
                        label="Change vs basis"
                        value={<Delta value={selected.impact.minimumCashDelta} currency={currency} />}
                      />
                      <MetricRow
                        label="Liquidity-gap date"
                        value={
                          selected.impact.gapDate ? formatDate(selected.impact.gapDate) : "None"
                        }
                        hint={
                          selected.impact.gapClosed
                            ? "Gap closed under this option"
                            : selected.impact.gapDelayedDays
                              ? `${selected.impact.gapDelayedDays} day(s) later than the basis`
                              : undefined
                        }
                      />
                      <MetricRow
                        label="Shortfall reduction"
                        value={
                          <Delta value={selected.impact.shortfallReduction} currency={currency} />
                        }
                      />
                      <MetricRow
                        label="Resilience indicator"
                        value={
                          selected.impact.resilienceScore !== null
                            ? `${selected.impact.resilienceScore}/100`
                            : "—"
                        }
                        hint={
                          selected.impact.resilienceDelta !== null
                            ? `${selected.impact.resilienceDelta > 0 ? "+" : ""}${selected.impact.resilienceDelta} vs basis — planning indicator, not a credit score`
                            : "Planning indicator, not a credit score"
                        }
                      />
                    </div>

                    <div className="space-y-4">
                      <div>
                        <p className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                          Estimated cost
                        </p>
                        <p className="numeric text-lg font-semibold">
                          {inr(selected.estimatedCost, currency)}
                        </p>
                        <p className="mt-1 text-xs text-muted-foreground">{selected.costBasis}</p>
                      </div>
                      <div>
                        <p className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                          Why this appears
                        </p>
                        <ul className="space-y-1.5 text-xs text-muted-foreground">
                          {selected.triggers.map((t) => (
                            <li key={t}>• {t}</li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <p className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                        Assumptions
                      </p>
                      <ul className="space-y-1.5 text-xs text-muted-foreground">
                        {selected.assumptions.map((a) => (
                          <li key={a}>• {a}</li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <p className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                        Trade-offs
                      </p>
                      <ul className="space-y-1.5 text-xs text-muted-foreground">
                        {selected.tradeOffs.map((t) => (
                          <li key={t}>• {t}</li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  {selected.unavailableReason ? (
                    <Alert>
                      <AlertTitle>Not available on your current data</AlertTitle>
                      <AlertDescription>{selected.unavailableReason}</AlertDescription>
                    </Alert>
                  ) : null}

                  <p className="text-xs text-muted-foreground">{result.disclaimer}</p>
                </>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
