import { useMemo } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Clock, Droplets, Users } from "lucide-react";

import { PageHeader } from "@/components/layout/PageHeader";
import { EmptyState } from "@/components/common/EmptyState";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { useActiveTwin } from "@/hooks/useActiveTwin";
import { formatDate, inr } from "@/lib/format";
import { analyzeForecastRisk, type Level } from "@/lib/twin/risk";

export const Route = createFileRoute("/_authenticated/risk")({
  head: () => ({
    meta: [
      { title: "Risk — CashTwin" },
      {
        name: "description",
        content:
          "Customer concentration, delayed-payment and liquidity risk explained in plain language for your business.",
      },
      { property: "og:title", content: "Risk — CashTwin" },
      {
        property: "og:description",
        content: "Understand concentration, delayed-payment and liquidity risk in your cash flow.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Risk,
});

const levelLabel: Record<Level, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
  unknown: "Not available",
};

const levelValue: Record<Level, number> = { low: 30, medium: 65, high: 95, unknown: 0 };

function levelVariant(level: Level): "secondary" | "outline" | "destructive" {
  if (level === "high") return "destructive";
  if (level === "unknown") return "outline";
  return "secondary";
}

function Risk() {
  const { twin, businessId, isPending, isError, demoMode } = useActiveTwin();
  const analysis = useMemo(() => (twin ? analyzeForecastRisk(twin, 90) : null), [twin]);
  const currency = twin?.currency ?? "INR";

  return (
    <>
      <PageHeader
        title="Risk"
        description="Risk signals derived from your confirmed data — each one explained so you can act on it."
      />

      {demoMode ? (
        <Badge variant="secondary" className="mb-4">
          Demo business
        </Badge>
      ) : null}

      <Alert className="mb-6">
        <AlertTitle>Planning insight, not a credit assessment</AlertTitle>
        <AlertDescription>
          CashTwin never makes lending or credit approval decisions.
        </AlertDescription>
      </Alert>

      {isPending ? (
        <div className="grid gap-4 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-44 w-full rounded-xl" />
          ))}
        </div>
      ) : null}

      {isError ? (
        <Card>
          <CardContent className="p-5 text-sm text-destructive">
            Risk could not be calculated for this workspace.
          </CardContent>
        </Card>
      ) : null}

      {!isPending && !businessId ? (
        <EmptyState
          title="No workspace yet"
          description="Import your financial data or load the demo business to see risk signals."
        />
      ) : null}

      {analysis ? (
        <>
          <Card className="mb-6">
            <CardHeader>
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-4">
                <div className="min-w-0">
                  <CardTitle className="text-base">Resilience score</CardTitle>
                  <CardDescription className="mt-1">{analysis.resilience.disclaimer}</CardDescription>
                </div>
                <div className="text-right">
                  <p className="numeric text-4xl font-semibold">
                    {analysis.resilience.score ?? "—"}
                    {analysis.resilience.score !== null ? (
                      <span className="text-base text-muted-foreground">/100</span>
                    ) : null}
                  </p>
                  <p className="text-xs capitalize text-muted-foreground">
                    {analysis.resilience.band}
                  </p>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-xs text-muted-foreground">{analysis.resilience.weightingNote}</p>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {analysis.resilience.factors.map((f) => (
                  <div key={f.key} className="rounded-lg border border-border p-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-medium">{f.label}</p>
                      <span className="numeric text-sm text-muted-foreground">
                        {f.score === null ? "—" : Math.round(f.score)} ·{" "}
                        {f.effectiveWeight === null ? `${f.weight}%` : `${f.effectiveWeight}%`}
                      </span>
                    </div>
                    <Progress
                      className="mt-2"
                      value={f.score ?? 0}
                      aria-label={`${f.label} factor score`}
                    />
                    <p className="mt-2 text-xs text-muted-foreground">
                      {f.detail}
                      {f.effectiveWeight !== null && f.effectiveWeight !== f.weight
                        ? ` Base weight ${f.weight}%, applied at ${f.effectiveWeight}% after re-scaling.`
                        : ""}
                    </p>
                  </div>
                ))}
              </div>

              {analysis.resilience.missing.length > 0 ? (
                <div className="rounded-lg bg-muted/50 p-3">
                  <p className="text-xs font-medium">Excluded from the score</p>
                  <ul className="mt-1.5 space-y-1 text-xs text-muted-foreground">
                    {analysis.resilience.missing.map((m) => (
                      <li key={m}>{m}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </CardContent>
          </Card>

          <section className="grid gap-4 lg:grid-cols-3">
            <RiskCard
              icon={Users}
              title="Concentration risk"
              level={analysis.concentration.level}
              explanation={analysis.concentration.explanation}
            />
            <RiskCard
              icon={Clock}
              title="Delayed-payment risk"
              level={analysis.delayedPayment.level}
              explanation={analysis.delayedPayment.explanation}
            />
            <RiskCard
              icon={Droplets}
              title="Liquidity risk"
              level={analysis.liquidity.level}
              explanation={analysis.liquidity.explanation}
            />
          </section>

          {analysis.concentration.available ? (
            <Card className="mt-4">
              <CardHeader>
                <CardTitle className="text-base">Top customers by share of receivables</CardTitle>
                <CardDescription className="mt-1">
                  Calculated from confirmed outstanding invoices and receivables.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[420px] text-sm">
                    <thead>
                      <tr className="border-b text-left text-muted-foreground">
                        <th className="px-5 py-2.5 font-medium">Customer</th>
                        <th className="px-5 py-2.5 text-right font-medium">Outstanding</th>
                        <th className="px-5 py-2.5 text-right font-medium">Share</th>
                      </tr>
                    </thead>
                    <tbody>
                      {analysis.concentration.customers.slice(0, 8).map((c) => (
                        <tr key={c.customerId ?? "unlinked"} className="border-b last:border-0">
                          <td className="px-5 py-2.5">{c.customerName}</td>
                          <td className="numeric px-5 py-2.5 text-right">{inr(c.amount, currency)}</td>
                          <td className="numeric px-5 py-2.5 text-right">{c.share}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          ) : null}

          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Payment-timing evidence</CardTitle>
                <CardDescription className="mt-1">
                  Based only on actual payment history — never estimated.
                </CardDescription>
              </CardHeader>
              <CardContent className="text-sm">
                {analysis.delayedPayment.available ? (
                  <dl className="space-y-1.5">
                    <Row
                      label="Average delay"
                      value={`${analysis.delayedPayment.averageDelayDays} days`}
                    />
                    <Row
                      label="Median delay"
                      value={`${analysis.delayedPayment.medianDelayDays} days`}
                    />
                    <Row
                      label="On time / late"
                      value={`${analysis.delayedPayment.onTimeCount} / ${analysis.delayedPayment.lateCount}`}
                    />
                    <Row
                      label="Overdue receivables"
                      value={inr(analysis.delayedPayment.overdueTotal, currency)}
                    />
                  </dl>
                ) : (
                  <p className="text-muted-foreground">{analysis.delayedPayment.explanation}</p>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Liquidity evidence</CardTitle>
                <CardDescription className="mt-1">
                  Measured against your safe-cash threshold of{" "}
                  {inr(analysis.liquidity.threshold.value, currency)}.
                </CardDescription>
              </CardHeader>
              <CardContent className="text-sm">
                {analysis.liquidity.available ? (
                  <dl className="space-y-1.5">
                    <Row
                      label="First shortfall"
                      value={
                        analysis.liquidity.gapDate ? formatDate(analysis.liquidity.gapDate) : "None"
                      }
                    />
                    <Row
                      label="Shortfall amount"
                      value={
                        analysis.liquidity.shortfall === null
                          ? "—"
                          : inr(analysis.liquidity.shortfall, currency)
                      }
                    />
                    <Row
                      label="Days below threshold"
                      value={String(analysis.liquidity.daysBelowThreshold)}
                    />
                    <Row
                      label="Lowest projected cash"
                      value={
                        analysis.liquidity.lowest
                          ? `${inr(analysis.liquidity.lowest.balance, currency)} · ${formatDate(analysis.liquidity.lowest.date)}`
                          : "—"
                      }
                    />
                  </dl>
                ) : (
                  <p className="text-muted-foreground">{analysis.liquidity.explanation}</p>
                )}
                <p className="mt-3 text-xs text-muted-foreground">{analysis.shock.explanation}</p>
              </CardContent>
            </Card>
          </div>
        </>
      ) : null}
    </>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="numeric">{value}</dd>
    </div>
  );
}

function RiskCard({
  icon: Icon,
  title,
  level,
  explanation,
}: {
  icon: typeof Users;
  title: string;
  level: Level;
  explanation: string;
}) {
  return (
    <Card>
      <CardHeader>
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
          <div className="min-w-0">
            <span className="mb-2 grid size-9 place-items-center rounded-lg bg-muted text-muted-foreground">
              <Icon className="size-4" aria-hidden />
            </span>
            <CardTitle className="text-base">{title}</CardTitle>
          </div>
          <Badge variant={levelVariant(level)} className="shrink-0">
            {levelLabel[level]}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-2">
        <Progress value={levelValue[level]} aria-label={`${title} level`} />
        <p className="text-xs text-muted-foreground">{explanation}</p>
      </CardContent>
    </Card>
  );
}
