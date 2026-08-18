import { useEffect } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Sparkles, ShieldCheck, LineChart, FlaskConical, ArrowRight } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "CashTwin — MSME Cash-Flow Digital Twin" },
      {
        name: "description",
        content:
          "CashTwin turns consented MSME financial data into a cash-flow digital twin with forecasts, risk signals and stress simulation.",
      },
      { property: "og:title", content: "CashTwin — MSME Cash-Flow Digital Twin" },
      {
        property: "og:description",
        content:
          "Forecast liquidity, detect cash gaps and stress-test working capital for micro and small enterprises.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:url", content: "https://cashtwin.lovable.app/" },
    ],
    links: [{ rel: "canonical", href: "https://cashtwin.lovable.app/" }],
  }),
  component: LandingPage,
});

function LandingPage() {
  const navigate = useNavigate({ from: "/" });

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (data.user) navigate({ to: "/dashboard" });
    });
  }, [navigate]);

  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-border bg-background/85 backdrop-blur">
        <div className="mx-auto flex max-w-[1400px] items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="grid size-9 place-items-center rounded-xl bg-primary text-primary-foreground">
              <Sparkles className="size-4.5" aria-hidden="true" />
            </span>
            <span className="font-display text-base font-semibold">CashTwin</span>
          </div>
          <Button asChild>
            <Link to="/auth">
              Get started <ArrowRight className="ml-1 size-4" aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </header>

      <main className="flex-1">
        <section className="mx-auto max-w-[1400px] px-4 py-16 sm:px-6 sm:py-24 lg:py-32">
          <div className="max-w-3xl">
            <h1 className="font-display text-4xl font-semibold tracking-tight sm:text-5xl lg:text-6xl">
              A digital twin for MSME cash flow.
            </h1>
            <p className="mt-6 text-lg text-muted-foreground sm:text-xl">
              CashTwin turns consented financial data into a deterministic forecast, detects liquidity
              gaps, and lets you stress-test working capital before making a decision.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button size="lg" asChild>
                <Link to="/auth">Create account</Link>
              </Button>
              <Button size="lg" variant="outline" asChild>
                <Link to="/auth">Sign in</Link>
              </Button>
            </div>
            <p className="mt-4 text-xs text-muted-foreground">
              Planning tool only. CashTwin does not make lending or credit decisions.
            </p>
          </div>
        </section>

        <section className="border-t border-border bg-surface/40">
          <div className="mx-auto max-w-[1400px] px-4 py-16 sm:px-6">
            <h2 className="font-display text-2xl font-semibold tracking-tight">What CashTwin does</h2>
            <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Feature
                icon={ShieldCheck}
                title="Consent-based data"
                description="Import invoices, receivables, payables and expenses. Review and correct before they feed the twin."
              />
              <Feature
                icon={LineChart}
                title="60–90 day forecast"
                description="Projected cash position, inflows, outflows and the first date you may hit a liquidity gap."
              />
              <Feature
                icon={FlaskConical}
                title="Stress Lab"
                description="Simulate payment delays, revenue shocks and expense changes, then compare options side by side."
              />
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-border py-6 text-center text-sm text-muted-foreground">
        CashTwin prototype · SIH MVP
      </footer>
    </div>
  );
}

function Feature({
  icon: Icon,
  title,
  description,
}: {
  icon: React.ElementType;
  title: string;
  description: string;
}) {
  return (
    <div className="rounded-2xl border border-border bg-background p-5">
      <Icon className="size-6 text-primary" aria-hidden="true" />
      <h3 className="mt-4 font-display text-base font-semibold">{title}</h3>
      <p className="mt-2 text-sm text-muted-foreground">{description}</p>
    </div>
  );
}
