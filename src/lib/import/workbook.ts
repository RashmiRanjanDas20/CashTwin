import { DATASETS, DATASET_ORDER, emptyRow, normalizeSelectValue, type DatasetKey, type ImportRow } from "./datasets";

/** One workbook sheet per CashTwin financial-data section. */
export const SHEET_NAMES: Record<DatasetKey, string> = {
  customers: "Customers",
  invoices: "Invoices",
  receivables: "Receivables",
  expenses: "Expenses",
  payments: "Payment History",
};

export const EXAMPLES_SHEET = "Examples (never imported)";

export function emptyByDataset(): Record<DatasetKey, ImportRow[]> {
  return { customers: [], invoices: [], receivables: [], expenses: [], payments: [] };
}

function headerKey(value: string): string {
  return value.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
}

/** Illustrative rows only — clearly labelled in the workbook and never parsed. */
const EXAMPLES: Record<DatasetKey, string[][]> = {
  customers: [["ABC Manufacturing", "R. Iyer", "accounts@abc.example.in", "+91 98765 43210", "30", "medium"]],
  invoices: [["ABC Manufacturing", "INV-1001", "400000", "2026-08-01", "2026-08-31", "2026-09-05", "outstanding", "Steel fabrication order"]],
  receivables: [["ABC Manufacturing", "INV-1001", "400000", "2026-09-05", "outstanding", "Part shipment pending"]],
  expenses: [["Staff salaries", "385000", "monthly", "Payroll", "2026-08-30", "TRUE"]],
  payments: [["ABC Manufacturing", "INV-1001", "250000", "2026-07-30", "2026-08-06", "in", "Part payment"]],
};

const INSTRUCTIONS: string[][] = [
  ["CashTwin financial data workbook"],
  [],
  ["How to use"],
  ["1", "Fill one sheet per section: Customers, Invoices, Receivables, Expenses, Payment History."],
  ["2", "Import customers first — invoices, receivables and payments reference a customer by exact name."],
  ["3", "Upload this workbook in CashTwin → Financial Data, then review, correct and confirm."],
  ["4", "Every required field must be filled. Import is blocked until all errors are fixed."],
  ["5", "After import you can edit or remove records directly in CashTwin — no need to re-upload."],
  [],
  ["Dates", "Use YYYY-MM-DD (e.g. 2026-08-30). DD/MM/YYYY is also accepted."],
  ["Amounts", "Plain numbers in ₹ — no symbols or commas (e.g. 400000)."],
  ["Required", "Columns marked * on each sheet are mandatory."],
  ["Examples", `The "${EXAMPLES_SHEET}" sheet is illustrative only and is never imported.`],
  [],
  ["Sheets, fields and allowed values"],
];

function instructionRows(): string[][] {
  const rows = [...INSTRUCTIONS];
  for (const key of DATASET_ORDER) {
    const spec = DATASETS[key];
    rows.push([]);
    rows.push([SHEET_NAMES[key], spec.description]);
    for (const f of spec.fields) {
      const detail = f.options
        ? `Allowed values: ${f.options.join(" | ")}`
        : f.type === "date"
          ? "Date (YYYY-MM-DD)"
          : f.type === "number"
            ? "Number"
            : f.type === "boolean"
              ? "TRUE or FALSE"
              : "Text";
      rows.push([`  ${f.key}${f.required ? " *" : ""}`, `${f.label}. ${detail}.${f.help ? ` ${f.help}.` : ""}`]);
    }
  }
  return rows;
}

/** Builds the single downloadable CashTwin .xlsx workbook. */
export async function buildWorkbookTemplate(): Promise<Blob> {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = "CashTwin";
  wb.created = new Date();

  const info = wb.addWorksheet("Instructions");
  info.columns = [{ width: 28 }, { width: 110 }];
  for (const row of instructionRows()) {
    const added = info.addRow(row);
    if (row.length === 1 && row[0]) added.font = { bold: true, size: 12 };
  }

  const LAST_ROW = 500;
  for (const key of DATASET_ORDER) {
    const spec = DATASETS[key];
    const sheet = wb.addWorksheet(SHEET_NAMES[key]);
    sheet.columns = spec.fields.map((f) => ({ key: f.key, width: Math.max(16, f.key.length + 6) }));
    const header = sheet.addRow(spec.fields.map((f) => (f.required ? `${f.key} *` : f.key)));
    header.font = { bold: true };
    header.height = 22;
    spec.fields.forEach((f, i) => {
      const cell = header.getCell(i + 1);
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: f.required ? "FFDCE9FB" : "FFF1F1F1" },
      };
      cell.border = { bottom: { style: "thin", color: { argb: "FFBFBFBF" } } };
    });
    sheet.views = [{ state: "frozen", ySplit: 1 }];

    spec.fields.forEach((f, i) => {
      const letter = sheet.getColumn(i + 1).letter;
      const options = f.options ?? (f.type === "boolean" ? ["TRUE", "FALSE"] : undefined);
      for (let r = 2; r <= LAST_ROW; r++) {
        const cell = sheet.getCell(`${letter}${r}`);
        if (options) {
          cell.dataValidation = {
            type: "list",
            allowBlank: !f.required,
            formulae: [`"${options.join(",")}"`],
            showErrorMessage: true,
            errorTitle: "Value not supported",
            error: `Use one of: ${options.join(", ")}`,
          };
        }
        if (f.type === "date") cell.numFmt = "yyyy-mm-dd";
        if (f.type === "number") cell.numFmt = "#,##0";
      }
    });
  }

  const examples = wb.addWorksheet(EXAMPLES_SHEET);
  examples.columns = Array.from({ length: 9 }, () => ({ width: 22 }));
  examples.addRow(["SAMPLE / EXAMPLE — REPLACE WITH YOUR DATA. This sheet is never imported."]).font = {
    bold: true,
    color: { argb: "FFB45309" },
  };
  for (const key of DATASET_ORDER) {
    examples.addRow([]);
    examples.addRow([`${SHEET_NAMES[key]} — SAMPLE / EXAMPLE`]).font = { bold: true };
    examples.addRow(DATASETS[key].fields.map((f) => f.key)).font = { italic: true };
    for (const row of EXAMPLES[key]) examples.addRow(row);
  }

  const buffer = await wb.xlsx.writeBuffer();
  return new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}

export type WorkbookParseResult = {
  byDataset: Record<DatasetKey, ImportRow[]>;
  /** Original workbook row number for each parsed row (for sheet/row error messages). */
  lineByDataset: Record<DatasetKey, number[]>;
  missingSheets: string[];
  unknownColumns: Array<{ sheet: string; column: string }>;
};

function cellText(value: unknown): string {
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
}

/** Reads the CashTwin workbook — one sheet per section — into review rows. */
export async function readWorkbook(file: File): Promise<WorkbookParseResult> {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await file.arrayBuffer());

  const byDataset = emptyByDataset();
  const lineByDataset: Record<DatasetKey, number[]> = {
    customers: [],
    invoices: [],
    receivables: [],
    expenses: [],
    payments: [],
  };
  const missingSheets: string[] = [];
  const unknownColumns: WorkbookParseResult["unknownColumns"] = [];

  for (const key of DATASET_ORDER) {
    const spec = DATASETS[key];
    const sheet = wb.worksheets.find(
      (s) => headerKey(s.name) === headerKey(SHEET_NAMES[key]),
    );
    if (!sheet) {
      missingSheets.push(SHEET_NAMES[key]);
      continue;
    }

    const matrix: string[][] = [];
    const lines: number[] = [];
    sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      const cells: string[] = [];
      row.eachCell({ includeEmpty: true }, (cell, col) => {
        cells[col - 1] = cellText(cell.value).trim();
      });
      const normalised = Array.from(cells, (c) => c ?? "");
      if (normalised.every((c) => c === "")) return;
      matrix.push(normalised);
      lines.push(rowNumber);
    });
    if (matrix.length === 0) continue;

    const headers = matrix[0]!.map((h) => headerKey(h.replace(/\*/g, "")));
    const fieldByIndex = new Map<number, string>();
    headers.forEach((h, i) => {
      if (!h) return;
      const field = spec.fields.find(
        (f) =>
          headerKey(f.key) === h ||
          headerKey(f.label) === h ||
          (f.aliases ?? []).some((a) => headerKey(a) === h),
      );
      if (field) fieldByIndex.set(i, field.key);
      else unknownColumns.push({ sheet: SHEET_NAMES[key], column: matrix[0]![i] ?? "" });
    });

    for (let r = 1; r < matrix.length; r++) {
      const cells = matrix[r]!;
      const row = emptyRow(key);
      for (const [i, fieldKey] of fieldByIndex) {
        const raw = (cells[i] ?? "").trim();
        const field = spec.fields.find((f) => f.key === fieldKey);
        row[fieldKey] = raw && field?.type === "select" ? normalizeSelectValue(fieldKey, raw) : raw;
      }
      byDataset[key].push(row);
      lineByDataset[key].push(lines[r] ?? r + 1);
    }
  }

  return { byDataset, lineByDataset, missingSheets, unknownColumns };
}
