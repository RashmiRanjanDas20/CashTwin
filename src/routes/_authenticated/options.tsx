import { createFileRoute } from "@tanstack/react-router";

import { PageHeader } from "@/components/layout/PageHeader";
import { PlaceholderPanel } from "@/components/common/PlaceholderPanel";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Separator } from "@/components/ui/separator";

export const Route = createFileRoute("/_authenticated/options")({
  head: () => ({
    meta: [
      { title: "Options — CashTwin" },
      {
        name: "description",
        content:
          "Compare non-debt actions, invoice finance and working-capital options with estimated costs, trade-offs and assumptions.",
      },
      { property: "og:title", content: "Options — CashTwin" },
      {
        property: "og:description",
        content: "Compare financial options by cost, liquidity improvement and trade-offs.",
      },
    ],
  }),
  component: Options,
});

const groups = [
  {
    kind: "Non-debt",
    items: ["Supplier-term negotiation", "Expense reduction", "Receivable acceleration"],
  },
  { kind: "Invoice finance", items: ["Invoice discounting / factoring scenario"] },
  { kind: "Working capital", items: ["Short-term working-capital scenario"] },
];

function Options() {
  return (
    <>
      <PageHeader
        title="Options & Resilience"
        description="Side-by-side comparison of ways to close a projected liquidity gap, with estimated cost and trade-offs for each."
      />

      <Alert className="mb-6">
        <AlertTitle>No lending decisions</AlertTitle>
        <AlertDescription>
          These are illustrative scenarios for planning. CashTwin never approves or rejects credit.
        </AlertDescription>
      </Alert>

      <section className="grid gap-4 lg:grid-cols-3">
        {groups.map((g) => (
          <Card key={g.kind}>
            <CardHeader>
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
                <div className="min-w-0">
                  <CardTitle className="text-base">{g.kind}</CardTitle>
                  <CardDescription className="mt-1">Scenario family</CardDescription>
                </div>
                <Badge variant="secondary" className="shrink-0">
                  {g.items.length}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              {g.items.map((item) => (
                <div key={item} className="rounded-xl border border-border bg-surface/60 p-3">
                  <p className="text-sm font-medium">{item}</p>
                  <Separator className="my-2.5" />
                  <dl className="grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <dt className="text-muted-foreground">Estimated cost</dt>
                      <dd className="numeric mt-0.5">—</dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Gap reduction</dt>
                      <dd className="numeric mt-0.5">—</dd>
                    </div>
                  </dl>
                </div>
              ))}
            </CardContent>
          </Card>
        ))}
      </section>

      <div className="mt-4">
        <PlaceholderPanel
          title="Recommendation engine"
          description="Explainable comparison arrives after the financial engine checkpoint."
          points={[
            "Cost and liquidity improvement per option",
            "Trade-offs and stated assumptions",
            "Ranked, explainable recommendation",
            "Impact on the resilience indicator",
          ]}
        />
      </div>
    </>
  );
}
