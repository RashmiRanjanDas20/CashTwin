import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const getDigitalTwin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z
      .object({
        businessId: z.string().uuid(),
        horizonDays: z.number().int().min(7).max(365).optional(),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const { computeDigitalTwin } = await import("@/lib/twin.server");
    return computeDigitalTwin(context.supabase as any, context.userId, data.businessId, {
      horizonDays: data.horizonDays ?? 90,
    });
  });

/**
 * Returns the confirmed, business-scoped engine input so the Stress Lab can
 * recompute scenarios in memory without writing anything.
 */
export const getTwinInput = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z
      .object({
        businessId: z.string().uuid(),
        horizonDays: z.number().int().min(7).max(365).optional(),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const { loadTwinInput } = await import("@/lib/twin.server");
    return loadTwinInput(context.supabase as any, context.userId, data.businessId, {
      horizonDays: data.horizonDays ?? 90,
    });
  });

export const setOpeningCash = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z
      .object({
        businessId: z.string().uuid(),
        openingCash: z.number().min(-1_000_000_000).max(1_000_000_000).nullable(),
        openingCashDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const { saveOpeningCash, computeDigitalTwin } = await import("@/lib/twin.server");
    await saveOpeningCash(
      context.supabase as any,
      context.userId,
      data.businessId,
      data.openingCash,
      data.openingCashDate ?? null,
    );
    return computeDigitalTwin(context.supabase as any, context.userId, data.businessId, {
      horizonDays: 90,
    });
  });

export const setSafeCashThreshold = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z
      .object({
        businessId: z.string().uuid(),
        threshold: z.number().min(0).max(1_000_000_000).nullable(),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const { saveSafeCashThreshold, computeDigitalTwin } = await import("@/lib/twin.server");
    await saveSafeCashThreshold(
      context.supabase as any,
      context.userId,
      data.businessId,
      data.threshold,
    );
    return computeDigitalTwin(context.supabase as any, context.userId, data.businessId, {
      horizonDays: 90,
    });
  });
