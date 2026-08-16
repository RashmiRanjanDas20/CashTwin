import { createFileRoute } from "@tanstack/react-router";

import { PageHeader } from "@/components/layout/PageHeader";
import { ChartPlaceholder } from "@/components/common/ChartPlaceholder";
import { PlaceholderPanel } from "@/components/common/PlaceholderPanel";
import { StatCard } from "@/components/common/StatCard";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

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
    ],
  }),
  component: Forecast,
});

function Forecast() {
  return (
    <>
      <PageHeader
        title="Forecast"
        description="Deterministic 60–90 day projection of your cash position, built from confirmed invoices, receivables, payables and recurring expenses."
      />

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Expected inflows" value="—" hint="Over the horizon" />
        <StatCard label="Expected outflows" value="—" hint="Over the horizon" />
        <StatCard label="Lowest projected cash" value="—" hint="Minimum balance" />
        <StatCard label="Liquidity gap" value="—" hint="First shortfall date" />
      </section>

      <Card className="mt-6">
        <CardHeader>
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
            <div className="min-w-0">
              <CardTitle className="text-base">Baseline projection</CardTitle>
              <CardDescription className="mt-1">
                Cash balance against your safe-cash threshold.
              </CardDescription>
            </div>
            <Tabs defaultValue="90" className="shrink-0">
              <TabsList aria-label="Forecast horizon">
                <TabsTrigger value="60">60d</TabsTrigger>
                <TabsTrigger value="90">90d</TabsTrigger>
              </TabsList>
            </Tabs>
          </div>
        </CardHeader>
        <CardContent>
          <ChartPlaceholder label="Projected cash balance" />
        </CardContent>
      </Card>

      <div className="mt-4">
        <PlaceholderPanel
          title="Forecast engine"
          description="Calculations are deterministic and independent of AI."
          points={[
            "Expected payment timing from payment history",
            "Daily projected balance and cash buffer",
            "Liquidity gap detection with dates",
            "Plain-language explanation of every figure",
          ]}
        />
      </div>
    </>
  );
}
