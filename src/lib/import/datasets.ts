export type DatasetKey = "customers" | "invoices" | "receivables" | "expenses" | "payments";

export type FieldType = "text" | "number" | "date" | "select" | "boolean";

export type FieldSpec = {
  key: string;
  label: string;
  type: FieldType;
  required?: boolean;
  options?: string[];
  help?: string;
  /** Alternative CSV header names accepted for this field. */
  aliases?: string[];
};

export type DatasetSpec = {
  key: DatasetKey;
  label: string;
  description: string;
  fields: FieldSpec[];
};

export const DATASETS: Record<DatasetKey, DatasetSpec> = {
  customers: {
    key: "customers",
    label: "Customers",
    description: "Who owes you money. Import these first — invoices reference customers by name.",
    fields: [
      { key: "name", label: "Customer", type: "text", required: true, aliases: ["customer", "customer_name"] },
      { key: "contact_name", label: "Contact", type: "text", aliases: ["contact"] },
      { key: "email", label: "Email", type: "text" },
      { key: "phone", label: "Phone", type: "text" },
      {
        key: "payment_terms_days",
        label: "Terms (days)",
        type: "number",
        help: "Agreed payment window in days",
        aliases: ["terms", "payment_terms"],
      },
      { key: "risk_tier", label: "Risk tier", type: "select", options: ["low", "medium", "high"] },
    ],
  },
  invoices: {
    key: "invoices",
    label: "Invoices",
    description: "Issued invoices with amounts and due dates.",
    fields: [
      { key: "customer", label: "Customer", type: "text", required: true, aliases: ["customer_name"] },
      { key: "invoice_number", label: "Invoice no.", type: "text", required: true, aliases: ["invoice_no", "number"] },
      { key: "amount", label: "Amount (₹)", type: "number", required: true },
      { key: "issue_date", label: "Invoice date", type: "date", required: true, aliases: ["invoice_date", "date"] },
      { key: "due_date", label: "Due date", type: "date", required: true },
      {
        key: "expected_payment_date",
        label: "Expected payment",
        type: "date",
        help: "When you realistically expect payment",
        aliases: ["expected_date"],
      },
      {
        key: "status",
        label: "Status",
        type: "select",
        options: ["outstanding", "partially_paid", "paid", "overdue"],
      },
      { key: "description", label: "Description", type: "text" },
    ],
  },
  receivables: {
    key: "receivables",
    label: "Receivables",
    description: "Expected inflows, optionally linked to an invoice.",
    fields: [
      { key: "customer", label: "Customer", type: "text", required: true, aliases: ["customer_name"] },
      { key: "invoice_number", label: "Invoice no.", type: "text", aliases: ["invoice_no"] },
      { key: "amount", label: "Amount (₹)", type: "number", required: true },
      { key: "expected_date", label: "Expected date", type: "date", required: true },
      {
        key: "status",
        label: "Status",
        type: "select",
        options: ["outstanding", "partially_paid", "paid", "written_off"],
      },

      { key: "notes", label: "Notes", type: "text" },
    ],
  },
  expenses: {
    key: "expenses",
    label: "Expenses",
    description: "Recurring and one-off outflows.",
    fields: [
      { key: "name", label: "Description", type: "text", required: true, aliases: ["description"] },
      { key: "amount", label: "Amount (₹)", type: "number", required: true },
      {
        key: "frequency",
        label: "Recurrence",
        type: "select",
        required: true,
        options: ["one_time", "weekly", "monthly", "quarterly", "yearly"],
      },
      { key: "category", label: "Category", type: "text" },
      { key: "next_due_date", label: "Expense date", type: "date", required: true, aliases: ["expense_date", "due_date"] },
      { key: "is_active", label: "Active", type: "boolean", aliases: ["recurring", "active"] },
    ],
  },
  payments: {
    key: "payments",
    label: "Payment history",
    description: "Payments actually received or made — used to learn payment behaviour.",
    fields: [
      { key: "customer", label: "Customer", type: "text", aliases: ["customer_name"] },
      { key: "invoice_number", label: "Invoice no.", type: "text", aliases: ["invoice_no"] },
      { key: "amount", label: "Amount (₹)", type: "number", required: true },
      { key: "expected_date", label: "Expected date", type: "date" },
      { key: "payment_date", label: "Actual payment date", type: "date", required: true, aliases: ["paid_date", "date"] },
      { key: "direction", label: "Direction", type: "select", options: ["in", "out"] },
      { key: "description", label: "Notes", type: "text", aliases: ["notes"] },
    ],
  },
};

export const DATASET_ORDER: DatasetKey[] = [
  "customers",
  "invoices",
  "receivables",
  "expenses",
  "payments",
];

export type ImportRow = Record<string, string>;

export type RowIssue = {
  field: string;
  message: string;
  level: "error" | "warning";
};

export type ValidatedRow = {
  index: number;
  values: ImportRow;
  issues: RowIssue[];
};

export type ValidationContext = {
  /** Customer names already present for the business (lowercased). */
  knownCustomers?: string[];
  /** Invoice numbers already present for the business (lowercased). */
  knownInvoiceNumbers?: string[];
};

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function normalizeDate(raw: string): string | null {
  const value = raw.trim();
  if (!value) return null;
  if (ISO_DATE.test(value)) {
    const d = new Date(`${value}T00:00:00Z`);
    if (Number.isNaN(d.getTime())) return null;
    const [y, m, day] = value.split("-").map(Number);
    if (d.getUTCFullYear() !== y || d.getUTCMonth() + 1 !== m || d.getUTCDate() !== day) return null;
    return value;
  }
  const dmy = value.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmy) {
    const [, d, m, y] = dmy;
    const iso = `${y}-${m!.padStart(2, "0")}-${d!.padStart(2, "0")}`;
    return ISO_DATE.test(iso) && !Number.isNaN(new Date(`${iso}T00:00:00Z`).getTime()) ? iso : null;
  }
  return null;
}

export function normalizeAmount(raw: string): number | null {
  const value = raw.trim().replace(/[₹,\s]/g, "");
  if (!value) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

export function normalizeBoolean(raw: string): boolean {
  return ["true", "yes", "y", "1", "active", "recurring"].includes(raw.trim().toLowerCase());
}

/**
 * Canonicalises how people actually write recurrence in a spreadsheet
 * ("one-time", "One Time", "once") so a non-recurring expense is never
 * silently stored as a monthly recurring cost.
 */
export function normalizeFrequency(raw: string): string {
  const value = raw.trim().toLowerCase().replace(/[\s-]+/g, "_");
  const map: Record<string, string> = {
    one_time: "one_time",
    onetime: "one_time",
    once: "one_time",
    one_off: "one_time",
    oneoff: "one_time",
    single: "one_time",
    adhoc: "one_time",
    ad_hoc: "one_time",
    week: "weekly",
    weekly: "weekly",
    month: "monthly",
    monthly: "monthly",
    quarter: "quarterly",
    quarterly: "quarterly",
    year: "yearly",
    yearly: "yearly",
    annual: "yearly",
    annually: "yearly",
  };
  return map[value] ?? value;
}

/**
 * Canonical status vocabulary. Spreadsheet synonyms ("pending", "received")
 * are mapped onto the exact values the CashTwin UI and engine use, so a value
 * is never silently stored as something the app does not understand.
 */
const STATUS_ALIASES: Record<string, string> = {
  pending: "outstanding",
  open: "outstanding",
  unpaid: "outstanding",
  due: "outstanding",
  partially_received: "partially_paid",
  part_paid: "partially_paid",
  partial: "partially_paid",
  received: "paid",
  settled: "paid",
  cleared: "paid",
  past_due: "overdue",
  late: "overdue",
  writeoff: "written_off",
  write_off: "written_off",
  bad_debt: "written_off",
};

export function normalizeStatus(raw: string): string {
  const value = raw.trim().toLowerCase().replace(/[\s-]+/g, "_");
  return STATUS_ALIASES[value] ?? value;
}

/** Canonicalises any dropdown-backed value for a given field key. */
export function normalizeSelectValue(fieldKey: string, raw: string): string {
  if (fieldKey === "frequency") return normalizeFrequency(raw);
  if (fieldKey === "status") return normalizeStatus(raw);
  return raw.trim().toLowerCase();
}



export function emptyRow(dataset: DatasetKey): ImportRow {
  const row: ImportRow = {};
  for (const f of DATASETS[dataset].fields) row[f.key] = "";
  return row;
}

/** Deterministic validation shared by the browser and the server. */
export function validateRows(
  dataset: DatasetKey,
  rows: ImportRow[],
  context: ValidationContext = {},
): ValidatedRow[] {
  const spec = DATASETS[dataset];
  const knownCustomers = new Set((context.knownCustomers ?? []).map((c) => c.toLowerCase()));
  const knownInvoices = new Set((context.knownInvoiceNumbers ?? []).map((c) => c.toLowerCase()));
  const seenInvoiceNumbers = new Map<string, number>();
  const seenCustomerNames = new Map<string, number>();

  return rows.map((values, index) => {
    const issues: RowIssue[] = [];
    const push = (field: string, message: string, level: RowIssue["level"] = "error") =>
      issues.push({ field, message, level });

    for (const field of spec.fields) {
      const raw = (values[field.key] ?? "").trim();

      if (field.required && !raw) {
        push(field.key, `${field.label} is required.`);
        continue;
      }
      if (!raw) continue;

      if (field.type === "number") {
        const n = normalizeAmount(raw);
        if (n === null) push(field.key, `"${raw}" is not a valid number.`);
        else if (n < 0) push(field.key, `${field.label} cannot be negative.`);
        else if (field.key === "amount" && n === 0)
          push(field.key, "Amount is zero — confirm this is intentional.", "warning");
      }

      if (field.type === "date" && normalizeDate(raw) === null) {
        push(field.key, `"${raw}" is not a valid date. Use YYYY-MM-DD or DD/MM/YYYY.`);
      }

      if (field.type === "select" && field.options) {
        const normalized = normalizeSelectValue(field.key, raw);
        if (!field.options.includes(normalized)) {
          push(
            field.key,
            `"${raw}" is not a supported ${field.label.toLowerCase()}. Valid options: ${field.options.join(", ")}.`,
          );
        } else if (normalized !== raw.trim().toLowerCase()) {
          push(field.key, `Read as "${normalized}".`, "warning");
        }
      }

    }

    if (dataset === "customers") {
      const name = (values["name"] ?? "").trim().toLowerCase();
      if (name) {
        if (seenCustomerNames.has(name)) {
          push("name", `Duplicate of row ${(seenCustomerNames.get(name) ?? 0) + 1} in this file.`);
        } else {
          seenCustomerNames.set(name, index);
        }
        if (knownCustomers.has(name)) {
          push("name", "This customer already exists and will be updated, not duplicated.", "warning");
        }
      }
    }

    if (dataset === "invoices") {
      const num = (values["invoice_number"] ?? "").trim().toLowerCase();
      if (num) {
        if (seenInvoiceNumbers.has(num)) {
          push("invoice_number", `Duplicate invoice number (also row ${(seenInvoiceNumbers.get(num) ?? 0) + 1}).`);
        } else {
          seenInvoiceNumbers.set(num, index);
        }
        if (knownInvoices.has(num)) push("invoice_number", "This invoice number already exists.");
      }
      const customer = (values["customer"] ?? "").trim().toLowerCase();
      if (customer && !knownCustomers.has(customer)) {
        push("customer", "Unknown customer — import or add this customer first.");
      }
      const issue = normalizeDate(values["issue_date"] ?? "");
      const due = normalizeDate(values["due_date"] ?? "");
      if (issue && due && due < issue) push("due_date", "Due date is before the invoice date.");
      const expected = normalizeDate(values["expected_payment_date"] ?? "");
      if (expected && issue && expected < issue)
        push("expected_payment_date", "Expected payment is before the invoice date.");
    }

    if (dataset === "receivables" || dataset === "payments") {
      const customer = (values["customer"] ?? "").trim().toLowerCase();
      if (customer && !knownCustomers.has(customer)) {
        push("customer", "Unknown customer — import or add this customer first.");
      }
      const inv = (values["invoice_number"] ?? "").trim().toLowerCase();
      if (inv && !knownInvoices.has(inv)) {
        push("invoice_number", "No invoice with this number — leave blank or fix the reference.");
      }
    }

    if (dataset === "payments") {
      const expected = normalizeDate(values["expected_date"] ?? "");
      const actual = normalizeDate(values["payment_date"] ?? "");
      if (expected && actual) {
        const delay = Math.round(
          (Date.parse(`${actual}T00:00:00Z`) - Date.parse(`${expected}T00:00:00Z`)) / 86400000,
        );
        if (delay > 0) push("payment_date", `Paid ${delay} days late.`, "warning");
      }
    }

    return { index, values, issues };
  });
}

export function rowHasError(row: ValidatedRow): boolean {
  return row.issues.some((i) => i.level === "error");
}

export function paymentDelayDays(values: ImportRow): number | null {
  const expected = normalizeDate(values["expected_date"] ?? "");
  const actual = normalizeDate(values["payment_date"] ?? "");
  if (!expected || !actual) return null;
  return Math.round(
    (Date.parse(`${actual}T00:00:00Z`) - Date.parse(`${expected}T00:00:00Z`)) / 86400000,
  );
}
