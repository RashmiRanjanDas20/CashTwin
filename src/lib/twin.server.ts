import type { SupabaseClient } from "@supabase/supabase-js";

import { buildDigitalTwin, type TwinInput, type TwinState } from "./twin/engine";

type Client = SupabaseClient<any, any, any>;

/** Today in UTC as YYYY-MM-DD. */
export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

async function assertMember(supabase: Client, userId: string, businessId: string) {
  const { data } = await supabase
    .from("business_members")
    .select("business_id")
    .eq("business_id", businessId)
    .eq("user_id", userId)
    .maybeSingle();
  if (!data) throw new Error("You do not have access to this business.");
}

/**
 * Loads confirmed, business-scoped financial data and runs the deterministic
 * engine. Every query is filtered by business_id on top of RLS.
 */
export async function loadTwinInput(
  supabase: Client,
  userId: string,
  businessId: string,
  options: { horizonDays?: number; asOf?: string } = {},
): Promise<TwinInput> {
  await assertMember(supabase, userId, businessId);

  const [business, customers, invoices, receivables, expenses, payments] = await Promise.all([
    supabase
      .from("businesses")
      .select("id, name, currency, is_demo, opening_cash, opening_cash_date, safe_cash_threshold")
      .eq("id", businessId)
      .maybeSingle(),
    supabase.from("customers").select("id, name, payment_terms_days").eq("business_id", businessId),
    supabase
      .from("invoices")
      .select("id, customer_id, invoice_number, amount, issue_date, due_date, paid_date, status, metadata")
      .eq("business_id", businessId),
    supabase
      .from("receivables")
      .select("id, customer_id, invoice_id, amount, expected_date, status")
      .eq("business_id", businessId),
    supabase
      .from("expenses")
      .select("id, name, amount, frequency, category, next_due_date, is_active")
      .eq("business_id", businessId),
    supabase
      .from("payment_history")
      .select("id, customer_id, invoice_id, amount, payment_date, direction, metadata")
      .eq("business_id", businessId),
  ]);

  if (!business.data) throw new Error("This business workspace could not be read.");

  const input: TwinInput = {
    businessId,
    currency: (business.data.currency as string) ?? "INR",
    asOf: options.asOf ?? todayIso(),
    horizonDays: options.horizonDays ?? 90,
    openingCash:
      business.data.opening_cash === null || business.data.opening_cash === undefined
        ? null
        : Number(business.data.opening_cash),
    openingCashDate: (business.data.opening_cash_date as string | null) ?? null,
    safeCashThreshold:
      business.data.safe_cash_threshold === null || business.data.safe_cash_threshold === undefined
        ? null
        : Number(business.data.safe_cash_threshold),
    customers: (customers.data ?? []).map((c: any) => ({
      id: c.id,
      name: c.name,
      payment_terms_days: Number(c.payment_terms_days ?? 30),
    })),
    invoices: (invoices.data ?? []).map((i: any) => ({
      id: i.id,
      customer_id: i.customer_id ?? null,
      invoice_number: i.invoice_number,
      amount: Number(i.amount ?? 0),
      issue_date: i.issue_date ?? null,
      due_date: i.due_date ?? null,
      paid_date: i.paid_date ?? null,
      status: i.status ?? "outstanding",
      expected_payment_date: (i.metadata?.expected_payment_date as string | null) ?? null,
    })),
    receivables: (receivables.data ?? []).map((r: any) => ({
      id: r.id,
      customer_id: r.customer_id ?? null,
      invoice_id: r.invoice_id ?? null,
      amount: Number(r.amount ?? 0),
      expected_date: r.expected_date ?? null,
      status: r.status ?? "pending",
    })),
    expenses: (expenses.data ?? []).map((e: any) => ({
      id: e.id,
      name: e.name,
      amount: Number(e.amount ?? 0),
      frequency: e.frequency ?? "monthly",
      category: e.category ?? null,
      next_due_date: e.next_due_date ?? null,
      is_active: e.is_active !== false,
    })),
    payments: (payments.data ?? []).map((p: any) => ({
      id: p.id,
      customer_id: p.customer_id ?? null,
      invoice_id: p.invoice_id ?? null,
      amount: Number(p.amount ?? 0),
      payment_date: p.payment_date ?? null,
      direction: p.direction ?? "in",
      expected_date: (p.metadata?.expected_date as string | null) ?? null,
    })),
  };

  return input;
}

/** Runs the deterministic engine over the business's confirmed data. */
export async function computeDigitalTwin(
  supabase: Client,
  userId: string,
  businessId: string,
  options: { horizonDays?: number; asOf?: string } = {},
): Promise<TwinState> {
  return buildDigitalTwin(await loadTwinInput(supabase, userId, businessId, options));
}

/** Stores (or clears) the confirmed starting cash balance for a business. */
export async function saveOpeningCash(
  supabase: Client,
  userId: string,
  businessId: string,
  openingCash: number | null,
  openingCashDate: string | null,
) {
  await assertMember(supabase, userId, businessId);
  const { error } = await supabase
    .from("businesses")
    .update({
      opening_cash: openingCash,
      opening_cash_date: openingCash === null ? null : (openingCashDate ?? todayIso()),
    })
    .eq("id", businessId);
  if (error) throw new Error("Could not save the starting cash balance.");
}

/** Stores (or clears) the confirmed minimum safe-cash threshold for a business. */
export async function saveSafeCashThreshold(
  supabase: Client,
  userId: string,
  businessId: string,
  threshold: number | null,
) {
  await assertMember(supabase, userId, businessId);
  const { error } = await supabase
    .from("businesses")
    .update({ safe_cash_threshold: threshold })
    .eq("id", businessId);
  if (error) throw new Error("Could not save the safe-cash threshold.");
}
