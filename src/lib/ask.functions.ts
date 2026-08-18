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

    const { topics, context: askContext } = buildAskContext(input, data.question, data.scenario ?? null);

    try {
      const answer = await askGemini(data.question, askContext);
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
