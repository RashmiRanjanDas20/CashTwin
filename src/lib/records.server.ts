import type { SupabaseClient } from "@supabase/supabase-js";

import {
  normalizeAmount,
  normalizeBoolean,
  normalizeDate,
  normalizeFrequency,
  normalizeStatus,
  paymentDelayDays,
  rowHasError,
  validateRows,
  type DatasetKey,
  type ImportRow,
} from "./import/datasets";

type Client = SupabaseClient<any, any, any>;

export const TABLE_BY_DATASET: Record<DatasetKey, string> = {
  customers: "customers",
  invoices: "invoices",
  receivables: "receivables",
  expenses: "expenses",
  payments: "payment_history",
};

export type StoredRecord = { id: string; values: ImportRow };

async function assertMember(supabase: Client, userId: string, businessId: string) {
  const { data } = await supabase
    .from("business_members")
    .select("business_id")
    .eq("business_id", businessId)
    .eq("user_id", userId)
    .maybeSingle();
  if (!data) throw new Error("You do not have access to this business.");
}

async function lookups(supabase: Client, businessId: string) {
  const [{ data: customers }, { data: invoices }] = await Promise.all([
    supabase.from("customers").select("id, name").eq("business_id", businessId),
    supabase.from("invoices").select("id, invoice_number").eq("business_id", businessId),
  ]);
  const customerName = new Map<string, string>();
  const customerId = new Map<string, string>();
  for (const c of customers ?? []) {
    customerName.set(c.id as string, String(c.name));
    customerId.set(String(c.name).toLowerCase(), c.id as string);
  }
  const invoiceNumber = new Map<string, string>();
  const invoiceId = new Map<string, string>();
  for (const i of invoices ?? []) {
    invoiceNumber.set(i.id as string, String(i.invoice_number));
    invoiceId.set(String(i.invoice_number).toLowerCase(), i.id as string);
  }
  return { customerName, customerId, invoiceNumber, invoiceId };
}

const s = (v: unknown) => (v === null || v === undefined ? "" : String(v));

/** All confirmed records of a business, shaped exactly like review rows. */
export async function listRecords(supabase: Client, userId: string, businessId: string) {
  await assertMember(supabase, userId, businessId);
  const ctx = await lookups(supabase, businessId);

  const [{ data: customers }, { data: invoices }, { data: receivables }, { data: expenses }, { data: payments }] =
    await Promise.all([
      supabase
        .from("customers")
        .select("id, name, contact_name, email, phone, payment_terms_days, risk_tier")
        .eq("business_id", businessId)
        .order("name"),
      supabase
        .from("invoices")
        .select("id, customer_id, invoice_number, amount, issue_date, due_date, status, description, metadata")
        .eq("business_id", businessId)
        .order("issue_date", { ascending: false }),
      supabase
        .from("receivables")
        .select("id, customer_id, invoice_id, amount, expected_date, status, notes")
        .eq("business_id", businessId)
        .order("expected_date"),
      supabase
        .from("expenses")
        .select("id, name, amount, frequency, category, next_due_date, is_active")
        .eq("business_id", businessId)
        .order("next_due_date"),
      supabase
        .from("payment_history")
        .select("id, customer_id, invoice_id, amount, payment_date, direction, description, metadata")
        .eq("business_id", businessId)
        .order("payment_date", { ascending: false }),
    ]);

  const out: Record<DatasetKey, StoredRecord[]> = {
    customers: (customers ?? []).map((r: any) => ({
      id: r.id,
      values: {
        name: s(r.name),
        contact_name: s(r.contact_name),
        email: s(r.email),
        phone: s(r.phone),
        payment_terms_days: s(r.payment_terms_days),
        risk_tier: s(r.risk_tier),
      },
    })),
    invoices: (invoices ?? []).map((r: any) => ({
      id: r.id,
      values: {
        customer: ctx.customerName.get(r.customer_id) ?? "",
        invoice_number: s(r.invoice_number),
        amount: s(r.amount),
        issue_date: s(r.issue_date),
        due_date: s(r.due_date),
        expected_payment_date: s(r.metadata?.expected_payment_date),
        status: s(r.status),
        description: s(r.description),
      },
    })),
    receivables: (receivables ?? []).map((r: any) => ({
      id: r.id,
      values: {
        customer: ctx.customerName.get(r.customer_id) ?? "",
        invoice_number: ctx.invoiceNumber.get(r.invoice_id) ?? "",
        amount: s(r.amount),
        expected_date: s(r.expected_date),
        status: s(r.status),
        notes: s(r.notes),
      },
    })),
    expenses: (expenses ?? []).map((r: any) => ({
      id: r.id,
      values: {
        name: s(r.name),
        amount: s(r.amount),
        frequency: s(r.frequency),
        category: s(r.category),
        next_due_date: s(r.next_due_date),
        is_active: r.is_active ? "TRUE" : "FALSE",
      },
    })),
    payments: (payments ?? []).map((r: any) => ({
      id: r.id,
      values: {
        customer: ctx.customerName.get(r.customer_id) ?? "",
        invoice_number: ctx.invoiceNumber.get(r.invoice_id) ?? "",
        amount: s(r.amount),
        expected_date: s(r.metadata?.expected_date),
        payment_date: s(r.payment_date),
        direction: s(r.direction),
        description: s(r.description),
      },
    })),
  };
  return { businessId, records: out };
}

/** Validates and saves an edit made directly in the CashTwin tables. */
export async function updateRecord(
  supabase: Client,
  userId: string,
  businessId: string,
  dataset: DatasetKey,
  id: string,
  values: ImportRow,
) {
  await assertMember(supabase, userId, businessId);
  const ctx = await lookups(supabase, businessId);

  // The row being edited must not clash with itself, so drop its own identity.
  const knownCustomers = [...ctx.customerId.keys()].filter(
    (n) => !(dataset === "customers" && ctx.customerId.get(n) === id),
  );
  const knownInvoiceNumbers = [...ctx.invoiceId.keys()].filter(
    (n) => !(dataset === "invoices" && ctx.invoiceId.get(n) === id),
  );
  const [validated] = validateRows(dataset, [values], { knownCustomers, knownInvoiceNumbers });
  const blocking = (validated?.issues ?? []).filter(
    (i) => i.level === "error" && !i.message.includes("will be updated"),
  );
  if (validated && rowHasError(validated) && blocking.length > 0) {
    throw new Error(blocking.map((i) => i.message).join(" "));
  }

  const customerId = ctx.customerId.get((values["customer"] ?? "").trim().toLowerCase()) ?? null;
  const invoiceId = ctx.invoiceId.get((values["invoice_number"] ?? "").trim().toLowerCase()) ?? null;

  const payloads: Record<DatasetKey, Record<string, unknown>> = {
    customers: {
      name: (values["name"] ?? "").trim(),
      contact_name: blank(values["contact_name"]),
      email: blank(values["email"]),
      phone: blank(values["phone"]),
      payment_terms_days: normalizeAmount(values["payment_terms_days"] ?? "") ?? 30,
      risk_tier: (values["risk_tier"] || "medium").toLowerCase(),
    },
    invoices: {
      customer_id: customerId,
      invoice_number: (values["invoice_number"] ?? "").trim(),
      amount: normalizeAmount(values["amount"] ?? "") ?? 0,
      issue_date: normalizeDate(values["issue_date"] ?? ""),
      due_date: normalizeDate(values["due_date"] ?? ""),
      status: normalizeStatus(values["status"] || "outstanding"),
      description: blank(values["description"]),
      metadata: {
        expected_payment_date: normalizeDate(values["expected_payment_date"] ?? ""),
        source: "manual_edit",
      },
    },
    receivables: {
      customer_id: customerId,
      invoice_id: invoiceId,
      amount: normalizeAmount(values["amount"] ?? "") ?? 0,
      expected_date: normalizeDate(values["expected_date"] ?? ""),
      status: normalizeStatus(values["status"] || "outstanding"),
      notes: blank(values["notes"]),
    },
    expenses: {
      name: (values["name"] ?? "").trim(),
      amount: normalizeAmount(values["amount"] ?? "") ?? 0,
      frequency: normalizeFrequency(values["frequency"] || "monthly"),
      category: blank(values["category"]),
      next_due_date: normalizeDate(values["next_due_date"] ?? ""),
      is_active: values["is_active"] ? normalizeBoolean(values["is_active"]) : true,
    },
    payments: {
      customer_id: customerId,
      invoice_id: invoiceId,
      amount: normalizeAmount(values["amount"] ?? "") ?? 0,
      payment_date: normalizeDate(values["payment_date"] ?? ""),
      direction: (values["direction"] || "in").toLowerCase(),
      description: blank(values["description"]),
      metadata: {
        expected_date: normalizeDate(values["expected_date"] ?? ""),
        delay_days: paymentDelayDays(values),
        source: "manual_edit",
      },
    },
  };

  const { error } = await supabase
    .from(TABLE_BY_DATASET[dataset])
    .update(payloads[dataset])
    .eq("business_id", businessId)
    .eq("id", id);
  if (error) throw new Error("Could not save this record.");
  return { ok: true };
}

export async function deleteRecord(
  supabase: Client,
  userId: string,
  businessId: string,
  dataset: DatasetKey,
  id: string,
) {
  await assertMember(supabase, userId, businessId);
  const { error } = await supabase
    .from(TABLE_BY_DATASET[dataset])
    .delete()
    .eq("business_id", businessId)
    .eq("id", id);
  if (error) throw new Error("Could not remove this record — linked records may still reference it.");
  return { ok: true };
}

function blank(value: string | undefined): string | null {
  const v = (value ?? "").trim();
  return v ? v : null;
}
