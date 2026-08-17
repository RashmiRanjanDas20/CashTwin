import { DATASETS } from "./datasets";
import { UNIFIED_COLUMNS, buildTemplateCsvRows, type UnifiedColumn } from "./unified";

/** Columns that must be filled for at least one record type. */
export const REQUIRED_COLUMNS: UnifiedColumn[] = [
  "record_type",
  "customer_name",
  "invoice_number",
  "description",
  "amount",
  "issue_date",
  "due_date",
  "next_due_date",
  "expected_date",
  "payment_date",
  "frequency",
];

export const RECORD_TYPES = ["customer", "invoice", "receivable", "expense", "payment"];

/** Allowed values, taken directly from the CashTwin review UI field specs. */
export const ALLOWED = {
  invoiceStatus: DATASETS.invoices.fields.find((f) => f.key === "status")!.options!,
  receivableStatus: DATASETS.receivables.fields.find((f) => f.key === "status")!.options!,
  frequency: DATASETS.expenses.fields.find((f) => f.key === "frequency")!.options!,
  direction: DATASETS.payments.fields.find((f) => f.key === "direction")!.options!,
  riskTier: DATASETS.customers.fields.find((f) => f.key === "risk_tier")!.options!,
};

const ALL_STATUSES = [...new Set([...ALLOWED.invoiceStatus, ...ALLOWED.receivableStatus])];

/** Column guidance rendered on the Instructions sheet (kept out of cell comments,
 * which some spreadsheet apps rewrite in ways other readers cannot parse). */
const COLUMN_NOTES: Partial<Record<UnifiedColumn, string>> = {
  record_type: "customer | invoice | receivable | expense | payment",
  customer_name: "Required for customer, invoice and receivable rows. Must match a customer row.",
  invoice_number: "Required for invoice rows. Unique per business.",
  description: "Invoice description, or the expense name for expense rows (required for expenses).",
  amount: "Required for invoice, receivable, expense and payment rows. Numbers only.",
  issue_date: "Invoice date (YYYY-MM-DD). Required for invoices.",
  due_date: "Invoice due date (YYYY-MM-DD). Required for invoices.",
  next_due_date: "Expense date — the date the expense hits cash. Required for expenses.",
  expected_date: "Expected payment date for invoices, receivables and payments.",
  payment_date: "Actual payment date. Required for payment rows.",
  status: `Invoices: ${ALLOWED.invoiceStatus.join(", ")}. Receivables: ${ALLOWED.receivableStatus.join(", ")}.`,
  frequency: `Expense recurrence — required for expenses: ${ALLOWED.frequency.join(", ")}.`,
  direction: `Payment direction: ${ALLOWED.direction.join(", ")}.`,
  risk_tier: `Customer risk tier: ${ALLOWED.riskTier.join(", ")}.`,
  is_active: "TRUE or FALSE — whether a recurring expense is still active.",
  payment_terms_days: "Agreed payment window in days (e.g. 30).",
};

const INSTRUCTIONS: string[][] = [
  ["CashTwin financial data template"],
  [],
  ["How to use"],
  ["1", "Fill the Data sheet. One row per record. Leave unused columns blank."],
  ["2", "Set record_type on every row — it decides which CashTwin section the row becomes."],
  ["3", "Import customer rows together with (or before) their invoices, receivables and payments."],
  ["4", "Upload the file in CashTwin → Financial Data, then review, correct and confirm."],
  ["5", "Rows with errors stay in review and remain editable — nothing is dropped silently."],
  [],
  ["Dates", "Use YYYY-MM-DD (e.g. 2026-08-19). DD/MM/YYYY is also accepted."],
  ["Amounts", "Plain numbers in ₹, no currency symbol needed (e.g. 250000)."],
  [],
  ["Record types and required fields"],
  ["customer", "customer_name (payment_terms_days, risk_tier, contact_name, email, phone optional)"],
  ["invoice", "customer_name, invoice_number, amount, issue_date, due_date (expected_date, status, description optional)"],
  ["receivable", "customer_name, amount, expected_date (invoice_number, status, notes optional)"],
  ["expense", "description, amount, frequency, next_due_date (category, is_active optional)"],
  ["payment", "amount, payment_date (customer_name, invoice_number, expected_date, direction, description optional)"],
  [],
  ["Accepted values"],
  ["Invoice status", ALLOWED.invoiceStatus.join(" | ")],
  ["Receivable status", ALLOWED.receivableStatus.join(" | ")],
  ["Expense frequency", ALLOWED.frequency.join(" | ")],
  ["Payment direction", ALLOWED.direction.join(" | ")],
  ["Customer risk tier", ALLOWED.riskTier.join(" | ")],
  [],
  ["Relationships"],
  ["", "Invoices, receivables and payments reference a customer by customer_name (exact match)."],
  ["", "Receivables and payments may reference an invoice by invoice_number."],
  ["", "Invoice numbers must be unique — duplicates are flagged during review."],
  [],
  ["Fixing errors"],
  ["", "Every field shown in review is editable. Correct the highlighted cell and confirm."],
  ["", "The corrected value — not the original file value — is what CashTwin stores and forecasts."],
  [],
  ["Note", "The Examples sheet is illustrative only. It is never imported."],
  [],
  ["Column guide"],
];

/** Builds the customer-facing .xlsx template: blank Data sheet + Instructions + Examples. */
export async function buildTemplateWorkbook(): Promise<Blob> {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = "CashTwin";
  wb.created = new Date();

  const info = wb.addWorksheet("Instructions");
  info.columns = [{ width: 22 }, { width: 110 }];
  const rows = [
    ...INSTRUCTIONS,
    ...UNIFIED_COLUMNS.map((c) => [c, COLUMN_NOTES[c] ?? "Optional."]),
  ];
  rows.forEach((row) => {
    const added = info.addRow(row);
    if (row.length === 1 && row[0]) added.font = { bold: true, size: 12 };
  });

  const data = wb.addWorksheet("Data");
  data.columns = UNIFIED_COLUMNS.map((c) => ({ key: c, width: Math.max(14, c.length + 4) }));
  const header = data.addRow([...UNIFIED_COLUMNS]);
  header.font = { bold: true };
  header.height = 22;
  UNIFIED_COLUMNS.forEach((column, i) => {
    const cell = header.getCell(i + 1);
    const required = REQUIRED_COLUMNS.includes(column);
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: required ? "FFDCE9FB" : "FFF1F1F1" },
    };
    cell.border = { bottom: { style: "thin", color: { argb: "FFBFBFBF" } } };
  });
  data.views = [{ state: "frozen", ySplit: 1 }];

  const lists: Partial<Record<UnifiedColumn, string[]>> = {
    record_type: RECORD_TYPES,
    status: ALL_STATUSES,
    frequency: ALLOWED.frequency,
    direction: ALLOWED.direction,
    risk_tier: ALLOWED.riskTier,
    is_active: ["TRUE", "FALSE"],
  };
  const dateColumns: UnifiedColumn[] = [
    "issue_date",
    "due_date",
    "next_due_date",
    "expected_date",
    "payment_date",
  ];

  const LAST_ROW = 500;
  UNIFIED_COLUMNS.forEach((column, i) => {
    const letter = data.getColumn(i + 1).letter;
    const options = lists[column];
    for (let r = 2; r <= LAST_ROW; r++) {
      const cell = data.getCell(`${letter}${r}`);
      if (options) {
        cell.dataValidation = {
          type: "list",
          allowBlank: true,
          formulae: [`"${options.join(",")}"`],
          showErrorMessage: true,
          errorTitle: "Value not supported",
          error: `Use one of: ${options.join(", ")}`,
        };
      }
      if (dateColumns.includes(column)) cell.numFmt = "yyyy-mm-dd";
      if (column === "amount" || column === "payment_terms_days") cell.numFmt = "#,##0";
    }
  });

  const examples = wb.addWorksheet("Examples");
  examples.addRow(["SAMPLE DATA — illustrative only. This sheet is never imported."]).font = {
    bold: true,
    color: { argb: "FFB45309" },
  };
  examples.addRow([]);
  const exHeader = examples.addRow([...UNIFIED_COLUMNS]);
  exHeader.font = { bold: true };
  for (const row of buildTemplateCsvRows()) examples.addRow(row);
  examples.columns.forEach((c) => (c.width = 18));

  const buffer = await wb.xlsx.writeBuffer();
  return new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}

/** Reads the first usable sheet of an .xlsx file into headers + string rows. */
export async function readWorkbook(file: File): Promise<{ headers: string[]; rows: string[][] }> {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await file.arrayBuffer());
  const sheet =
    wb.getWorksheet("Data") ??
    wb.worksheets.find((s) => s.name.toLowerCase() !== "instructions" && s.rowCount > 1) ??
    wb.worksheets[0];
  if (!sheet) return { headers: [], rows: [] };

  const cellText = (value: unknown): string => {
    if (value === null || value === undefined) return "";
    if (value instanceof Date) return value.toISOString().slice(0, 10);
    if (typeof value === "object") {
      const v = value as { text?: string; result?: unknown; richText?: Array<{ text: string }> };
      if (Array.isArray(v.richText)) return v.richText.map((t) => t.text).join("");
      if (typeof v.text === "string") return v.text;
      if (v.result !== undefined) return String(v.result);
      return "";
    }
    return String(value);
  };

  const matrix: string[][] = [];
  sheet.eachRow({ includeEmpty: false }, (row) => {
    const cells: string[] = [];
    row.eachCell({ includeEmpty: true }, (cell, col) => {
      cells[col - 1] = cellText(cell.value).trim();
    });
    matrix.push(Array.from(cells, (c) => c ?? ""));
  });

  const nonEmpty = matrix.filter((r) => r.some((c) => (c ?? "").trim() !== ""));
  if (nonEmpty.length === 0) return { headers: [], rows: [] };
  return { headers: nonEmpty[0]!.map((h) => (h ?? "").trim()), rows: nonEmpty.slice(1) };
}
