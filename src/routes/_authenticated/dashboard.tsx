import { createFileRoute } from "@tanstack/react-router";
import { Link } from "@tanstack/react-router";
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
import { ChartPlaceholder } from "@/components/common/ChartPlaceholder";
import { EmptyState } from "@/components/common/EmptyState";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Separator } from "@/components/ui/separator";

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
    ],
  }),
  component: Dashboard,
});

const riskSignals = [
  {
    title: "Customer concentration",
    detail: "Share of receivables held by the largest customers",
    state: "Pending data",
  },
  {
    title: "Delayed payment risk",
    detail: "Historic payment behaviour vs agreed terms",
    state: "Pending data",
  },
  {
    title: "Liquidity risk",
    detail: "Projected cash against your safe-cash buffer",
    state: "Pending data",
  },
];

function Dashboard() {
  return (
    <>
      <PageHeader
        title="Dashboard"
        description="A single view of your cash position, upcoming obligations and resilience. Values populate once a business is loaded and the digital twin runs."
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

      <section aria-label="Key figures" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Current cash"
          value="—"
          hint="Opening balance from imported data"
          icon={Wallet}
          tooltip="Populated from your confirmed opening cash balance."
        />
        <StatCard
          label="Receivables outstanding"
          value="—"
          hint="Open invoices awaiting payment"
          icon={FileText}
          tooltip="Total value of invoices not yet marked as paid."
        />
        <StatCard
          label="Lowest projected cash"
          value="—"
          hint="Across the forecast horizon"
          icon={TrendingDown}
          tooltip="Calculated by the deterministic forecast engine."
        />
        <StatCard
          label="Liquidity gap date"
          value="—"
          hint="First day below your safe-cash threshold"
          icon={ShieldAlert}
          tooltip="Shown when the projection dips below the safe-cash buffer."
        />
      </section>

      <section className="mt-6 grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
              <div className="min-w-0">
                <CardTitle className="text-base">Projected cash position</CardTitle>
                <CardDescription className="mt-1">
                  Baseline projection with inflows, outflows and safe-cash threshold.
                </CardDescription>
              </div>
              <Tabs defaultValue="90" className="shrink-0">
                <TabsList aria-label="Forecast horizon">
                  <TabsTrigger value="30">30d</TabsTrigger>
                  <TabsTrigger value="60">60d</TabsTrigger>
                  <TabsTrigger value="90">90d</TabsTrigger>
                </TabsList>
              </Tabs>
            </div>
          </CardHeader>
          <CardContent>
            <ChartPlaceholder
              label="Forecast chart"
              note="Renders once the deterministic engine is connected."
            />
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
              <span className="numeric text-4xl font-semibold">—</span>
              <span className="text-sm text-muted-foreground">/ 100</span>
            </div>
            <Progress value={0} aria-label="Resilience score" />
            <ul className="space-y-3">
              {["Liquidity buffer", "Concentration", "Payment reliability", "Shock tolerance"].map(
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
              Every component of this score will be explained in plain language once calculated.
            </p>
          </CardContent>
        </Card>
      </section>

      <section className="mt-6 grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">Risk signals</CardTitle>
            <CardDescription className="mt-1">
              Detected by the digital twin from your confirmed financial data.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {riskSignals.map((r) => (
              <div
                key={r.title}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-xl border border-border bg-surface/60 px-4 py-3"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{r.title}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">{r.detail}</p>
                </div>
                <Badge variant="secondary" className="shrink-0">
                  {r.state}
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
          </CardContent>
        </Card>
      </section>

      <section className="mt-6">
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
