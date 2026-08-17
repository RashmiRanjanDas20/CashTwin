import type { SupabaseClient } from "@supabase/supabase-js";

import {
  DATASETS,
  normalizeAmount,
  normalizeBoolean,
  normalizeDate,
  normalizeFrequency,
  normalizeStatus,
  paymentDelayDays,
  rowHasError,
  validateRows,
  type DatasetKey,
  DATASET_ORDER,
  type ImportRow,
} from "./import/datasets";

type Client = SupabaseClient<any, any, any>;

export type CommitResult = {
  inserted: number;
  updated: number;
  rejected: Array<{ index: number; messages: string[] }>;
};

export type BusinessRow = {
  id: string;
  name: string;
  currency: string;
  is_demo: boolean;
};

export const DEMO_BUSINESS_NAME = "CashTwin Sample Business";

async function createBusiness(
  supabase: Client,
  userId: string,
  name: string,
  isDemo: boolean,
): Promise<BusinessRow> {
  const { data: created, error } = await supabase
    .from("businesses")
    .insert({ name, owner_id: userId, is_demo: isDemo })
    .select("id, name, currency, is_demo")
    .single();
  if (error || !created) throw new Error("Could not create your business workspace.");

  const { error: memberInsertError } = await supabase
    .from("business_members")
    .insert({ business_id: created.id, user_id: userId, role: "admin" });
  if (memberInsertError) throw new Error("Could not set up access to your business workspace.");

  return created as BusinessRow;
}

async function listMemberBusinesses(supabase: Client, userId: string): Promise<BusinessRow[]> {
  const { data: memberships, error } = await supabase
    .from("business_members")
    .select("business_id")
    .eq("user_id", userId);
  if (error) throw new Error("Could not read your workspace.");
  const ids = (memberships ?? []).map((m) => m.business_id as string);
  if (ids.length === 0) return [];
  const { data: businesses } = await supabase
    .from("businesses")
    .select("id, name, currency, is_demo")
    .in("id", ids)
    .order("created_at", { ascending: true });
  return (businesses ?? []) as BusinessRow[];
}

/** Resolves (and creates if needed) the user's real business workspace. */
export async function ensureBusinessForUser(
  supabase: Client,
  userId: string,
  name?: string,
): Promise<BusinessRow> {
  const businesses = await listMemberBusinesses(supabase, userId);
  const real = businesses.find((b) => !b.is_demo);
  if (real) return real;
  return createBusiness(supabase, userId, name?.trim() || "My Business", false);
}

export async function getWorkspaceBusinesses(supabase: Client, userId: string) {
  const real = await ensureBusinessForUser(supabase, userId);
  const businesses = await listMemberBusinesses(supabase, userId);
  const demo = businesses.find((b) => b.is_demo) ?? null;
  return { real, demo };
}

/** Ensures the isolated demo business exists and holds exactly the standard demo dataset. */
export async function ensureDemoBusiness(supabase: Client, userId: string, reload: boolean) {
  const businesses = await listMemberBusinesses(supabase, userId);
  let demo = businesses.find((b) => b.is_demo) ?? null;
  if (!demo) demo = await createBusiness(supabase, userId, DEMO_BUSINESS_NAME, true);

  const counts = await readCounts(supabase, demo.id);
  const isEmpty = Object.values(counts).every((n) => n === 0);
  if (reload || isEmpty) {
    await clearBusinessData(supabase, demo.id, true);
    const { buildUnifiedDemo } = await import("./import/unified");
    await commitUnified(supabase, userId, demo.id, "Standard demo dataset", buildUnifiedDemo());
  }

  // Starting cash is a declared input of the demo dataset, not a calculated value.
  const { data: cashRow } = await supabase
    .from("businesses")
    .select("opening_cash")
    .eq("id", demo.id)
    .maybeSingle();
  if (cashRow && (cashRow as { opening_cash: number | null }).opening_cash === null) {
    await supabase
      .from("businesses")
      .update({ opening_cash: 840000, opening_cash_date: new Date().toISOString().slice(0, 10) })
      .eq("id", demo.id);
  }
  return demo;
}

/** Deletes all financial records of a business. Guarded to demo businesses unless forced. */
export async function clearBusinessData(supabase: Client, businessId: string, demoOnly = true) {
  if (demoOnly) {
    const { data: business } = await supabase
      .from("businesses")
      .select("id, is_demo")
      .eq("id", businessId)
      .maybeSingle();
    if (!business?.is_demo) throw new Error("Only the demo business can be reset.");
  }
  for (const table of [
    "payment_history",
    "receivables",
    "invoices",
    "expenses",
    "customers",
    "import_batches",
  ]) {
    const { error } = await supabase.from(table).delete().eq("business_id", businessId);
    if (error) throw new Error("Could not reset the demo business.");
  }
}



async function loadContext(supabase: Client, businessId: string) {
  const [{ data: customers }, { data: invoices }] = await Promise.all([
    supabase.from("customers").select("id, name").eq("business_id", businessId),
    supabase.from("invoices").select("id, invoice_number").eq("business_id", businessId),
  ]);
  const customerByName = new Map<string, string>();
  for (const c of customers ?? []) customerByName.set(String(c.name).toLowerCase(), c.id as string);
  const invoiceByNumber = new Map<string, string>();
  const invoiceCustomer = new Map<string, string>();
  for (const i of invoices ?? []) {
    invoiceByNumber.set(String(i.invoice_number).toLowerCase(), i.id as string);
  }
  return { customerByName, invoiceByNumber, invoiceCustomer };
}

export async function commitDataset(
  supabase: Client,
  userId: string,
  businessId: string,
  dataset: DatasetKey,
  rows: ImportRow[],
  batchId: string | null = null,
): Promise<CommitResult> {
  const { data: membership } = await supabase
    .from("business_members")
    .select("business_id")
    .eq("business_id", businessId)
    .eq("user_id", userId)
    .maybeSingle();
  if (!membership) throw new Error("You do not have access to this business.");

  const ctx = await loadContext(supabase, businessId);

  const validated = validateRows(dataset, rows, {
    knownCustomers: [...ctx.customerByName.keys()],
    knownInvoiceNumbers:
      dataset === "invoices" ? [...ctx.invoiceByNumber.keys()] : [...ctx.invoiceByNumber.keys()],
  });

  const rejected: CommitResult["rejected"] = [];
  const accepted: ImportRow[] = [];
  for (const row of validated) {
    if (rowHasError(row)) {
      rejected.push({
        index: row.index,
        messages: row.issues.filter((i) => i.level === "error").map((i) => i.message),
      });
    } else {
      accepted.push(row.values);
    }
  }

  let inserted = 0;
  let updated = 0;

  if (accepted.length > 0) {
    if (dataset === "customers") {
      for (const r of accepted) {
        const payload = {
          business_id: businessId,
          name: (r["name"] ?? "").trim(),
          contact_name: blank(r["contact_name"]),
          email: blank(r["email"]),
          phone: blank(r["phone"]),
          payment_terms_days: normalizeAmount(r["payment_terms_days"] ?? "") ?? 30,
          risk_tier: (r["risk_tier"] || "medium").toLowerCase(),
        };
        const existing = ctx.customerByName.get(payload.name.toLowerCase());
        if (existing) {
          const { error } = await supabase
            .from("customers")
            .update(payload)
            .eq("business_id", businessId)
            .eq("id", existing);
          if (error) throw new Error("Could not update a customer record.");
          updated++;
        } else {
          const { data, error } = await supabase
            .from("customers")
            .insert({ ...payload, import_batch_id: batchId })
            .select("id")
            .single();
          if (error || !data) throw new Error("Could not save a customer record.");
          ctx.customerByName.set(payload.name.toLowerCase(), data.id as string);
          inserted++;
        }
      }
    }

    if (dataset === "invoices") {
      const payloads = accepted.map((r) => ({
        business_id: businessId,
        import_batch_id: batchId,
        customer_id: ctx.customerByName.get((r["customer"] ?? "").trim().toLowerCase()) ?? null,
        invoice_number: (r["invoice_number"] ?? "").trim(),
        amount: normalizeAmount(r["amount"] ?? "") ?? 0,
        issue_date: normalizeDate(r["issue_date"] ?? ""),
        due_date: normalizeDate(r["due_date"] ?? ""),
        status: normalizeStatus(r["status"] || "outstanding"),
        paid_date: normalizeStatus(r["status"] || "") === "paid" ? normalizeDate(r["expected_payment_date"] ?? "") : null,
        description: blank(r["description"]),
        metadata: {
          expected_payment_date: normalizeDate(r["expected_payment_date"] ?? ""),
          source: "csv_import",
        },
      }));
      const { data, error } = await supabase.from("invoices").insert(payloads).select("id");
      if (error) throw new Error("Could not save the invoices.");
      inserted += data?.length ?? 0;
    }

    if (dataset === "receivables") {
      const payloads = accepted.map((r) => ({
        business_id: businessId,
        import_batch_id: batchId,
        customer_id: ctx.customerByName.get((r["customer"] ?? "").trim().toLowerCase()) ?? null,
        invoice_id: ctx.invoiceByNumber.get((r["invoice_number"] ?? "").trim().toLowerCase()) ?? null,
        amount: normalizeAmount(r["amount"] ?? "") ?? 0,
        expected_date: normalizeDate(r["expected_date"] ?? ""),
        status: normalizeStatus(r["status"] || "outstanding"),
        notes: blank(r["notes"]),
      }));
      const { data, error } = await supabase.from("receivables").insert(payloads).select("id");
      if (error) throw new Error("Could not save the receivables.");
      inserted += data?.length ?? 0;
    }

    if (dataset === "expenses") {
      const payloads = accepted.map((r) => ({
        business_id: businessId,
        import_batch_id: batchId,
        name: (r["name"] ?? "").trim(),
        amount: normalizeAmount(r["amount"] ?? "") ?? 0,
        frequency: normalizeFrequency(r["frequency"] || "monthly"),
        category: blank(r["category"]),
        next_due_date: normalizeDate(r["next_due_date"] ?? ""),
        is_active: r["is_active"] ? normalizeBoolean(r["is_active"]) : true,
        metadata: { source: "csv_import" },
      }));
      const { data, error } = await supabase.from("expenses").insert(payloads).select("id");
      if (error) throw new Error("Could not save the expenses.");
      inserted += data?.length ?? 0;
    }

    if (dataset === "payments") {
      const payloads = accepted.map((r) => ({
        business_id: businessId,
        import_batch_id: batchId,
        customer_id: ctx.customerByName.get((r["customer"] ?? "").trim().toLowerCase()) ?? null,
        invoice_id: ctx.invoiceByNumber.get((r["invoice_number"] ?? "").trim().toLowerCase()) ?? null,
        amount: normalizeAmount(r["amount"] ?? "") ?? 0,
        payment_date: normalizeDate(r["payment_date"] ?? ""),
        direction: (r["direction"] || "in").toLowerCase(),
        description: blank(r["description"]),
        metadata: {
          expected_date: normalizeDate(r["expected_date"] ?? ""),
          delay_days: paymentDelayDays(r),
          source: "csv_import",
        },
      }));
      const { data, error } = await supabase.from("payment_history").insert(payloads).select("id");
      if (error) throw new Error("Could not save the payment history.");
      inserted += data?.length ?? 0;
    }
  }

  return { inserted, updated, rejected };
}

export type UnifiedCommitResult = {
  batchId: string | null;
  perDataset: Record<string, CommitResult>;
  totalInserted: number;
  totalUpdated: number;
};

/** Commits a unified import in dependency order under a single import batch. */
export async function commitUnified(
  supabase: Client,
  userId: string,
  businessId: string,
  sourceName: string,
  byDataset: Record<string, ImportRow[]>,
): Promise<UnifiedCommitResult> {
  const { data: membership } = await supabase
    .from("business_members")
    .select("business_id")
    .eq("business_id", businessId)
    .eq("user_id", userId)
    .maybeSingle();
  if (!membership) throw new Error("You do not have access to this business.");

  const { data: batch, error: batchError } = await supabase
    .from("import_batches")
    .insert({ business_id: businessId, source_name: sourceName.slice(0, 200), created_by: userId })
    .select("id")
    .single();
  if (batchError || !batch) throw new Error("Could not start this import.");
  const batchId = batch.id as string;

  const perDataset: Record<string, CommitResult> = {};
  let totalInserted = 0;
  let totalUpdated = 0;
  const counts: Record<string, number> = {};

  for (const dataset of DATASET_ORDER) {
    const rows = byDataset[dataset] ?? [];
    if (rows.length === 0) continue;
    const result = await commitDataset(supabase, userId, businessId, dataset, rows, batchId);
    perDataset[dataset] = result;
    counts[dataset] = result.inserted + result.updated;
    totalInserted += result.inserted;
    totalUpdated += result.updated;
  }

  if (totalInserted + totalUpdated === 0) {
    await supabase.from("import_batches").delete().eq("id", batchId);
    return { batchId: null, perDataset, totalInserted, totalUpdated };
  }

  await supabase.from("import_batches").update({ counts }).eq("id", batchId);
  return { batchId, perDataset, totalInserted, totalUpdated };
}

export async function readBatches(supabase: Client, businessId: string) {
  const { data } = await supabase
    .from("import_batches")
    .select("id, source_name, counts, created_at")
    .eq("business_id", businessId)
    .order("created_at", { ascending: false });
  return (data ?? []) as Array<{
    id: string;
    source_name: string;
    counts: Record<string, number>;
    created_at: string;
  }>;
}

export async function deleteBatch(supabase: Client, businessId: string, batchId: string) {
  // Customers imported in this batch are only removed when nothing references them.
  await supabase
    .from("customers")
    .delete()
    .eq("business_id", businessId)
    .eq("import_batch_id", batchId);
  const { error } = await supabase
    .from("import_batches")
    .delete()
    .eq("business_id", businessId)
    .eq("id", batchId);
  if (error) throw new Error("Could not remove that import.");
}

export async function readTotals(supabase: Client, businessId: string) {
  const [{ data: receivables }, { data: expenses }, { data: invoices }] = await Promise.all([
    supabase.from("receivables").select("amount").eq("business_id", businessId),
    supabase.from("expenses").select("amount").eq("business_id", businessId),
    supabase.from("invoices").select("amount").eq("business_id", businessId),
  ]);
  const sum = (rows: Array<{ amount: number | string }> | null) =>
    (rows ?? []).reduce((t, r) => t + Number(r.amount ?? 0), 0);
  return {
    receivableTotal: sum(receivables as never),
    expenseTotal: sum(expenses as never),
    invoiceTotal: sum(invoices as never),
  };
}

export async function readSummary(supabase: Client, businessId: string) {
  const [counts, totals, batches, validation] = await Promise.all([
    readCounts(supabase, businessId),
    readTotals(supabase, businessId),
    readBatches(supabase, businessId),
    readValidationContext(supabase, businessId),
  ]);
  return { businessId, counts, totals, batches, validation };
}

export async function readCounts(supabase: Client, businessId: string) {
  const tables: Array<[DatasetKey, string]> = [
    ["customers", "customers"],
    ["invoices", "invoices"],
    ["receivables", "receivables"],
    ["expenses", "expenses"],
    ["payments", "payment_history"],
  ];
  const entries = await Promise.all(
    tables.map(async ([key, table]) => {
      const { count } = await supabase
        .from(table)
        .select("id", { count: "exact", head: true })
        .eq("business_id", businessId);
      return [key, count ?? 0] as const;
    }),
  );
  return Object.fromEntries(entries) as Record<DatasetKey, number>;
}

export async function readValidationContext(supabase: Client, businessId: string) {
  const ctx = await loadContext(supabase, businessId);
  return {
    knownCustomers: [...ctx.customerByName.keys()],
    knownInvoiceNumbers: [...ctx.invoiceByNumber.keys()],
  };
}

export { DATASETS };

function blank(value: string | undefined): string | null {
  const v = (value ?? "").trim();
  return v ? v : null;
}
