import { createFileRoute } from "@tanstack/react-router";

import { PageHeader } from "@/components/layout/PageHeader";
import { ChartPlaceholder } from "@/components/common/ChartPlaceholder";
import { StatCard } from "@/components/common/StatCard";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Slider } from "@/components/ui/slider";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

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
    ],
  }),
  component: StressLab,
});

const controls = [
  {
    id: "payment-delay",
    label: "Customer payment delay",
    unit: "days",
    min: 0,
    max: 60,
    step: 1,
    value: 0,
  },
  { id: "revenue-shock", label: "Revenue shock", unit: "%", min: -30, max: 20, step: 1, value: 0 },
  { id: "expense-shock", label: "Expense shock", unit: "%", min: -20, max: 20, step: 1, value: 0 },
];

function StressLab() {
  return (
    <>
      <PageHeader
        title="Stress Lab"
        description="Move the assumptions and the digital twin recalculates. Controls are laid out here; live recalculation arrives with the financial engine."
        actions={
          <Button variant="outline" size="sm" disabled>
            Reset scenario
          </Button>
        }
      />

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-1">
          <CardHeader>
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
              <div className="min-w-0">
                <CardTitle className="text-base">Scenario controls</CardTitle>
                <CardDescription className="mt-1">Adjust assumptions to stress-test.</CardDescription>
              </div>
              <Badge variant="outline" className="shrink-0">
                Preview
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
                  <span className="numeric shrink-0 text-sm text-muted-foreground">
                    {c.value}
                    {c.unit === "%" ? "%" : ` ${c.unit}`}
                  </span>
                </div>
                <Slider
                  id={c.id}
                  aria-label={c.label}
                  defaultValue={[c.value]}
                  min={c.min}
                  max={c.max}
                  step={c.step}
                  disabled
                />
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span className="numeric">{c.min}</span>
                  <span className="numeric">{c.max}</span>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <div className="grid gap-4 xl:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Baseline vs stressed projection</CardTitle>
              <CardDescription className="mt-1">
                Both curves plot against your safe-cash threshold.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ChartPlaceholder label="Baseline vs stressed cash" />
            </CardContent>
          </Card>

          <section className="grid gap-4 sm:grid-cols-3">
            <StatCard label="Minimum cash" value="—" hint="Under this scenario" />
            <StatCard label="Liquidity gap date" value="—" hint="Under this scenario" />
            <StatCard label="Resilience score" value="—" hint="Scenario impact" />
          </section>
        </div>
      </div>
    </>
  );
}
