import { normalizeHeader } from "./csv";
import {
  DATASET_ORDER,
  DATASETS,
  emptyRow,
  normalizeSelectValue,
  type DatasetKey,
  type ImportRow,
} from "./datasets";
import { buildDemoRows } from "./demo";

/** Single unified CSV column set — one template covers all five record types. */
export const UNIFIED_COLUMNS = [
  "record_type",
  "customer_name",
  "contact_name",
  "email",
  "phone",
  "payment_terms_days",
  "risk_tier",
  "invoice_number",
  "description",
  "amount",
  "issue_date",
  "due_date",
  "next_due_date",
  "expected_date",
  "payment_date",
  "status",
  "frequency",
  "category",
  "direction",
  "is_active",
  "notes",
] as const;

export type UnifiedColumn = (typeof UNIFIED_COLUMNS)[number];

export const COLUMN_ALIASES: Record<UnifiedColumn, string[]> = {
  record_type: ["type", "row_type", "category_type", "data_type"],
  customer_name: ["customer", "client", "party"],
  contact_name: ["contact"],
  email: ["email_address"],
  phone: ["mobile", "phone_number"],
  payment_terms_days: ["terms", "payment_terms", "credit_days"],
  risk_tier: ["risk"],
  invoice_number: ["invoice_no", "invoice", "bill_number"],
  description: ["particulars", "expense_name", "name", "details"],
  amount: ["value", "amount_inr", "amount_rs"],
  issue_date: ["invoice_date"],
  due_date: [],
  next_due_date: ["expense_date", "expense_due_date", "schedule_date"],
  expected_date: ["expected_payment_date"],
  payment_date: ["paid_date", "actual_payment_date"],
  status: ["state"],
  frequency: ["recurrence"],
  category: ["expense_category"],
  direction: ["in_out", "flow"],
  is_active: ["active", "recurring"],
  notes: ["remarks", "comment"],
};

/** record_type value → dataset (deterministic, no AI). */
const TYPE_MAP: Record<string, DatasetKey> = {
  customer: "customers",
  customers: "customers",
  invoice: "invoices",
  invoices: "invoices",
  sales_invoice: "invoices",
  receivable: "receivables",
  receivables: "receivables",
  expense: "expenses",
  expenses: "expenses",
  payable: "expenses",
  payables: "expenses",
  payment: "payments",
  payments: "payments",
  payment_history: "payments",
};

/** Which unified column feeds which dataset field. */
const FIELD_SOURCES: Record<DatasetKey, Record<string, UnifiedColumn>> = {
  customers: {
    name: "customer_name",
    contact_name: "contact_name",
    email: "email",
    phone: "phone",
    payment_terms_days: "payment_terms_days",
    risk_tier: "risk_tier",
  },
  invoices: {
    customer: "customer_name",
    invoice_number: "invoice_number",
    amount: "amount",
    issue_date: "issue_date",
    due_date: "due_date",
    expected_payment_date: "expected_date",
    status: "status",
    description: "description",
  },
  receivables: {
    customer: "customer_name",
    invoice_number: "invoice_number",
    amount: "amount",
    expected_date: "expected_date",
    status: "status",
    notes: "notes",
  },
  expenses: {
    name: "description",
    amount: "amount",
    frequency: "frequency",
    category: "category",
    next_due_date: "next_due_date",
    is_active: "is_active",
  },
  payments: {
    customer: "customer_name",
    invoice_number: "invoice_number",
    amount: "amount",
    expected_date: "expected_date",
    payment_date: "payment_date",
    direction: "direction",
    description: "description",
  },
};

/**
 * When a dedicated column is absent from the uploaded file, fall back to a
 * compatible one (keeps older single-`due_date` templates importable).
 */
const FIELD_FALLBACKS: Partial<Record<DatasetKey, Record<string, UnifiedColumn>>> = {
  expenses: { next_due_date: "due_date" },
};

export type UnifiedParseResult = {
  byDataset: Record<DatasetKey, ImportRow[]>;
  /** CSV rows whose record_type was missing or unrecognised. */
  skipped: Array<{ line: number; reason: string }>;
  matchedColumns: number;
  hasTypeColumn: boolean;
};

export function emptyByDataset(): Record<DatasetKey, ImportRow[]> {
  return {
    customers: [],
    invoices: [],
    receivables: [],
    expenses: [],
    payments: [],
  };
}

export function parseUnified(headers: string[], rawRows: string[][]): UnifiedParseResult {
  const normalized = headers.map(normalizeHeader);
  const indexByColumn = new Map<UnifiedColumn, number>();
  let matchedColumns = 0;

  for (const column of UNIFIED_COLUMNS) {
    const candidates = [column, ...COLUMN_ALIASES[column]].map(normalizeHeader);
    const idx = normalized.findIndex((h) => candidates.includes(h));
    if (idx >= 0) {
      indexByColumn.set(column, idx);
      matchedColumns++;
    }
  }

  const byDataset = emptyByDataset();
  const skipped: UnifiedParseResult["skipped"] = [];
  const typeIndex = indexByColumn.get("record_type");

  rawRows.forEach((cells, i) => {
    const line = i + 2; // header is line 1
    if (cells.every((c) => (c ?? "").trim() === "")) return;
    const rawType = typeIndex === undefined ? "" : (cells[typeIndex] ?? "").trim();
    const dataset = TYPE_MAP[normalizeHeader(rawType)];
    if (!dataset) {
      skipped.push({
        line,
        reason: rawType
          ? `Unknown record type "${rawType}".`
          : "Missing record_type — expected customer, invoice, receivable, expense or payment.",
      });
      return;
    }
    const row = emptyRow(dataset);
    for (const [field, column] of Object.entries(FIELD_SOURCES[dataset])) {
      const fallback = FIELD_FALLBACKS[dataset]?.[field];
      const idx =
        indexByColumn.get(column) ??
        (fallback !== undefined ? indexByColumn.get(fallback) : undefined);
      if (idx === undefined) continue;
      const raw = (cells[idx] ?? "").trim();
      const spec = DATASETS[dataset].fields.find((f) => f.key === field);
      // Dropdown-backed values are canonicalised at parse time so the review
      // dropdown shows — and confirm persists — exactly one vocabulary.
      row[field] = raw && spec?.type === "select" ? normalizeSelectValue(field, raw) : raw;
    }
    byDataset[dataset].push(row);
  });

  return { byDataset, skipped, matchedColumns, hasTypeColumn: typeIndex !== undefined };
}

const RECORD_TYPE_LABEL: Record<DatasetKey, string> = {
  customers: "customer",
  invoices: "invoice",
  receivables: "receivable",
  expenses: "expense",
  payments: "payment",
};

/** Convert dataset rows back into unified CSV rows (used for the template). */
export function toUnifiedCsvRows(byDataset: Record<DatasetKey, ImportRow[]>): string[][] {
  const out: string[][] = [];
  for (const dataset of DATASET_ORDER) {
    const sources = FIELD_SOURCES[dataset];
    for (const row of byDataset[dataset]) {
      const cells = UNIFIED_COLUMNS.map((column) => {
        if (column === "record_type") return RECORD_TYPE_LABEL[dataset];
        const field = Object.keys(sources).find((f) => sources[f] === column);
        return field ? (row[field] ?? "") : "";
      });
      out.push(cells);
    }
  }
  return out;
}

/** Full demo dataset expressed as unified rows. */
export function buildUnifiedDemo(today = new Date()): Record<DatasetKey, ImportRow[]> {
  const out = emptyByDataset();
  for (const dataset of DATASET_ORDER) out[dataset] = buildDemoRows(dataset, today);
  return out;
}

/** A small, illustrative unified template (a few rows of each type). */
export function buildTemplateCsvRows(): string[][] {
  const demo = buildUnifiedDemo();
  const trimmed = emptyByDataset();
  for (const dataset of DATASET_ORDER) trimmed[dataset] = demo[dataset].slice(0, 3);
  return toUnifiedCsvRows(trimmed);
}
