import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Activity, AlertTriangle, ArrowDownRight, ArrowUpRight, Info, Wallet } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { StatCard } from "@/components/common/StatCard";
import { getDigitalTwin, setOpeningCash } from "@/lib/twin.functions";
import { requireAccessToken } from "@/lib/supabase-session";

function inr(value: number, currency = "INR") {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(value);
}

function formatDate(value: string | null) {
  if (!value) return "—";
  return new Date(`${value}T00:00:00.000Z`).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

/**
 * Minimal C4 exposure of the deterministic digital twin. Read-only apart from
 * the confirmed starting cash balance, which is a required engine input.
 */
export function FinancialStatePanel({
  businessId,
  workspaceLabel,
}: {
  businessId: string | null;
  workspaceLabel: string;
}) {
  const queryClient = useQueryClient();
  const fetchTwin = useServerFn(getDigitalTwin);
  const saveCash = useServerFn(setOpeningCash);
  const [cashDraft, setCashDraft] = useState("");

  const twinQuery = useQuery({
    queryKey: ["digital-twin", businessId],
    queryFn: async () => {
      if (!businessId) throw new Error("Workspace not ready yet.");
      await requireAccessToken();
      return fetchTwin({ data: { businessId, horizonDays: 90 } });
    },
    enabled: !!businessId,
    retry: 2,
    retryDelay: (attempt: number) => Math.min(1_000 * 2 ** attempt, 4_000),
  });

  // Never render a state computed for a workspace we have already left.
  const twin = twinQuery.data?.businessId === businessId ? twinQuery.data : undefined;

  const saveCashMutation = useMutation({
    mutationFn: async (value: number | null) => {
      if (!businessId) throw new Error("Workspace not ready yet.");
      return saveCash({ data: { businessId, openingCash: value, openingCashDate: null } });
    },
    onSuccess: (state) => {
      queryClient.setQueryData(["digital-twin", businessId], state);
      setCashDraft("");
      toast.success("Starting cash balance saved.");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const currency = twin?.currency ?? "INR";
  const cash = twin?.startingCash;

  return (
    <section aria-label="Financial state" className="mt-8 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">Financial state (digital twin)</h2>
          <p className="text-sm text-muted-foreground">
            Deterministic calculation from confirmed {workspaceLabel} data — 90-day horizon.
          </p>
        </div>
        {twin ? (
          <Badge variant="secondary" className="shrink-0">
            As of {formatDate(twin.asOf)}
          </Badge>
        ) : null}
      </div>

      {twinQuery.isPending && businessId ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-28 w-full rounded-xl" />
          ))}
        </div>
      ) : null}

      {twinQuery.isError ? (
        <Card>
          <CardContent className="p-5 text-sm text-destructive">
            The digital twin could not be calculated for this workspace.
          </CardContent>
        </Card>
      ) : null}

      {twin ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Starting cash"
              value={cash?.available ? inr(cash.value, currency) : "Not available"}
              hint={
                cash?.available
                  ? `Confirmed balance${twin.startingCashDate ? ` as of ${formatDate(twin.startingCashDate)}` : ""}`
                  : "Required for the cash-position projection"
              }
              icon={Wallet}
              tone={cash?.available ? "neutral" : "warning"}
              tooltip="CashTwin never invents a balance. Enter your confirmed cash on hand to enable cash-position projections."
            />
            <StatCard
              label="Outstanding receivables"
              value={inr(twin.receivables.outstandingTotal, currency)}
              hint={`${twin.receivables.outstandingCount} open item(s) · ${inr(twin.receivables.overdueTotal, currency)} overdue`}
              icon={ArrowUpRight}
            />
            <StatCard
              label="Expected inflows (90d)"
              value={inr(twin.inflows.expectedTotal, currency)}
              hint={`${twin.inflows.count} scheduled receipt(s)`}
              icon={ArrowUpRight}
              tone="positive"
            />
            <StatCard
              label="Expected outflows (90d)"
              value={inr(twin.outflows.expectedTotal, currency)}
              hint={`${inr(twin.outflows.recurringMonthly, currency)} recurring / month`}
              icon={ArrowDownRight}
              tone="warning"
            />
          </div>

          <div className="grid gap-4 xl:grid-cols-3">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Net projected movement</CardTitle>
                <CardDescription className="mt-1">
                  Expected inflows minus expected outflows over 90 days.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <p
                  className={`numeric text-3xl font-semibold ${twin.netMovement < 0 ? "text-destructive" : "text-success"}`}
                >
                  {inr(twin.netMovement, currency)}
                </p>
                <dl className="space-y-1.5 text-sm">
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-muted-foreground">Projected closing cash</dt>
                    <dd className="numeric">
                      {twin.projectedClosingBalance === null
                        ? "Needs starting cash"
                        : inr(twin.projectedClosingBalance, currency)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-muted-foreground">Lowest projected cash</dt>
                    <dd className="numeric">
                      {twin.lowestProjectedCash
                        ? `${inr(twin.lowestProjectedCash.balance, currency)} · ${formatDate(twin.lowestProjectedCash.date)}`
                        : "Needs starting cash"}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-muted-foreground">Horizon</dt>
                    <dd className="numeric">
                      {formatDate(twin.asOf)} → {formatDate(twin.horizonEnd)}
                    </dd>
                  </div>
                </dl>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Payment behaviour</CardTitle>
                <CardDescription className="mt-1">
                  Deterministic metrics from actual payment history.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                {twin.paymentBehaviour.sufficientData ? (
                  <dl className="space-y-1.5">
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-muted-foreground">Average delay</dt>
                      <dd className="numeric">
                        {twin.paymentBehaviour.averageDelayDays} days
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-muted-foreground">Median delay</dt>
                      <dd className="numeric">{twin.paymentBehaviour.medianDelayDays} days</dd>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-muted-foreground">On time / late</dt>
                      <dd className="numeric">
                        {twin.paymentBehaviour.onTimeCount} / {twin.paymentBehaviour.lateCount}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-muted-foreground">Samples used</dt>
                      <dd className="numeric">{twin.paymentBehaviour.sampleCount}</dd>
                    </div>
                  </dl>
                ) : (
                  <p className="flex items-start gap-2 text-muted-foreground">
                    <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
                    Insufficient payment history ({twin.paymentBehaviour.sampleCount} comparable
                    payment(s)) — timing metrics are not calculated.
                  </p>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Data completeness</CardTitle>
                <CardDescription className="mt-1">
                  What the engine could and could not use.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                {twin.dataQuality.flags.length === 0 ? (
                  <p className="text-muted-foreground">
                    All required inputs are present for this workspace.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {twin.dataQuality.flags.map((flag) => (
                      <li key={flag.code} className="flex items-start gap-2">
                        <AlertTriangle
                          className={`mt-0.5 size-4 shrink-0 ${flag.severity === "critical" ? "text-destructive" : "text-warning"}`}
                          aria-hidden
                        />
                        <span className="text-muted-foreground">
                          {flag.message}
                          {flag.count ? ` (${flag.count})` : ""}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Starting cash balance</CardTitle>
              <CardDescription className="mt-1">
                CashTwin does not estimate your cash on hand. Enter the confirmed balance to enable
                cash-position projections for this workspace.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form
                className="flex flex-col gap-3 sm:flex-row sm:items-end"
                onSubmit={(e) => {
                  e.preventDefault();
                  const value = Number(cashDraft.replace(/[,\s₹]/g, ""));
                  if (!cashDraft.trim() || Number.isNaN(value)) {
                    toast.error("Enter a valid amount.");
                    return;
                  }
                  saveCashMutation.mutate(value);
                }}
              >
                <div className="min-w-0 flex-1">
                  <Label htmlFor="opening-cash">Confirmed cash on hand (₹)</Label>
                  <Input
                    id="opening-cash"
                    inputMode="decimal"
                    className="mt-1.5"
                    placeholder={cash?.available ? String(cash.value) : "e.g. 840000"}
                    value={cashDraft}
                    onChange={(e) => setCashDraft(e.target.value)}
                  />
                </div>
                <div className="flex gap-2">
                  <Button type="submit" disabled={saveCashMutation.isPending}>
                    Save balance
                  </Button>
                  {cash?.available ? (
                    <Button
                      type="button"
                      variant="outline"
                      disabled={saveCashMutation.isPending}
                      onClick={() => saveCashMutation.mutate(null)}
                    >
                      Clear
                    </Button>
                  ) : null}
                </div>
              </form>
            </CardContent>
          </Card>

          {twin.receivables.byCustomer.length > 0 ? (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Receivables by customer</CardTitle>
                <CardDescription className="mt-1">
                  Open amounts calculated from confirmed invoices and receivables.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[420px] text-sm">
                    <thead>
                      <tr className="border-b text-left text-muted-foreground">
                        <th className="px-5 py-2.5 font-medium">Customer</th>
                        <th className="px-5 py-2.5 text-right font-medium">Open items</th>
                        <th className="px-5 py-2.5 text-right font-medium">Outstanding</th>
                      </tr>
                    </thead>
                    <tbody>
                      {twin.receivables.byCustomer.slice(0, 8).map((row) => (
                        <tr key={row.customerId ?? "unlinked"} className="border-b last:border-0">
                          <td className="px-5 py-2.5">{row.customerName}</td>
                          <td className="numeric px-5 py-2.5 text-right">{row.count}</td>
                          <td className="numeric px-5 py-2.5 text-right">
                            {inr(row.amount, currency)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardContent className="flex items-center gap-2 p-5 text-sm text-muted-foreground">
                <Activity className="size-4" aria-hidden />
                No open receivables in this workspace yet.
              </CardContent>
            </Card>
          )}
        </>
      ) : null}
    </section>
  );
}
