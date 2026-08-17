import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowDownRight, ArrowUpRight, ShieldAlert, TrendingDown } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/layout/PageHeader";
import { EmptyState } from "@/components/common/EmptyState";
import { StatCard } from "@/components/common/StatCard";
import { ForecastChart } from "@/components/twin/ForecastChart";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useActiveTwin } from "@/hooks/useActiveTwin";
import { formatDate, inr } from "@/lib/format";
import { analyzeForecastRisk } from "@/lib/twin/risk";
import { setSafeCashThreshold } from "@/lib/twin.functions";

export const Route = createFileRoute("/_authenticated/forecast")({
  head: () => ({
    meta: [
      { title: "Forecast — CashTwin" },
      {
        name: "description",
        content:
          "A 60–90 day deterministic cash-flow projection showing inflows, outflows, safe-cash threshold and liquidity gaps.",
      },
      { property: "og:title", content: "Forecast — CashTwin" },
      {
        property: "og:description",
        content: "See your projected cash position and where liquidity gaps appear.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Forecast,
});

function Forecast() {
  const queryClient = useQueryClient();
  const { twin, businessId, isPending, isError, demoMode } = useActiveTwin();
  const [horizon, setHorizon] = useState<"60" | "90">("90");
  const [thresholdDraft, setThresholdDraft] = useState("");

  const saveThreshold = useServerFn(setSafeCashThreshold);
  const thresholdMutation = useMutation({
    mutationFn: async (value: number | null) => {
      if (!businessId) throw new Error("Workspace not ready yet.");
      return saveThreshold({ data: { businessId, threshold: value } });
    },
    onSuccess: (state) => {
      queryClient.setQueryData(["digital-twin", businessId], state);
      setThresholdDraft("");
      toast.success("Safe-cash threshold saved.");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const analysis = useMemo(
    () => (twin ? analyzeForecastRisk(twin, Number(horizon)) : null),
    [twin, horizon],
  );

  const currency = twin?.currency ?? "INR";
  const forecast = analysis?.forecast;

  return (
    <>
      <PageHeader
        title="Forecast"
        description="Deterministic 60–90 day projection of your cash position, built from confirmed invoices, receivables, payables and recurring expenses."
      />

      {demoMode ? (
        <Badge variant="secondary" className="mb-4">
          Demo business
        </Badge>
      ) : null}

      {isPending ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-28 w-full rounded-xl" />
          ))}
        </div>
      ) : null}

      {isError ? (
        <Card>
          <CardContent className="p-5 text-sm text-destructive">
            The forecast could not be calculated for this workspace.
          </CardContent>
        </Card>
      ) : null}

      {!isPending && !businessId ? (
        <EmptyState
          title="No workspace yet"
          description="Import your financial data or load the demo business to see a forecast."
        />
      ) : null}

      {forecast && analysis ? (
        <>
          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Expected inflows"
              value={inr(forecast.expectedInflows, currency)}
              hint={`Over ${forecast.horizonDays} days`}
              icon={ArrowUpRight}
              tone="positive"
            />
            <StatCard
              label="Expected outflows"
              value={inr(forecast.expectedOutflows, currency)}
              hint={`Over ${forecast.horizonDays} days`}
              icon={ArrowDownRight}
              tone="warning"
            />
            <StatCard
              label="Lowest projected cash"
              value={forecast.lowest ? inr(forecast.lowest.balance, currency) : "Needs starting cash"}
              hint={forecast.lowest ? formatDate(forecast.lowest.date) : "Confirm your cash on hand"}
              icon={TrendingDown}
              tone={
                forecast.lowest && forecast.lowest.balance < forecast.threshold.value
                  ? "critical"
                  : "neutral"
              }
            />
            <StatCard
              label="Liquidity gap"
              value={
                !forecast.available
                  ? "Not available"
                  : forecast.gapDate
                    ? formatDate(forecast.gapDate)
                    : "None in horizon"
              }
              hint={
                forecast.gapDate
                  ? `${inr(forecast.shortfall ?? 0, currency)} below threshold`
                  : "Against your safe-cash threshold"
              }
              icon={ShieldAlert}
              tone={forecast.gapDate ? "critical" : "positive"}
            />
          </section>

          {!forecast.available ? (
            <Alert className="mt-4">
              <AlertTitle>Cash curve unavailable</AlertTitle>
              <AlertDescription>{forecast.reason}</AlertDescription>
            </Alert>
          ) : null}

          <Card className="mt-6">
            <CardHeader>
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
                <div className="min-w-0">
                  <CardTitle className="text-base">Baseline projection</CardTitle>
                  <CardDescription className="mt-1">
                    Cash balance against your safe-cash threshold of{" "}
                    {inr(forecast.threshold.value, currency)} ({forecast.threshold.source}).
                  </CardDescription>
                </div>
                <Tabs
                  value={horizon}
                  onValueChange={(v) => setHorizon(v as "60" | "90")}
                  className="shrink-0"
                >
                  <TabsList aria-label="Forecast horizon">
                    <TabsTrigger value="60">60d</TabsTrigger>
                    <TabsTrigger value="90">90d</TabsTrigger>
                  </TabsList>
                </Tabs>
              </div>
            </CardHeader>
            <CardContent>
              {forecast.available ? (
                <ForecastChart forecast={forecast} currency={currency} />
              ) : (
                <p className="py-10 text-center text-sm text-muted-foreground">
                  Enter your confirmed cash on hand on Financial Data to project the cash curve.
                </p>
              )}
              <p className="mt-3 text-xs text-muted-foreground">
                {analysis.liquidity.explanation}
              </p>
            </CardContent>
          </Card>

          <Card className="mt-4">
            <CardHeader>
              <CardTitle className="text-base">Safe-cash threshold</CardTitle>
              <CardDescription className="mt-1">
                {forecast.threshold.explanation} Liquidity gaps are detected wherever projected cash
                falls below this line.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form
                className="flex flex-col gap-3 sm:flex-row sm:items-end"
                onSubmit={(e) => {
                  e.preventDefault();
                  const value = Number(thresholdDraft.replace(/[,\s₹]/g, ""));
                  if (!thresholdDraft.trim() || Number.isNaN(value) || value < 0) {
                    toast.error("Enter a valid amount.");
                    return;
                  }
                  thresholdMutation.mutate(value);
                }}
              >
                <div className="min-w-0 flex-1">
                  <Label htmlFor="safe-cash">Minimum safe cash (₹)</Label>
                  <Input
                    id="safe-cash"
                    inputMode="decimal"
                    className="mt-1.5"
                    placeholder={String(forecast.threshold.value)}
                    value={thresholdDraft}
                    onChange={(e) => setThresholdDraft(e.target.value)}
                  />
                </div>
                <div className="flex gap-2">
                  <Button type="submit" disabled={thresholdMutation.isPending}>
                    Save threshold
                  </Button>
                  {forecast.threshold.source === "configured" ? (
                    <Button
                      type="button"
                      variant="outline"
                      disabled={thresholdMutation.isPending}
                      onClick={() => thresholdMutation.mutate(null)}
                    >
                      Reset to default
                    </Button>
                  ) : null}
                </div>
              </form>
            </CardContent>
          </Card>

          {analysis.dataQuality.flags.length > 0 ? (
            <Card className="mt-4">
              <CardHeader>
                <CardTitle className="text-base">Data completeness</CardTitle>
                <CardDescription className="mt-1">
                  CashTwin never fills these gaps with estimates.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ul className="space-y-2 text-sm text-muted-foreground">
                  {analysis.dataQuality.flags.map((flag) => (
                    <li key={flag.code}>
                      {flag.message}
                      {flag.count ? ` (${flag.count})` : ""}
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          ) : null}
        </>
      ) : null}
    </>
  );
}
