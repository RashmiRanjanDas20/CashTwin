import { createFileRoute } from "@tanstack/react-router";

import { PageHeader } from "@/components/layout/PageHeader";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({
    meta: [
      { title: "Settings — CashTwin" },
      {
        name: "description",
        content:
          "Manage your business profile, data consent and forecasting preferences in CashTwin.",
      },
      { property: "og:title", content: "Settings — CashTwin" },
      {
        property: "og:description",
        content: "Business profile, consent controls and forecasting preferences.",
      },
    ],
  }),
  component: Settings,
});

const consents = [
  { id: "consent-invoices", label: "Invoices & receivables", hint: "Required for forecasting" },
  { id: "consent-expenses", label: "Payables & recurring expenses", hint: "Required for outflows" },
  { id: "consent-payments", label: "Payment history", hint: "Improves timing estimates" },
];

function Settings() {
  return (
    <>
      <PageHeader
        title="Settings"
        description="Your business profile and what data CashTwin is allowed to use."
      />

      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Business profile</CardTitle>
            <CardDescription className="mt-1">Used across reports and exports.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="business-name">Business name</Label>
              <Input id="business-name" placeholder="Your business" disabled />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="currency">Currency</Label>
                <Input id="currency" defaultValue="INR (₹)" disabled />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="horizon">Forecast horizon</Label>
                <Input id="horizon" defaultValue="90 days" disabled />
              </div>
            </div>
            <Separator />
            <Button size="sm" disabled>
              Save changes
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Data consent</CardTitle>
            <CardDescription className="mt-1">
              CashTwin only uses data you explicitly allow.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {consents.map((c) => (
              <div
                key={c.id}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 rounded-xl border border-border bg-surface/60 px-4 py-3"
              >
                <div className="min-w-0">
                  <Label htmlFor={c.id} className="truncate">
                    {c.label}
                  </Label>
                  <p className="mt-0.5 text-xs text-muted-foreground">{c.hint}</p>
                </div>
                <Switch id={c.id} disabled className="shrink-0" />
              </div>
            ))}
            <p className="text-xs text-muted-foreground">
              Consent controls become active once the secure data layer is connected.
            </p>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
