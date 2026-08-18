import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const datasetSchema = z.enum(["customers", "invoices", "receivables", "expenses", "payments"]);
const valuesSchema = z.record(z.string(), z.string().max(500));

export const listBusinessRecords = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => z.object({ businessId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { listRecords } = await import("@/lib/records.server");
    return listRecords(context.supabase as any, context.userId, data.businessId);
  });

export const saveBusinessRecord = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z
      .object({
        businessId: z.string().uuid(),
        dataset: datasetSchema,
        id: z.string().uuid(),
        values: valuesSchema,
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const { updateRecord } = await import("@/lib/records.server");
    return updateRecord(
      context.supabase as any,
      context.userId,
      data.businessId,
      data.dataset,
      data.id,
      data.values,
    );
  });

export const deleteBusinessRecord = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z
      .object({
        businessId: z.string().uuid(),
        dataset: datasetSchema,
        id: z.string().uuid(),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const { deleteRecord } = await import("@/lib/records.server");
    return deleteRecord(
      context.supabase as any,
      context.userId,
      data.businessId,
      data.dataset,
      data.id,
    );
  });
