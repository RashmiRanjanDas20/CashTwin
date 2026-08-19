import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  Wallet,
  FileText,
  TrendingDown,
  ShieldAlert,
  FlaskConical,
  ArrowUpRight,
  Activity,
} from "lucide-react";

import { PageHeader } from "@/components/layout/PageHeader";
import { StatCard } from "@/components/common/StatCard";
import { EmptyState } from "@/components/common/EmptyState";
import { ForecastChart } from "@/components/twin/ForecastChart";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Separator } from "@/components/ui/separator";
import { useActiveTwin } from "@/hooks/useActiveTwin";
import { formatDate, inr } from "@/lib/format";
import { analyzeForecastRisk, type Level } from "@/lib/twin/risk";
import { getBusinessProfile } from "@/lib/profile.functions";
import { listBusinessRecords } from "@/lib/records.functions";
import { requireAccessToken } from "@/lib/supabase-session";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard — CashTwin" },
      {
        name: "description",
        content:
          "Overview of cash position, receivables, projected liquidity, risk signals and resilience for your business.",
      },
      { property: "og:title", content: "Dashboard — CashTwin" },
      {
        property: "og:description",
        content: "Cash position, receivables, liquidity outlook and risk signals in one view.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Dashboard,
});

const levelLabel: Record<Level, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
  unknown: "Pending data",
};

function levelVariant(level: Level): "secondary" | "outline" | "destructive" {
  if (level === "high") return "destructive";
  if (level === "unknown") return "outline";
  return "secondary";
}

type ActivityItem = { id: string; date: string; label: string; detail: string; amount: number };

function Dashboard() {
  const { twin, businessId, isPending, isError, retry, isRetrying } = useActiveTwin();
  const fetchProfile = useServerFn(getBusinessProfile);
  const fetchRecords = useServerFn(listBusinessRecords);
  const [horizon, setHorizon] = useState<string | null>(null);

  const profile = useQuery({
    queryKey: ["business-profile", businessId],
    queryFn: async () => {
      if (!businessId) throw new Error("Workspace not ready yet.");
      await requireAccessToken();
      return fetchProfile({ data: { businessId } });
    },
    enabled: !!businessId,
    retry: 2,
    retryDelay: (attempt: number) => Math.min(1_000 * 2 ** attempt, 4_000),
  });

  const records = useQuery({
    queryKey: ["business-records", businessId],
    queryFn: async () => {
      if (!businessId) throw new Error("Workspace not ready yet.");
      await requireAccessToken();
      return fetchRecords({ data: { businessId } });
    },
    enabled: !!businessId,
    retry: 2,
    retryDelay: (attempt: number) => Math.min(1_000 * 2 ** attempt, 4_000),
  });

  // The saved Settings horizon is the default view; the tabs override it locally.
  useEffect(() => {
    if (horizon === null && profile.data) setHorizon(String(profile.data.forecastHorizonDays));
  }, [profile.data, horizon]);

  const activeHorizon = Number(horizon ?? profile.data?.forecastHorizonDays ?? 90);
  const analysis = useMemo(
    () => (twin ? analyzeForecastRisk(twin, activeHorizon) : null),
    [twin, activeHorizon],
  );
  const currency = twin?.currency ?? profile.data?.currency ?? "INR";
  const forecast = analysis?.forecast;
  const hasData = !!twin?.hasData;

  const activity = useMemo<ActivityItem[]>(() => {
    const data = records.data?.businessId === businessId ? records.data.records : null;
    if (!data) return [];
    const items: ActivityItem[] = [];
    const g = (v: Record<string, string>, k: string) => v[k] ?? "";
    for (const r of data.invoices) {
      items.push({
        id: `inv-${r.id}`,
        date: g(r.values, "issue_date") || g(r.values, "due_date"),
        label: `Invoice ${g(r.values, "invoice_number")}`,
        detail: `${g(r.values, "customer") || "Unlinked"} · ${g(r.values, "status") || "outstanding"}`,
        amount: Number(g(r.values, "amount")) || 0,
      });
    }
    for (const r of data.payments) {
      items.push({
        id: `pay-${r.id}`,
        date: g(r.values, "payment_date"),
        label: g(r.values, "direction") === "out" ? "Payment sent" : "Payment received",
        detail: g(r.values, "customer") || g(r.values, "invoice_number") || "Payment history",
        amount: Number(g(r.values, "amount")) || 0,
      });
    }
    for (const r of data.expenses) {
      items.push({
        id: `exp-${r.id}`,
        date: g(r.values, "next_due_date"),
        label: g(r.values, "name") || "Expense",
        detail: `Expense · ${g(r.values, "frequency") || "one_time"}`,
        amount: Number(g(r.values, "amount")) || 0,
      });
    }
    return items
      .filter((i) => i.date)
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 6);
  }, [records.data, businessId]);

  return (
    <>
      <PageHeader
        title="Dashboard"
        description="A single view of your cash position, upcoming obligations and resilience — always read from your current confirmed data."
        actions={
          <>
            <Button variant="outline" size="sm" asChild>
              <Link to="/financial-data">Import data</Link>
            </Button>
            <Button size="sm" asChild>
              <Link to="/stress-lab">Open Stress Lab</Link>
            </Button>
          </>
        }
      />

      {isError ? (
        <Card className="mb-6 border-destructive/40">
          <CardContent className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-destructive">
              Unable to load your financial data. No figures are shown until the real data loads.
            </p>
            <Button size="sm" variant="outline" onClick={retry} disabled={isRetrying}>
              {isRetrying ? "Retrying…" : "Retry"}
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {isPending ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-28 w-full rounded-xl" />
          ))}
        </div>
      ) : (
        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <h2 className="sr-only">Key figures</h2>
          <StatCard
            label="Current cash"
            value={
              twin?.startingCash.available ? inr(twin.startingCash.value, currency) : "Not confirmed"
            }
            hint={
              twin?.startingCash.available
                ? `As of ${formatDate(twin.startingCashDate)}`
                : "Confirm your cash on hand in Financial Data"
            }
            icon={Wallet}
            tooltip="Your confirmed opening cash balance — CashTwin never estimates it."
          />
          <StatCard
            label="Receivables outstanding"
            value={twin ? inr(twin.receivables.outstandingTotal, currency) : "—"}
            hint={
              twin
                ? `${twin.receivables.outstandingCount} open item(s)`
                : "Open invoices awaiting payment"
            }
            icon={FileText}
            tooltip="Total value of invoices and receivables not yet settled."
          />
          <StatCard
            label="Lowest projected cash"
            value={forecast?.lowest ? inr(forecast.lowest.balance, currency) : "Needs starting cash"}
            hint={
              forecast?.lowest
                ? `${formatDate(forecast.lowest.date)} · ${activeHorizon}-day view`
                : "Confirm your cash on hand"
            }
            icon={TrendingDown}
            tone={
              forecast?.lowest && forecast.lowest.balance < forecast.threshold.value
                ? "critical"
                : "neutral"
            }
          />
          <StatCard
            label="Liquidity gap date"
            value={
              !forecast?.available
                ? "Not available"
                : forecast.gapDate
                  ? formatDate(forecast.gapDate)
                  : "None in horizon"
            }
            hint={
              forecast?.gapDate
                ? `${inr(forecast.shortfall ?? 0, currency)} below threshold`
                : "First day below your safe-cash threshold"
            }
            icon={ShieldAlert}
            tone={forecast?.gapDate ? "critical" : "positive"}
          />
        </section>
      )}

      <section className="mt-6 grid gap-4 xl:grid-cols-3">
        <h2 className="sr-only">Forecast and resilience</h2>
        <Card className="xl:col-span-2">
          <CardHeader>
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
              <div className="min-w-0">
                <CardTitle className="text-base">Projected cash position</CardTitle>
                <CardDescription className="mt-1">
                  {forecast
                    ? `Baseline projection against your safe-cash threshold of ${inr(forecast.threshold.value, currency)} (${forecast.threshold.source}).`
                    : "Baseline projection with inflows, outflows and safe-cash threshold."}
                </CardDescription>
              </div>
              <Tabs
                value={String(activeHorizon)}
                onValueChange={setHorizon}
                className="shrink-0"
              >
                <TabsList aria-label="Forecast horizon">
                  <TabsTrigger value="30">30d</TabsTrigger>
                  <TabsTrigger value="60">60d</TabsTrigger>
                  <TabsTrigger value="90">90d</TabsTrigger>
                </TabsList>
              </Tabs>
            </div>
          </CardHeader>
          <CardContent>
            {isPending ? (
              <Skeleton className="h-64 w-full rounded-xl" />
            ) : forecast?.available ? (
              <ForecastChart forecast={forecast} currency={currency} />
            ) : (
              <EmptyState
                title={hasData ? "Cash curve unavailable" : "No financial data yet"}
                description={
                  forecast?.reason ??
                  "Upload your financial data workbook and confirm your cash on hand to project the curve."
                }
                action={
                  <Button size="sm" variant="outline" asChild>
                    <Link to="/financial-data">Go to Financial Data</Link>
                  </Button>
                }
              />
            )}
            {forecast?.available ? (
              <div className="mt-3 flex flex-wrap gap-2">
                <Button variant="ghost" size="sm" asChild>
                  <Link to="/forecast">
                    Forecast detail <ArrowUpRight className="ml-1 size-4" />
                  </Link>
                </Button>
                <Button variant="ghost" size="sm" asChild>
                  <Link to="/options">
                    Compare options <ArrowUpRight className="ml-1 size-4" />
                  </Link>
                </Button>
                <Button variant="ghost" size="sm" asChild>
                  <Link to="/ask">
                    Ask CashTwin <ArrowUpRight className="ml-1 size-4" />
                  </Link>
                </Button>
              </div>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Resilience score</CardTitle>
            <CardDescription className="mt-1">
              A planning indicator — not a credit score or lending decision.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="flex items-baseline gap-2">
              <span className="numeric text-4xl font-semibold">
                {analysis?.resilience.score ?? "—"}
              </span>
              <span className="text-sm text-muted-foreground">/ 100</span>
            </div>
            <Progress value={analysis?.resilience.score ?? 0} aria-label="Resilience score" />
            <ul className="space-y-3">
              {(analysis?.resilience.factors ?? []).length > 0
                ? analysis!.resilience.factors.map((f) => (
                    <li key={f.key} className="flex items-center justify-between gap-3 text-sm">
                      <span className="min-w-0 truncate text-muted-foreground">{f.label}</span>
                      <span className="numeric shrink-0 text-muted-foreground">
                        {f.score === null ? "—" : Math.round(f.score)}
                      </span>
                    </li>
                  ))
                : ["Liquidity buffer", "Concentration", "Payment reliability", "Shock tolerance"].map(
                    (f) => (
                      <li key={f} className="flex items-center justify-between gap-3 text-sm">
                        <span className="min-w-0 truncate text-muted-foreground">{f}</span>
                        <span className="numeric shrink-0 text-muted-foreground">—</span>
                      </li>
                    ),
                  )}
            </ul>
            <Separator />
            <p className="text-xs text-muted-foreground">
              {analysis?.resilience.weightingNote ??
                "Every component of this score is explained in plain language once calculated."}
            </p>
            <Button variant="ghost" size="sm" className="w-full sm:w-auto" asChild>
              <Link to="/risk">
                Full breakdown <ArrowUpRight className="ml-1 size-4" />
              </Link>
            </Button>
          </CardContent>
        </Card>
      </section>

      <section className="mt-6 grid gap-4 xl:grid-cols-3">
        <h2 className="sr-only">Risk signals and recent activity</h2>
        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">Risk signals</CardTitle>
            <CardDescription className="mt-1">
              Detected by the digital twin from your confirmed financial data.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {[
              {
                title: "Customer concentration",
                detail:
                  analysis?.concentration.explanation ??
                  "Share of receivables held by the largest customers",
                level: analysis?.concentration.level ?? ("unknown" as Level),
              },
              {
                title: "Delayed payment risk",
                detail:
                  analysis?.delayedPayment.explanation ??
                  "Historic payment behaviour vs agreed terms",
                level: analysis?.delayedPayment.level ?? ("unknown" as Level),
              },
              {
                title: "Liquidity risk",
                detail:
                  analysis?.liquidity.explanation ??
                  "Projected cash against your safe-cash buffer",
                level: analysis?.liquidity.level ?? ("unknown" as Level),
              },
            ].map((r) => (
              <div
                key={r.title}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-xl border border-border bg-surface/60 px-4 py-3"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{r.title}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">{r.detail}</p>
                </div>
                <Badge variant={levelVariant(r.level)} className="shrink-0">
                  {levelLabel[r.level]}
                </Badge>
              </div>
            ))}
            <Button variant="ghost" size="sm" className="w-full sm:w-auto" asChild>
              <Link to="/risk">
                View risk detail <ArrowUpRight className="ml-1 size-4" />
              </Link>
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Recent financial activity</CardTitle>
            <CardDescription className="mt-1">
              Invoices, payments and expenses as they are imported.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {records.isPending && businessId ? (
              <Skeleton className="h-40 w-full rounded-xl" />
            ) : activity.length > 0 ? (
              <ul className="space-y-2.5">
                {activity.map((a) => (
                  <li
                    key={a.id}
                    className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b border-border pb-2.5 last:border-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{a.label}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {formatDate(a.date)} · {a.detail}
                      </p>
                    </div>
                    <span className="numeric shrink-0 text-sm">{inr(a.amount, currency)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState
                icon={Activity}
                title="No activity yet"
                description="Upload your financial data workbook to populate your ledger."
                action={
                  <Button size="sm" variant="outline" asChild>
                    <Link to="/financial-data">Go to Financial Data</Link>
                  </Button>
                }
              />
            )}
          </CardContent>
        </Card>
      </section>

      <section className="mt-6">
        <h2 className="sr-only">Next step</h2>
        <Card>
          <CardContent className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 p-5">
            <div className="min-w-0">
              <p className="font-display text-base font-semibold">Test a what-if scenario</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Simulate payment delays, revenue drops and expense shocks against your twin.
              </p>
            </div>
            <Button className="shrink-0" asChild>
              <Link to="/stress-lab">
                <FlaskConical className="mr-1.5 size-4" /> Stress Lab
              </Link>
            </Button>
          </CardContent>
        </Card>
      </section>
    </>
  );
}
