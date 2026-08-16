import { createFileRoute } from "@tanstack/react-router";
import { Send, MessageSquareText } from "lucide-react";

import { PageHeader } from "@/components/layout/PageHeader";
import { EmptyState } from "@/components/common/EmptyState";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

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
    ],
  }),
  component: Ask,
});

const suggestions = [
  "When will my cash be lowest?",
  "What is my biggest risk?",
  "What happens if a customer pays 45 days late?",
  "Which option costs least?",
  "Why did you recommend this?",
];

function Ask() {
  return (
    <>
      <PageHeader
        title="Ask CashTwin"
        description="Answers are always grounded in results calculated by the deterministic engine — never invented figures."
      />

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">Conversation</CardTitle>
            <CardDescription className="mt-1">
              Available once the financial engine and explanation layer are connected.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <EmptyState
              icon={MessageSquareText}
              title="No questions yet"
              description="Ask about your lowest cash day, biggest risk or the cheapest option."
            />
            <form
              className="grid grid-cols-[minmax(0,1fr)_auto] gap-2"
              onSubmit={(e) => e.preventDefault()}
            >
              <div className="min-w-0">
                <Label htmlFor="ask-input" className="sr-only">
                  Your question
                </Label>
                <Input id="ask-input" placeholder="Ask about your cash position…" disabled />
              </div>
              <Button type="submit" disabled aria-label="Send question" className="shrink-0">
                <Send className="size-4" />
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Try asking</CardTitle>
            <CardDescription className="mt-1">Examples the assistant will handle.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            {suggestions.map((s) => (
              <Button
                key={s}
                variant="outline"
                size="sm"
                disabled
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
