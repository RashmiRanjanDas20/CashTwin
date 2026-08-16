import { createFileRoute } from "@tanstack/react-router";
import { Users, Clock, Droplets } from "lucide-react";

import { PageHeader } from "@/components/layout/PageHeader";
import { PlaceholderPanel } from "@/components/common/PlaceholderPanel";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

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
    ],
  }),
  component: Risk,
});

const risks = [
  {
    icon: Users,
    title: "Concentration risk",
    description: "How much of your receivables depend on a small number of customers.",
  },
  {
    icon: Clock,
    title: "Delayed-payment risk",
    description: "How reliably customers pay relative to agreed invoice terms.",
  },
  {
    icon: Droplets,
    title: "Liquidity risk",
    description: "How close your projected cash comes to the safe-cash threshold.",
  },
];

function Risk() {
  return (
    <>
      <PageHeader
        title="Risk"
        description="Risk signals derived from your confirmed data — each one explained so you can act on it."
      />

      <Alert className="mb-6">
        <AlertTitle>Planning insight, not a credit assessment</AlertTitle>
        <AlertDescription>
          CashTwin never makes lending or credit approval decisions.
        </AlertDescription>
      </Alert>

      <section className="grid gap-4 lg:grid-cols-3">
        {risks.map((r) => (
          <Card key={r.title}>
            <CardHeader>
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
                <div className="min-w-0">
                  <span className="mb-2 grid size-9 place-items-center rounded-lg bg-muted text-muted-foreground">
                    <r.icon className="size-4" aria-hidden />
                  </span>
                  <CardTitle className="text-base">{r.title}</CardTitle>
                  <CardDescription className="mt-1">{r.description}</CardDescription>
                </div>
                <Badge variant="secondary" className="shrink-0">
                  Pending data
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-2">
              <Progress value={0} aria-label={`${r.title} level`} />
              <p className="text-xs text-muted-foreground">
                Scored once the digital twin runs on confirmed records.
              </p>
            </CardContent>
          </Card>
        ))}
      </section>

      <div className="mt-4">
        <PlaceholderPanel
          title="Risk detail"
          description="Per-customer breakdowns and evidence arrive with the risk engine."
          points={[
            "Top customers by share of receivables",
            "Average days-late per customer",
            "Days below safe-cash across the horizon",
            "Evidence behind every risk rating",
          ]}
        />
      </div>
    </>
  );
}
