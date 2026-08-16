import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { DATASET_ORDER } from "@/lib/import/datasets";

const rowSchema = z.record(z.string(), z.string().max(500));
const byDatasetSchema = z.object(
  Object.fromEntries(DATASET_ORDER.map((k) => [k, z.array(rowSchema).max(2000)])) as Record<
    string,
    z.ZodType<Array<Record<string, string>>>
  >,
);

export const getWorkspace = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { getWorkspaceBusinesses } = await import("@/lib/import.server");
    return getWorkspaceBusinesses(context.supabase as any, context.userId);
  });

export const getSummary = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => z.object({ businessId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { readSummary } = await import("@/lib/import.server");
    return readSummary(context.supabase as any, data.businessId);
  });

export const commitImport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z
      .object({
        businessId: z.string().uuid(),
        sourceName: z.string().min(1).max(200),
        rows: byDatasetSchema,
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const { commitUnified, readSummary } = await import("@/lib/import.server");
    const result = await commitUnified(
      context.supabase as any,
      context.userId,
      data.businessId,
      data.sourceName,
      data.rows as never,
    );
    const summary = await readSummary(context.supabase as any, data.businessId);
    return { ...result, summary };
  });

export const enterDemoBusiness = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => z.object({ reload: z.boolean() }).parse(data))
  .handler(async ({ data, context }) => {
    const { ensureDemoBusiness } = await import("@/lib/import.server");
    return ensureDemoBusiness(context.supabase as any, context.userId, data.reload);
  });

export const removeImportBatch = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z.object({ businessId: z.string().uuid(), batchId: z.string().uuid() }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const { deleteBatch, readSummary } = await import("@/lib/import.server");
    await deleteBatch(context.supabase as any, data.businessId, data.batchId);
    return readSummary(context.supabase as any, data.businessId);
  });
