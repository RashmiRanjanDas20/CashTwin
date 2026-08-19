import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";

import { PageHeader } from "@/components/layout/PageHeader";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useActiveTwin } from "@/hooks/useActiveTwin";
import { getBusinessProfile, saveBusinessProfile } from "@/lib/profile.functions";
import { requireAccessToken } from "@/lib/supabase-session";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({
    meta: [
      { title: "Settings — CashTwin" },
      {
        name: "description",
        content: "Manage your business profile, currency and forecast horizon in CashTwin.",
      },
      { property: "og:title", content: "Settings — CashTwin" },
      {
        property: "og:description",
        content: "Business profile, currency and forecast horizon preferences.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Settings,
});

function Settings() {
  const queryClient = useQueryClient();
  const { businessId } = useActiveTwin();
  const fetchProfile = useServerFn(getBusinessProfile);
  const persistProfile = useServerFn(saveBusinessProfile);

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

  const [name, setName] = useState("");
  const [currency, setCurrency] = useState("INR");
  const [horizon, setHorizon] = useState("90");

  useEffect(() => {
    if (!profile.data) return;
    setName(profile.data.name);
    setCurrency(profile.data.currency);
    setHorizon(String(profile.data.forecastHorizonDays));
  }, [profile.data]);

  const save = useMutation({
    mutationFn: async () => {
      if (!businessId) throw new Error("Workspace not ready yet.");
      const trimmed = name.trim();
      if (trimmed.length < 2) throw new Error("Business name must be at least 2 characters.");
      return persistProfile({
        data: {
          businessId,
          name: trimmed,
          currency: currency as "INR",
          forecastHorizonDays: Number(horizon) as 30 | 60 | 90,
        },
      });
    },
    onSuccess: (saved) => {
      queryClient.setQueryData(["business-profile", businessId], saved);
      queryClient.invalidateQueries({ queryKey: ["workspace"] });
      toast.success("Settings saved.");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const loading = !!businessId && profile.isPending;

  return (
    <>
      <PageHeader
        title="Settings"
        description="Your business profile and how CashTwin presents your forecast."
      />

      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Business profile</CardTitle>
            <CardDescription className="mt-1">
              Used across CashTwin reports, the dashboard and exports.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {loading ? (
              <Skeleton className="h-40 w-full rounded-xl" />
            ) : (
              <>
                <div className="space-y-1.5">
                  <Label htmlFor="business-name">Business name</Label>
                  <Input
                    id="business-name"
                    value={name}
                    placeholder="Your business"
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="currency">Currency</Label>
                    <Select value={currency} onValueChange={setCurrency}>
                      <SelectTrigger id="currency">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="INR">INR (₹)</SelectItem>
                      </SelectContent>
                    </Select>
                    <p className="text-xs text-muted-foreground">
                      Display formatting only — CashTwin never converts stored amounts.
                    </p>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="horizon">Forecast horizon</Label>
                    <Select value={horizon} onValueChange={setHorizon}>
                      <SelectTrigger id="horizon">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="30">30 days</SelectItem>
                        <SelectItem value="60">60 days</SelectItem>
                        <SelectItem value="90">90 days</SelectItem>
                      </SelectContent>
                    </Select>
                    <p className="text-xs text-muted-foreground">
                      Default view on the dashboard. The digital twin still models 90 days.
                    </p>
                  </div>
                </div>
                <Separator />
                <Button size="sm" disabled={!businessId || save.isPending} onClick={() => save.mutate()}>
                  {save.isPending ? "Saving…" : "Save changes"}
                </Button>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
