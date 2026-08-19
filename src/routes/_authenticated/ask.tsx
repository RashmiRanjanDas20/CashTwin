import { useEffect, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Send, MessageSquareText, Sparkles, AlertCircle, Loader2, Trash2 } from "lucide-react";

import { PageHeader } from "@/components/layout/PageHeader";
import { EmptyState } from "@/components/common/EmptyState";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { MarkdownText } from "@/components/common/MarkdownText";
import { useActiveTwin } from "@/hooks/useActiveTwin";
import { askCashTwin } from "@/lib/ask.functions";
import {
  clearAskConversation,
  isStressScenarioActive,
  readAskConversation,
  readContextChoice,
  readStressScenario,
  saveAskConversation,
  saveContextChoice,
} from "@/lib/twin/stress-store";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { RESILIENCE_DISCLAIMER } from "@/lib/twin/risk";

export const Route = createFileRoute("/_authenticated/ask")({
  head: () => ({
    meta: [
      { title: "Ask CashTwin — CashTwin" },
      {
        name: "description",
        content:
          "Ask plain-language questions about your cash position and get answers grounded in your own calculated results.",
      },
      { property: "og:title", content: "Ask CashTwin" },
      {
        property: "og:description",
        content: "Plain-language answers grounded in verified cash-flow calculations.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Ask,
});

const suggestions = [
  "Why is my liquidity risk high?",
  "When is my cash position expected to become dangerous?",
  "Which factor is causing the biggest cash-flow problem?",
  "Why did my resilience indicator change?",
  "Which decision option improves liquidity the most?",
  "Explain my current financial situation in simple terms.",
];

type Turn = { question: string; answer: string; usedStressScenario: boolean };

function Ask() {
  const { businessId, isPending } = useActiveTwin();
  const ask = useServerFn(askCashTwin);
  const [question, setQuestion] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const [useStress, setUseStress] = useState(false);

  // The active Stress Lab scenario, read (never written) from existing state.
  const stressScenario = businessId ? readStressScenario(businessId) : null;
  const hasStress = isStressScenarioActive(stressScenario);

  // Restore the active conversation for this session (navigation + refresh).
  useEffect(() => {
    if (!businessId || hydrated) return;
    setTurns(readAskConversation(businessId));
    setHydrated(true);
  }, [businessId, hydrated]);

  // Restore this feature's own context choice (Ask CashTwin only).
  useEffect(() => {
    setUseStress(hasStress && readContextChoice(businessId, "ask"));
  }, [businessId, hasStress]);

  const toggleContext = () => {
    setUseStress((v) => {
      const next = !v;
      saveContextChoice(businessId, "ask", next);
      return next;
    });
  };

  useEffect(() => {
    if (!hydrated) return;
    saveAskConversation(businessId, turns);
  }, [businessId, turns, hydrated]);

  const mutation = useMutation({
    mutationFn: async (q: string) => {
      if (!businessId) throw new Error("Your workspace is still loading. Please try again in a moment.");
      const active = readStressScenario(businessId);
      const scenario = useStress && isStressScenarioActive(active) ? active : null;
      // Recent turns give continuity; the server always rebuilds the financial
      // context from the CURRENT confirmed data.
      const history = turns.slice(-3).map((t) => ({ question: t.question, answer: t.answer }));
      return ask({ data: { businessId, question: q, scenario, history } });
    },

    onSuccess: (result, q) => {
      setTurns((prev) => [
        ...prev,
        { question: q, answer: result.answer, usedStressScenario: !!result.usedStressScenario },
      ]);
      setQuestion("");
    },
  });

  const submit = (value: string) => {
    const q = value.trim();
    if (q.length < 3 || mutation.isPending) return;
    mutation.mutate(q);
  };

  const errorMessage =
    mutation.error instanceof Error
      ? mutation.error.message
      : mutation.error
        ? "CashTwin could not answer that right now. Please try again."
        : null;

  return (
    <>
      <PageHeader
        title="Ask CashTwin"
        description="Answers are grounded in the figures CashTwin has already calculated from your confirmed data — never invented numbers."
        actions={
          <>
            {hasStress ? (
              <Button variant={useStress ? "default" : "outline"} size="sm" onClick={toggleContext}>
                {useStress ? "Use Baseline Scenario" : "Use Stress Lab Scenario"}
              </Button>
            ) : null}
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="outline" size="sm" disabled={turns.length === 0 || mutation.isPending}>
                <Trash2 className="size-4" aria-hidden />
                Clear chat
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Clear this conversation?</AlertDialogTitle>
                <AlertDialogDescription>
                  This removes the current questions and answers only. Your financial data and all
                  calculations stay exactly as they are.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  onClick={() => {
                    setTurns([]);
                    clearAskConversation();
                    mutation.reset();
                  }}
                >
                  Clear chat
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
          </>
        }
      />

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">Conversation</CardTitle>
            <CardDescription className="mt-1">
              Ask about your forecast, risks, stress scenario or planning options.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-4" aria-live="polite">
              {turns.length === 0 && !mutation.isPending ? (
                <EmptyState
                  icon={MessageSquareText}
                  title="No questions yet"
                  description="Ask about your lowest cash day, biggest risk or the cheapest planning option."
                />
              ) : null}

              {turns.map((turn, i) => (
                <div key={i} className="space-y-2">
                  <div className="flex justify-end">
                    <p className="max-w-[85%] rounded-xl rounded-br-sm bg-primary/10 px-3.5 py-2.5 text-sm">
                      {turn.question}
                    </p>
                  </div>
                  <div className="rounded-xl border border-border bg-surface/60 p-4">
                    <div className="mb-2 flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                        <Sparkles className="size-3.5" aria-hidden />
                        CashTwin
                      </span>
                      {turn.usedStressScenario ? (
                        <Badge variant="secondary" className="text-[11px]">
                          Using your Stress Lab scenario
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="text-[11px]">
                          Baseline
                        </Badge>
                      )}
                    </div>
                    <MarkdownText>{turn.answer}</MarkdownText>
                  </div>
                </div>
              ))}

              {mutation.isPending ? (
                <div className="rounded-xl border border-border bg-surface/60 p-4">
                  <p className="mb-3 inline-flex items-center gap-2 text-xs text-muted-foreground">
                    <Loader2 className="size-3.5 animate-spin" aria-hidden />
                    CashTwin is reading your calculated results…
                  </p>
                  <Skeleton className="h-3.5 w-full" />
                  <Skeleton className="mt-2 h-3.5 w-11/12" />
                  <Skeleton className="mt-2 h-3.5 w-3/5" />
                </div>
              ) : null}

              {errorMessage ? (
                <Alert variant="destructive">
                  <AlertCircle className="size-4" aria-hidden />
                  <AlertTitle>Could not answer</AlertTitle>
                  <AlertDescription>{errorMessage}</AlertDescription>
                </Alert>
              ) : null}
            </div>

            <form
              className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end"
              onSubmit={(e) => {
                e.preventDefault();
                submit(question);
              }}
            >
              <div className="min-w-0">
                <Label htmlFor="ask-input" className="sr-only">
                  Your question
                </Label>
                <Textarea
                  id="ask-input"
                  ref={inputRef}
                  rows={2}
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      submit(question);
                    }
                  }}
                  placeholder="Ask about your cash position…"
                  maxLength={500}
                  disabled={isPending || !businessId}
                  className="min-h-[64px] resize-none"
                />
              </div>
              <Button
                type="submit"
                disabled={mutation.isPending || question.trim().length < 3 || !businessId}
                className="shrink-0 sm:h-10"
              >
                {mutation.isPending ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden />
                ) : (
                  <Send className="size-4" aria-hidden />
                )}
                <span className="sm:sr-only">Send</span>
              </Button>
            </form>
            <p className="text-xs text-muted-foreground">
              {RESILIENCE_DISCLAIMER} Ask CashTwin explains planning simulations only — it does not approve,
              arrange or execute any financing.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Try asking</CardTitle>
            <CardDescription className="mt-1">Questions CashTwin can answer from your data.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            {suggestions.map((s) => (
              <Button
                key={s}
                type="button"
                variant="outline"
                size="sm"
                disabled={mutation.isPending || !businessId}
                onClick={() => {
                  setQuestion(s);
                  submit(s);
                }}
                className="h-auto justify-start whitespace-normal py-2 text-left"
              >
                {s}
              </Button>
            ))}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
