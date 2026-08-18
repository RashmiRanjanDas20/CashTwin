import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const getBusinessProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => z.object({ businessId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { readBusinessProfile } = await import("@/lib/profile.server");
    return readBusinessProfile(context.supabase as any, context.userId, data.businessId);
  });

export const saveBusinessProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z
      .object({
        businessId: z.string().uuid(),
        name: z.string().trim().min(2).max(120),
        currency: z.enum(["INR"]),
        forecastHorizonDays: z.union([z.literal(30), z.literal(60), z.literal(90)]),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const { writeBusinessProfile } = await import("@/lib/profile.server");
    return writeBusinessProfile(context.supabase as any, context.userId, data.businessId, {
      name: data.name,
      currency: data.currency,
      forecastHorizonDays: data.forecastHorizonDays,
    });
  });
