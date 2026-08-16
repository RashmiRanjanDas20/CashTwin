import { createFileRoute } from "@tanstack/react-router";
import { Upload, FileSpreadsheet } from "lucide-react";

import { PageHeader } from "@/components/layout/PageHeader";
import { PlaceholderPanel } from "@/components/common/PlaceholderPanel";
import { EmptyState } from "@/components/common/EmptyState";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/_authenticated/financial-data")({
  head: () => ({
    meta: [
      { title: "Financial Data — CashTwin" },
      {
        name: "description",
        content:
          "Import, review and correct invoices, receivables, payables, expenses and payment history before they feed the digital twin.",
      },
      { property: "og:title", content: "Financial Data — CashTwin" },
      {
        property: "og:description",
        content: "Import, review and correct your financial records with full consent and control.",
      },
    ],
  }),
  component: FinancialData,
});

const tabs = [
  { value: "invoices", label: "Invoices" },
  { value: "receivables", label: "Receivables" },
  { value: "payables", label: "Payables" },
  { value: "expenses", label: "Recurring expenses" },
  { value: "payments", label: "Payment history" },
];

function FinancialData() {
  return (
    <>
      <PageHeader
        title="Financial Data"
        description="Import → parse → review → correct → confirm. Nothing reaches the digital twin until you approve it."
        actions={
          <Button size="sm">
            <Upload className="mr-1.5 size-4" /> Import CSV
          </Button>
        }
      />

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">Records</CardTitle>
            <CardDescription className="mt-1">
              Review imported records and correct anything that looks wrong.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Tabs defaultValue="invoices">
              <div className="overflow-x-auto pb-1">
                <TabsList aria-label="Record type">
                  {tabs.map((t) => (
                    <TabsTrigger key={t.value} value={t.value}>
                      {t.label}
                    </TabsTrigger>
                  ))}
                </TabsList>
              </div>
              {tabs.map((t) => (
                <TabsContent key={t.value} value={t.value} className="mt-4">
                  <EmptyState
                    icon={FileSpreadsheet}
                    title={`No ${t.label.toLowerCase()} yet`}
                    description="Upload a CSV or load the demo business to see records here."
                  />
                </TabsContent>
              ))}
            </Tabs>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Business basics</CardTitle>
            <CardDescription className="mt-1">
              Starting values used by the forecast engine.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="opening-cash">Opening cash balance (₹)</Label>
              <Input id="opening-cash" inputMode="numeric" placeholder="0" disabled />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="safe-cash">Safe-cash threshold (₹)</Label>
              <Input id="safe-cash" inputMode="numeric" placeholder="0" disabled />
            </div>
            <p className="text-xs text-muted-foreground">
              Editable once data import is implemented in the next checkpoint.
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="mt-4">
        <PlaceholderPanel
          title="Import & review workflow"
          description="The full pipeline arrives with the data layer checkpoint."
          points={[
            "CSV parsing with column mapping",
            "Validation and duplicate detection",
            "Inline correction of parsed rows",
            "Confirmation step before the twin recalculates",
          ]}
        />
      </div>
    </>
  );
}
