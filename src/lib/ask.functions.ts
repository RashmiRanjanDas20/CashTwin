import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const scenarioSchema = z
  .object({
    paymentDelayDays: z.number(),
    revenueShockPercent: z.number(),
    expenseShockPercent: z.number(),
  })
  .nullable()
  .optional();

/**
 * C8 — Ask CashTwin. Authenticated, business-scoped, one Gemini call per
 * question. Reuses C4–C7 outputs; never recalculates or persists anything.
 */
export const askCashTwin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z
      .object({
        businessId: z.string().uuid(),
        question: z.string().trim().min(3).max(500),
        scenario: scenarioSchema,
        history: z
          .array(
            z.object({
              question: z.string().trim().min(1).max(500),
              answer: z.string().trim().min(1).max(4000),
            }),
          )
          .max(6)
          .optional(),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const { loadTwinInput } = await import("@/lib/twin.server");
    const { buildAskContext } = await import("@/lib/ask/context.server");
    const { askGemini, GeminiError } = await import("@/lib/ask/gemini.server");

    // RLS + explicit membership check happen inside loadTwinInput.
    const input = await loadTwinInput(context.supabase as any, context.userId, data.businessId, {
      horizonDays: 90,
    });

    // C8 rule: never answer financial questions from stale context. If the
    // business currently has no confirmed financial records, say so.
    const hasData =
      input.invoices.length > 0 ||
      input.receivables.length > 0 ||
      input.expenses.length > 0 ||
      input.payments.length > 0;
    if (!hasData) {
      return {
        answer:
          "I don't currently have financial data available to analyse. Please import your current financial data in Financial Data, and I'll answer using those figures.",
        topics: [],
        usedStressScenario: false,
      };
    }

    const { topics, context: askContext } = buildAskContext(input, data.question, data.scenario ?? null);

    try {
      const answer = await askGemini(data.question, askContext, data.history ?? []);
      return { answer, topics, usedStressScenario: askContext["stressScenarioActive"] === true };
    } catch (error) {
      if (error instanceof GeminiError) {
        console.error("[ask-cashtwin]", error.message);
        throw new Error(error.userMessage);
      }
      console.error("[ask-cashtwin] unexpected failure");
      throw new Error("CashTwin could not answer that right now. Please try again.");
    }
  });
