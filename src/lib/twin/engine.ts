/**
 * CashTwin deterministic digital-twin engine.
 *
 * Pure functions only: same confirmed input data + same `asOf` date always
 * produce the same Digital Twin state. No AI, no randomness, no I/O.
 */

export type TwinInvoice = {
  id: string;
  customer_id: string | null;
  invoice_number: string;
  amount: number;
  issue_date: string | null;
  due_date: string | null;
  paid_date: string | null;
  status: string;
  expected_payment_date: string | null;
};

export type TwinReceivable = {
  id: string;
  customer_id: string | null;
  invoice_id: string | null;
  amount: number;
  expected_date: string | null;
  status: string;
};

export type TwinExpense = {
  id: string;
  name: string;
  amount: number;
  frequency: string;
  category: string | null;
  next_due_date: string | null;
  is_active: boolean;
};

export type TwinPayment = {
  id: string;
  customer_id: string | null;
  invoice_id: string | null;
  amount: number;
  payment_date: string | null;
  direction: string;
  expected_date: string | null;
};

export type TwinCustomer = { id: string; name: string; payment_terms_days: number };

export type TwinInput = {
  businessId: string;
  currency: string;
  asOf: string; // YYYY-MM-DD
  horizonDays: number;
  openingCash: number | null;
  openingCashDate: string | null;
  /** Confirmed minimum safe-cash threshold, when the business has configured one. */
  safeCashThreshold?: number | null;
  customers: TwinCustomer[];
  invoices: TwinInvoice[];
  receivables: TwinReceivable[];
  expenses: TwinExpense[];
  payments: TwinPayment[];
  /**
   * Temporary what-if assumptions (C6 Stress Lab). Never persisted; when
   * omitted or all-zero the engine produces the untouched baseline.
   */
  scenario?: TwinScenario;
};

/** Scenario assumptions applied on top of confirmed data, in-memory only. */
export type TwinScenario = {
  /** Days to postpone every expected customer inflow (0–60). */
  paymentDelayDays: number;
  /** Percent change applied to expected inflow amounts (-30 to +20). */
  revenueShockPercent: number;
  /** Percent change applied to expected outflow amounts (-20 to +20). */
  expenseShockPercent: number;
};

export const BASELINE_SCENARIO: TwinScenario = {
  paymentDelayDays: 0,
  revenueShockPercent: 0,
  expenseShockPercent: 0,
};

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Number.isFinite(n) ? n : 0));
}

export function normalizeScenario(scenario?: TwinScenario | null): TwinScenario {
  if (!scenario) return BASELINE_SCENARIO;
  return {
    paymentDelayDays: Math.round(clamp(scenario.paymentDelayDays, 0, 60)),
    revenueShockPercent: clamp(scenario.revenueShockPercent, -30, 20),
    expenseShockPercent: clamp(scenario.expenseShockPercent, -20, 20),
  };
}

export type DataQualityFlag = {
  code: string;
  severity: "info" | "warning" | "critical";
  message: string;
  count?: number;
};

export type Availability<T> = { available: true; value: T } | { available: false; reason: string };

export type TwinState = ReturnType<typeof buildDigitalTwin>;

const DAY_MS = 86_400_000;

function toDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const d = new Date(`${String(value).slice(0, 10)}T00:00:00.000Z`);
  return Number.isNaN(d.getTime()) ? null : d;
}

function iso(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_MS);
}

function addMonths(date: Date, months: number): Date {
  const d = new Date(date.getTime());
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d;
}

function diffDays(a: Date, b: Date): number {
  return Math.round((a.getTime() - b.getTime()) / DAY_MS);
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

/** Canonical recurrence label; keeps stored variants ("one-time", "once") deterministic. */
function normalizeFrequency(raw: string): string {
  const value = String(raw ?? "").trim().toLowerCase().replace(/[\s-]+/g, "_");
  if (["one_time", "onetime", "once", "one_off", "oneoff", "single", "adhoc", "ad_hoc"].includes(value))
    return "one_time";
  if (["week", "weekly"].includes(value)) return "weekly";
  if (["month", "monthly"].includes(value)) return "monthly";
  if (["quarter", "quarterly"].includes(value)) return "quarterly";
  if (["year", "yearly", "annual", "annually"].includes(value)) return "yearly";
  return value;
}

const SETTLED_INVOICE = new Set(["paid", "cancelled", "written_off"]);
const SETTLED_RECEIVABLE = new Set(["paid", "received", "written_off", "cancelled"]);

/** Minimum samples before a payment-behaviour metric is considered meaningful. */
export const MIN_PAYMENT_SAMPLES = 5;
export const MIN_CUSTOMER_PAYMENT_SAMPLES = 3;

export function buildDigitalTwin(input: TwinInput) {
  const flags: DataQualityFlag[] = [];
  const addFlag = (f: DataQualityFlag) => flags.push(f);

  const scenario = normalizeScenario(input.scenario);
  const inflowFactor = 1 + scenario.revenueShockPercent / 100;
  const outflowFactor = 1 + scenario.expenseShockPercent / 100;

  const asOf = toDate(input.asOf) ?? new Date(Date.UTC(1970, 0, 1));
  const horizonDays = Math.max(1, Math.min(365, Math.round(input.horizonDays)));
  const horizonEnd = addDays(asOf, horizonDays);
  const customerById = new Map(input.customers.map((c) => [c.id, c]));
  const invoiceById = new Map(input.invoices.map((i) => [i.id, i]));

  // ---------------------------------------------------------------- behaviour
  const delays: number[] = [];
  const delaysByCustomer = new Map<string, number[]>();
  let onTime = 0;
  let late = 0;
  let paymentsWithoutReference = 0;

  for (const p of input.payments) {
    if (p.direction !== "in") continue;
    const paid = toDate(p.payment_date);
    if (!paid) continue;
    const invoice = p.invoice_id ? invoiceById.get(p.invoice_id) : undefined;
    const baseline = toDate(p.expected_date) ?? (invoice ? toDate(invoice.due_date) : null);
    if (!baseline) {
      paymentsWithoutReference++;
      continue;
    }
    const delay = diffDays(paid, baseline);
    delays.push(delay);
    if (delay > 0) late++;
    else onTime++;
    const customerId = p.customer_id ?? invoice?.customer_id ?? null;
    if (customerId) {
      const list = delaysByCustomer.get(customerId) ?? [];
      list.push(delay);
      delaysByCustomer.set(customerId, list);
    }
  }

  const sampleCount = delays.length;
  const sufficient = sampleCount >= MIN_PAYMENT_SAMPLES;
  const averageDelayDays = sufficient ? round2(delays.reduce((a, b) => a + b, 0) / sampleCount) : null;
  const medianDelayDays = sufficient ? round2(median(delays) ?? 0) : null;

  const customerBehaviour = [...delaysByCustomer.entries()]
    .map(([customerId, list]) => ({
      customerId,
      customerName: customerById.get(customerId)?.name ?? "Unknown customer",
      samples: list.length,
      averageDelayDays:
        list.length >= MIN_CUSTOMER_PAYMENT_SAMPLES
          ? round2(list.reduce((a, b) => a + b, 0) / list.length)
          : null,
      sufficientData: list.length >= MIN_CUSTOMER_PAYMENT_SAMPLES,
    }))
    .sort((a, b) => (b.averageDelayDays ?? -Infinity) - (a.averageDelayDays ?? -Infinity));

  const customerDelay = new Map(
    customerBehaviour
      .filter((c) => c.averageDelayDays !== null)
      .map((c) => [c.customerId, c.averageDelayDays!]),
  );

  const paymentBehaviour = {
    sampleCount,
    sufficientData: sufficient,
    averageDelayDays,
    medianDelayDays,
    onTimeCount: onTime,
    lateCount: late,
    onTimeRatio: sufficient ? round2(onTime / sampleCount) : null,
    byCustomer: customerBehaviour,
    unusablePayments: paymentsWithoutReference,
  };

  if (input.payments.length === 0) {
    addFlag({
      code: "no_payment_history",
      severity: "warning",
      message: "No payment history imported — payment-timing metrics are unavailable.",
    });
  } else if (!sufficient) {
    addFlag({
      code: "insufficient_payment_history",
      severity: "info",
      message: `Only ${sampleCount} comparable payment(s) — payment-timing metrics need at least ${MIN_PAYMENT_SAMPLES}.`,
      count: sampleCount,
    });
  }
  if (paymentsWithoutReference > 0) {
    addFlag({
      code: "payments_without_reference",
      severity: "info",
      message: "Some payments have no expected date or linked invoice and are excluded from timing metrics.",
      count: paymentsWithoutReference,
    });
  }

  /** Deterministic expected date for an unpaid invoice. */
  function expectedInvoiceDate(inv: TwinInvoice): { date: Date | null; basis: string } {
    const explicit = toDate(inv.expected_payment_date);
    if (explicit) return { date: explicit, basis: "expected_payment_date" };
    const due = toDate(inv.due_date);
    if (!due) return { date: null, basis: "missing_due_date" };
    const custDelay = inv.customer_id ? customerDelay.get(inv.customer_id) : undefined;
    if (custDelay !== undefined) {
      return { date: addDays(due, Math.round(custDelay)), basis: "due_date+customer_delay" };
    }
    if (averageDelayDays !== null) {
      return { date: addDays(due, Math.round(averageDelayDays)), basis: "due_date+business_delay" };
    }
    return { date: due, basis: "due_date" };
  }

  // -------------------------------------------------------------- receivables
  type OpenItem = {
    source: "invoice" | "receivable";
    id: string;
    reference: string;
    customerId: string | null;
    customerName: string;
    amount: number;
    dueDate: string | null;
    expectedDate: string | null;
    basis: string;
    overdueDays: number | null;
  };

  const openItems: OpenItem[] = [];
  let invoicesWithoutCustomer = 0;
  let invoicesWithoutDates = 0;

  for (const inv of input.invoices) {
    if (!inv.customer_id) invoicesWithoutCustomer++;
    if (!inv.due_date || !inv.issue_date) invoicesWithoutDates++;
    if (SETTLED_INVOICE.has((inv.status ?? "").toLowerCase()) || inv.paid_date) continue;
    const { date, basis } = expectedInvoiceDate(inv);
    const due = toDate(inv.due_date);
    openItems.push({
      source: "invoice",
      id: inv.id,
      reference: inv.invoice_number,
      customerId: inv.customer_id,
      customerName: inv.customer_id
        ? (customerById.get(inv.customer_id)?.name ?? "Unknown customer")
        : "Unlinked",
      amount: Number(inv.amount) || 0,
      dueDate: inv.due_date,
      expectedDate: date ? iso(date) : null,
      basis,
      overdueDays: due ? Math.max(0, diffDays(asOf, due)) : null,
    });
  }

  let receivablesWithoutInvoice = 0;
  let receivablesWithoutDate = 0;
  for (const r of input.receivables) {
    if (SETTLED_RECEIVABLE.has((r.status ?? "").toLowerCase())) continue;
    // Receivables linked to an invoice are already represented by that invoice.
    if (r.invoice_id && invoiceById.has(r.invoice_id)) continue;
    if (!r.invoice_id) receivablesWithoutInvoice++;
    const expected = toDate(r.expected_date);
    if (!expected) receivablesWithoutDate++;
    openItems.push({
      source: "receivable",
      id: r.id,
      reference: r.invoice_id ? "linked" : "standalone",
      customerId: r.customer_id,
      customerName: r.customer_id
        ? (customerById.get(r.customer_id)?.name ?? "Unknown customer")
        : "Unlinked",
      amount: Number(r.amount) || 0,
      dueDate: r.expected_date,
      expectedDate: expected ? iso(expected) : null,
      basis: expected ? "receivable_expected_date" : "missing_expected_date",
      overdueDays: expected ? Math.max(0, diffDays(asOf, expected)) : null,
    });
  }

  if (invoicesWithoutCustomer > 0) {
    addFlag({
      code: "invoices_without_customer",
      severity: "warning",
      message: "Some invoices have no linked customer — customer-level timing falls back to business averages.",
      count: invoicesWithoutCustomer,
    });
  }
  if (invoicesWithoutDates > 0) {
    addFlag({
      code: "invoices_missing_dates",
      severity: "warning",
      message: "Some invoices are missing an issue or due date.",
      count: invoicesWithoutDates,
    });
  }
  if (receivablesWithoutInvoice > 0) {
    addFlag({
      code: "receivables_without_invoice",
      severity: "info",
      message: "Some receivables are not linked to an invoice and are counted on their own.",
      count: receivablesWithoutInvoice,
    });
  }
  if (receivablesWithoutDate > 0) {
    addFlag({
      code: "receivables_missing_date",
      severity: "warning",
      message: "Some receivables have no expected date and are excluded from the projection.",
      count: receivablesWithoutDate,
    });
  }

  const outstandingTotal = round2(openItems.reduce((t, i) => t + i.amount, 0));
  const overdueTotal = round2(
    openItems.filter((i) => (i.overdueDays ?? 0) > 0).reduce((t, i) => t + i.amount, 0),
  );

  const byCustomerMap = new Map<string, { customerId: string | null; customerName: string; amount: number; count: number }>();
  for (const item of openItems) {
    const key = item.customerId ?? "__unlinked__";
    const entry = byCustomerMap.get(key) ?? {
      customerId: item.customerId,
      customerName: item.customerName,
      amount: 0,
      count: 0,
    };
    entry.amount = round2(entry.amount + item.amount);
    entry.count++;
    byCustomerMap.set(key, entry);
  }
  const receivablesByCustomer = [...byCustomerMap.values()].sort((a, b) => b.amount - a.amount);

  const receivables = {
    outstandingTotal,
    outstandingCount: openItems.length,
    outstandingInvoiceCount: openItems.filter((i) => i.source === "invoice").length,
    overdueTotal,
    byCustomer: receivablesByCustomer,
    items: [...openItems].sort((a, b) => (a.expectedDate ?? "9999").localeCompare(b.expectedDate ?? "9999")),
  };

  // ------------------------------------------------------------------ inflows
  type Movement = { date: string; amount: number; label: string; kind: "inflow" | "outflow" };
  const movements: Movement[] = [];
  let unscheduledInflow = 0;

  for (const item of openItems) {
    const expectedRaw = toDate(item.expectedDate);
    const scenarioAmount = round2(item.amount * inflowFactor);
    if (!expectedRaw) {
      unscheduledInflow = round2(unscheduledInflow + scenarioAmount);
      continue;
    }
    // Scenario-only postponement of expected customer inflows.
    const expected = scenario.paymentDelayDays ? addDays(expectedRaw, scenario.paymentDelayDays) : expectedRaw;
    // Anything already expected in the past is treated as due immediately today.
    const date = expected < asOf ? asOf : expected;
    if (date > horizonEnd) continue;
    movements.push({
      date: iso(date),
      amount: scenarioAmount,
      label: item.source === "invoice" ? `Invoice ${item.reference}` : `Receivable — ${item.customerName}`,
      kind: "inflow",
    });
  }

  // ----------------------------------------------------------------- outflows
  const recurringFrequencies = new Set(["weekly", "monthly", "quarterly", "yearly"]);
  let expensesWithoutDate = 0;
  let recurringMonthly = 0;

  for (const e of input.expenses) {
    const amount = round2((Number(e.amount) || 0) * outflowFactor);
    const freq = normalizeFrequency(e.frequency ?? "");
    // `is_active` only switches recurrence off; a dated one-off outflow still happens.
    if (!e.is_active && recurringFrequencies.has(freq)) continue;
    const start = toDate(e.next_due_date);
    if (!start) {
      expensesWithoutDate++;
      continue;
    }
    if (freq === "monthly") recurringMonthly += amount;
    else if (freq === "weekly") recurringMonthly += (amount * 52) / 12;
    else if (freq === "quarterly") recurringMonthly += amount / 3;
    else if (freq === "yearly") recurringMonthly += amount / 12;

    if (!recurringFrequencies.has(freq)) {
      if (start >= asOf && start <= horizonEnd) {
        movements.push({ date: iso(start), amount, label: e.name, kind: "outflow" });
      }
      continue;
    }

    let cursor = start;
    let guard = 0;
    // Roll a past start date forward to the first occurrence on/after asOf.
    while (cursor < asOf && guard < 500) {
      cursor = nextOccurrence(cursor, freq);
      guard++;
    }
    while (cursor <= horizonEnd && guard < 500) {
      movements.push({ date: iso(cursor), amount, label: e.name, kind: "outflow" });
      cursor = nextOccurrence(cursor, freq);
      guard++;
    }
  }

  if (expensesWithoutDate > 0) {
    addFlag({
      code: "expenses_missing_date",
      severity: "warning",
      message: "Some active expenses have no date and are excluded from the projection.",
      count: expensesWithoutDate,
    });
  }

  function nextOccurrence(date: Date, freq: string): Date {
    if (freq === "weekly") return addDays(date, 7);
    if (freq === "monthly") return addMonths(date, 1);
    if (freq === "quarterly") return addMonths(date, 3);
    return addMonths(date, 12);
  }

  const expectedInflows = round2(
    movements.filter((m) => m.kind === "inflow").reduce((t, m) => t + m.amount, 0),
  );
  const expectedOutflows = round2(
    movements.filter((m) => m.kind === "outflow").reduce((t, m) => t + m.amount, 0),
  );
  const netMovement = round2(expectedInflows - expectedOutflows);

  if (unscheduledInflow > 0) {
    addFlag({
      code: "unscheduled_inflows",
      severity: "warning",
      message: "Receivables without a usable date are excluded from expected inflows.",
    });
  }

  // ------------------------------------------------------------ cash position
  const openingCash = input.openingCash;
  const cashAvailable = openingCash !== null && openingCash !== undefined;
  if (!cashAvailable) {
    addFlag({
      code: "missing_opening_cash",
      severity: "critical",
      message: "No confirmed starting cash balance — the projected cash position cannot be calculated.",
    });
  }

  const dailyIn = new Map<string, number>();
  const dailyOut = new Map<string, number>();
  for (const m of movements) {
    const target = m.kind === "inflow" ? dailyIn : dailyOut;
    target.set(m.date, round2((target.get(m.date) ?? 0) + m.amount));
  }

  const timeline: Array<{
    date: string;
    inflow: number;
    outflow: number;
    net: number;
    cumulativeNet: number;
    balance: number | null;
  }> = [];
  let cumulative = 0;
  for (let i = 0; i <= horizonDays; i++) {
    const date = iso(addDays(asOf, i));
    const inflow = dailyIn.get(date) ?? 0;
    const outflow = dailyOut.get(date) ?? 0;
    const net = round2(inflow - outflow);
    cumulative = round2(cumulative + net);
    timeline.push({
      date,
      inflow,
      outflow,
      net,
      cumulativeNet: cumulative,
      balance: cashAvailable ? round2(openingCash! + cumulative) : null,
    });
  }

  const weekly: Array<{ weekStart: string; inflow: number; outflow: number; net: number; endingBalance: number | null }> = [];
  for (let i = 0; i < timeline.length; i += 7) {
    const chunk = timeline.slice(i, i + 7);
    const inflow = round2(chunk.reduce((t, d) => t + d.inflow, 0));
    const outflow = round2(chunk.reduce((t, d) => t + d.outflow, 0));
    weekly.push({
      weekStart: chunk[0]!.date,
      inflow,
      outflow,
      net: round2(inflow - outflow),
      endingBalance: chunk[chunk.length - 1]!.balance,
    });
  }

  let lowest: { date: string; balance: number } | null = null;
  if (cashAvailable) {
    for (const day of timeline) {
      if (lowest === null || day.balance! < lowest.balance) {
        lowest = { date: day.date, balance: day.balance! };
      }
    }
  }

  const closingBalance = cashAvailable ? timeline[timeline.length - 1]!.balance : null;

  const totalRecords =
    input.customers.length +
    input.invoices.length +
    input.receivables.length +
    input.expenses.length +
    input.payments.length;

  return {
    businessId: input.businessId,
    currency: input.currency,
    scenario,
    asOf: input.asOf,
    horizonDays,
    horizonEnd: iso(horizonEnd),
    hasData: totalRecords > 0,
    counts: {
      customers: input.customers.length,
      invoices: input.invoices.length,
      receivables: input.receivables.length,
      expenses: input.expenses.length,
      payments: input.payments.length,
    },
    startingCash: cashAvailable
      ? ({ available: true, value: round2(openingCash!) } as Availability<number>)
      : ({
          available: false,
          reason: "No confirmed starting cash balance for this business.",
        } as Availability<number>),
    startingCashDate: input.openingCashDate,
    safeCashThreshold:
      input.safeCashThreshold === null || input.safeCashThreshold === undefined
        ? null
        : round2(input.safeCashThreshold),
    receivables,
    inflows: {
      expectedTotal: expectedInflows,
      unscheduledTotal: unscheduledInflow,
      count: movements.filter((m) => m.kind === "inflow").length,
    },
    outflows: {
      expectedTotal: expectedOutflows,
      recurringMonthly: round2(recurringMonthly),
      count: movements.filter((m) => m.kind === "outflow").length,
      upcoming: movements
        .filter((m) => m.kind === "outflow")
        .sort((a, b) => a.date.localeCompare(b.date))
        .slice(0, 10),
    },
    netMovement,
    projectedClosingBalance: closingBalance,
    lowestProjectedCash: lowest,
    timeline,
    weekly,
    paymentBehaviour,
    dataQuality: {
      flags,
      criticalCount: flags.filter((f) => f.severity === "critical").length,
      warningCount: flags.filter((f) => f.severity === "warning").length,
    },
  };
}
