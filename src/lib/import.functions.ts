import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { DATASET_ORDER } from "@/lib/import/datasets";

const datasetSchema = z.enum(DATASET_ORDER as [string, ...string[]]);
const rowSchema = z.record(z.string(), z.string().max(500));

export const getWorkspace = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { ensureBusinessForUser, readCounts, readValidationContext } = await import(
      "@/lib/import.server"
    );
    const business = await ensureBusinessForUser(context.supabase as any, context.userId);
    const [counts, validation] = await Promise.all([
      readCounts(context.supabase as any, business.id),
      readValidationContext(context.supabase as any, business.id),
    ]);
    return { business, counts, validation };
  });

export const commitImport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z
      .object({
        businessId: z.string().uuid(),
        dataset: datasetSchema,
        rows: z.array(rowSchema).min(1).max(1000),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const { commitDataset, readCounts } = await import("@/lib/import.server");
    const result = await commitDataset(
      context.supabase as any,
      context.userId,
      data.businessId,
      data.dataset as never,
      data.rows,
    );
    const counts = await readCounts(context.supabase as any, data.businessId);
    return { ...result, counts };
  });
