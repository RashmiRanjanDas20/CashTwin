import { useMemo, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";

import {
  Upload,
  FileSpreadsheet,
  AlertTriangle,
  CheckCircle2,
  Trash2,
  Download,
  ShieldCheck,
  Loader2,
  Save,
} from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import {
  DATASETS,
  DATASET_ORDER,
  rowHasError,
  validateRows,
  type DatasetKey,
  type FieldSpec,
  type ImportRow,
} from "@/lib/import/datasets";
import { SHEET_NAMES, emptyByDataset } from "@/lib/import/workbook";
import { FinancialStatePanel } from "@/components/twin/FinancialStatePanel";
import { commitImport, getSummary, getWorkspace, removeImportBatch } from "@/lib/import.functions";
import {
import { requireAccessToken } from "@/lib/supabase-session";
  deleteBusinessRecord,
  listBusinessRecords,
  saveBusinessRecord,
} from "@/lib/records.functions";

export const Route = createFileRoute("/_authenticated/financial-data")({
  head: () => ({
    meta: [
      { title: "Financial Data — CashTwin" },
      {
        name: "description",
        content:
          "Upload one CashTwin Excel workbook of customers, invoices, receivables, expenses and payment history, then review, correct, confirm and manage every record inside CashTwin.",
      },
      { property: "og:title", content: "Financial Data — CashTwin" },
      {
        property: "og:description",
        content: "Upload, validate and manage your financial records with full consent and control.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: FinancialData,
});

const MAX_FILE_BYTES = 4 * 1024 * 1024;
type ByDataset = Record<DatasetKey, ImportRow[]>;
type Lines = Record<DatasetKey, number[]>;

function emptyLines(): Lines {
  return { customers: [], invoices: [], receivables: [], expenses: [], payments: [] };
}

function formatInr(value: number): string {
  return new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(value);
}

function FieldEditor({
  field,
  value,
  invalid,
  onChange,
  label,
}: {
  field: FieldSpec;
  value: string;
  invalid?: boolean;
  onChange: (next: string) => void;
  label: string;
}) {
  const options = field.options ?? (field.type === "boolean" ? ["TRUE", "FALSE"] : undefined);
  if (options) {
    return (
      <Select {...(value ? { value } : {})} onValueChange={onChange}>
        <SelectTrigger className={cn("h-8 text-xs", invalid && "border-destructive")} aria-label={label}>
          <SelectValue placeholder="Select" />
        </SelectTrigger>
        <SelectContent>
          {options.map((o) => (
            <SelectItem key={o} value={o}>
              {o.replace(/_/g, " ")}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    );
  }
  return (
    <Input
      value={value}
      onChange={(e) => onChange(e.target.value)}
      type={field.type === "date" ? "date" : "text"}
      inputMode={field.type === "number" ? "decimal" : undefined}
      aria-label={label}
      aria-invalid={invalid || undefined}
      className={cn(
        "h-8 text-xs",
        field.type === "number" && "font-mono tabular-nums",
        invalid && "border-destructive focus-visible:ring-destructive",
      )}
    />
  );
}

function FinancialData() {
  const queryClient = useQueryClient();
  const fetchWorkspace = useServerFn(getWorkspace);
  const fetchSummary = useServerFn(getSummary);
  const commit = useServerFn(commitImport);
  const removeBatch = useServerFn(removeImportBatch);
  const fetchRecords = useServerFn(listBusinessRecords);
  const saveRecord = useServerFn(saveBusinessRecord);
  const removeRecord = useServerFn(deleteBusinessRecord);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [review, setReview] = useState<ByDataset | null>(null);
  const [lines, setLines] = useState<Lines>(emptyLines());
  const [activeTab, setActiveTab] = useState<DatasetKey>("customers");
  const [manageTab, setManageTab] = useState<DatasetKey>("customers");
  const [sourceName, setSourceName] = useState<string>("");
  const [dragging, setDragging] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [consent, setConsent] = useState(false);
  const [showOnlyIssues, setShowOnlyIssues] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const [pendingRecordDelete, setPendingRecordDelete] = useState<{
    dataset: DatasetKey;
    id: string;
  } | null>(null);
  const [edits, setEdits] = useState<Record<string, ImportRow>>({});
  const [lastResult, setLastResult] = useState<{ inserted: number; updated: number } | null>(null);
  const [buildingTemplate, setBuildingTemplate] = useState(false);

  const workspace = useQuery({
    queryKey: ["workspace"],
    queryFn: async () => {
      // Guard against a tokenless call while the session is gone/being restored.
      await requireAccessToken();
      return fetchWorkspace();
    },
    retry: 2,
  });

  const businessId = workspace.data?.real.id ?? null;
  const businessName = workspace.data?.real.name ?? null;

  const summary = useQuery({
    queryKey: ["summary", businessId],
    queryFn: async () => {
      if (!businessId) throw new Error("Workspace not ready yet.");
      await requireAccessToken();
      return fetchSummary({ data: { businessId } });
    },
    enabled: !!businessId,
    retry: 2,
    retryDelay: (attempt: number) => Math.min(1_000 * 2 ** attempt, 4_000),
  });

  const recordsQuery = useQuery({
    queryKey: ["records", businessId],
    queryFn: async () => {
      if (!businessId) throw new Error("Workspace not ready yet.");
      await requireAccessToken();
      return fetchRecords({ data: { businessId } });
    },
    enabled: !!businessId,
    retry: 2,
    retryDelay: (attempt: number) => Math.min(1_000 * 2 ** attempt, 4_000),
  });

  const activeSummary = summary.data?.businessId === businessId ? summary.data : undefined;
  const counts = activeSummary?.counts;
  const totals = activeSummary?.totals;
  const batches = activeSummary?.batches ?? [];
  const records =
    recordsQuery.data?.businessId === businessId ? recordsQuery.data.records : undefined;

  const validatedByDataset = useMemo(() => {
    const out = {} as Record<DatasetKey, ReturnType<typeof validateRows>>;
    const known = activeSummary?.validation;
    const knownCustomers = known?.knownCustomers ?? [];
    const knownInvoiceNumbers = known?.knownInvoiceNumbers ?? [];

    out.customers = validateRows("customers", review?.customers ?? [], {
      knownCustomers,
      knownInvoiceNumbers,
    });
    const importableCustomers = out.customers
      .filter((row) => !rowHasError(row))
      .map((row) => (row.values["name"] ?? "").trim().toLowerCase())
      .filter(Boolean);

    out.invoices = validateRows("invoices", review?.invoices ?? [], {
      knownCustomers: [...knownCustomers, ...importableCustomers],
      knownInvoiceNumbers,
    });
    const importableInvoices = out.invoices
      .filter((row) => !rowHasError(row))
      .map((row) => (row.values["invoice_number"] ?? "").trim().toLowerCase())
      .filter(Boolean);
    const relationshipContext = {
      knownCustomers: [...knownCustomers, ...importableCustomers],
      knownInvoiceNumbers: [...knownInvoiceNumbers, ...importableInvoices],
    };

    out.receivables = validateRows("receivables", review?.receivables ?? [], relationshipContext);
    out.expenses = validateRows("expenses", review?.expenses ?? [], relationshipContext);
    out.payments = validateRows("payments", review?.payments ?? [], relationshipContext);
    return out;
  }, [review, activeSummary]);

  const stats = useMemo(() => {
    let total = 0;
    let errors = 0;
    let warnings = 0;
    const problems: string[] = [];
    for (const key of DATASET_ORDER) {
      for (const row of validatedByDataset[key] ?? []) {
        total++;
        const rowErrors = row.issues.filter((i) => i.level === "error");
        if (rowErrors.length > 0) errors++;
        else if (row.issues.some((i) => i.level === "warning")) warnings++;
        for (const issue of rowErrors) {
          const field = DATASETS[key].fields.find((f) => f.key === issue.field);
          const line = lines[key]?.[row.index] ?? row.index + 2;
          const allowed = field?.options ? ` Allowed: ${field.options.join(", ")}.` : "";
          problems.push(
            `${SHEET_NAMES[key]}, row ${line} — ${field?.label ?? issue.field}: ${issue.message}${allowed}`,
          );
        }
      }
    }
    return { total, errors, warnings, valid: total - errors, problems };
  }, [validatedByDataset, lines]);

  function resetReview() {
    setReview(null);
    setLines(emptyLines());
    setSourceName("");
    setConsent(false);
    setShowOnlyIssues(false);
  }

  function loadFile(file: File) {
    if (!/\.xlsx$/i.test(file.name)) {
      toast.error("Only the CashTwin Excel workbook (.xlsx) can be uploaded.");
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      toast.error("That workbook is larger than 4 MB. Split it into smaller files.");
      return;
    }
    void (async () => {
      try {
        const { readWorkbook } = await import("@/lib/import/workbook");
        const parsed = await readWorkbook(file);
        const totalRows = DATASET_ORDER.reduce((t, k) => t + parsed.byDataset[k].length, 0);
        if (totalRows === 0) {
          toast.error("No records found in that workbook.", {
            description:
              "Use the CashTwin template — one sheet per section: Customers, Invoices, Receivables, Expenses, Payment History.",
          });
          return;
        }
        setReview(parsed.byDataset);
        setLines(parsed.lineByDataset);
        setSourceName(file.name);
        setConsent(false);
        setLastResult(null);
        setActiveTab(DATASET_ORDER.find((k) => parsed.byDataset[k].length > 0) ?? "customers");
        toast.success(`Parsed ${totalRows} records from ${file.name}.`, {
          description: parsed.missingSheets.length
            ? `Sheets not found (skipped): ${parsed.missingSheets.join(", ")}.`
            : undefined,
        });
      } catch {
        toast.error("That workbook could not be read.");
      }
    })();
  }

  async function downloadTemplate() {
    setBuildingTemplate(true);
    try {
      const { buildWorkbookTemplate } = await import("@/lib/import/workbook");
      const blob = await buildWorkbookTemplate();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "cashtwin-financial-data.xlsx";
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      toast.error("Could not build the Excel workbook. Please try again.");
    } finally {
      setBuildingTemplate(false);
    }
  }

  const commitMutation = useMutation({
    mutationFn: async () => {
      if (!businessId) throw new Error("Workspace not ready yet.");
      if (stats.errors > 0) throw new Error("Fix all blocking errors before confirming.");
      const payload = emptyByDataset();
      for (const key of DATASET_ORDER) {
        payload[key] = (validatedByDataset[key] ?? []).map((r) => r.values);
      }
      return commit({
        data: { businessId, sourceName: sourceName || "Excel import", rows: payload },
      });
    },
    onSuccess: (result) => {
      setConfirmOpen(false);
      setLastResult({ inserted: result.totalInserted, updated: result.totalUpdated });
      resetReview();
      queryClient.invalidateQueries({ queryKey: ["summary", businessId] });
      queryClient.invalidateQueries({ queryKey: ["records", businessId] });
      queryClient.invalidateQueries({ queryKey: ["digital-twin", businessId] });
      toast.success(
        `Confirmed ${result.totalInserted} new and ${result.totalUpdated} updated record(s).`,
        { description: "These records are now trusted CashTwin financial data." },
      );
    },
    onError: (error: Error) =>
      toast.error(error.message || "We couldn't confirm this import. Please try again."),
  });

  const deleteMutation = useMutation({
    mutationFn: (batchId: string) => removeBatch({ data: { businessId: businessId!, batchId } }),
    onSuccess: () => {
      setPendingDelete(null);
      queryClient.invalidateQueries({ queryKey: ["summary", businessId] });
      queryClient.invalidateQueries({ queryKey: ["records", businessId] });
      queryClient.invalidateQueries({ queryKey: ["digital-twin", businessId] });
      toast.success("Import removed.");
    },
    onError: (error: Error) => toast.error(error.message || "Could not remove that import."),
  });

  const saveRecordMutation = useMutation({
    mutationFn: (vars: { dataset: DatasetKey; id: string; values: ImportRow }) =>
      saveRecord({ data: { businessId: businessId!, ...vars } }),
    onSuccess: (_result, vars) => {
      setEdits((prev) => {
        const next = { ...prev };
        delete next[`${vars.dataset}:${vars.id}`];
        return next;
      });
      queryClient.invalidateQueries({ queryKey: ["records", businessId] });
      queryClient.invalidateQueries({ queryKey: ["summary", businessId] });
      queryClient.invalidateQueries({ queryKey: ["digital-twin", businessId] });
      toast.success("Record saved — your forecast and risk analysis are up to date.");
    },
    onError: (error: Error) => toast.error(error.message || "Could not save this record."),
  });

  const deleteRecordMutation = useMutation({
    mutationFn: (vars: { dataset: DatasetKey; id: string }) =>
      removeRecord({ data: { businessId: businessId!, ...vars } }),
    onSuccess: () => {
      setPendingRecordDelete(null);
      queryClient.invalidateQueries({ queryKey: ["records", businessId] });
      queryClient.invalidateQueries({ queryKey: ["summary", businessId] });
      queryClient.invalidateQueries({ queryKey: ["digital-twin", businessId] });
      toast.success("Record removed.");
    },
    onError: (error: Error) => toast.error(error.message || "Could not remove this record."),
  });

  const busy = commitMutation.isPending;
  const spec = DATASETS[activeTab];
  const activeRows = validatedByDataset[activeTab] ?? [];
  const visibleRows = showOnlyIssues ? activeRows.filter((r) => r.issues.length > 0) : activeRows;
  const manageSpec = DATASETS[manageTab];
  const manageRows = records?.[manageTab] ?? [];

  return (
    <>
      <PageHeader
        title="Financial Data"
        description="Upload your financial data workbook: parse → validate → review → correct → confirm. After import you can edit or remove records directly in CashTwin."
      />

      <div className="mb-4 grid gap-3 sm:grid-cols-3 xl:grid-cols-5">
        {DATASET_ORDER.map((key) => (
          <div key={key} className="rounded-xl border p-3">
            <span className="block text-xs font-medium text-muted-foreground">
              {DATASETS[key].label}
            </span>
            <span className="mt-1 block font-mono text-xl font-semibold tabular-nums">
              {counts ? counts[key] : "—"}
            </span>
            <span className="text-[0.6875rem] text-muted-foreground">
              {key === "receivables" && totals
                ? `₹${formatInr(totals.receivableTotal)} expected`
                : key === "expenses" && totals
                  ? `₹${formatInr(totals.expenseTotal)} total`
                  : key === "invoices" && totals
                    ? `₹${formatInr(totals.invoiceTotal)} invoiced`
                    : "confirmed records"}
            </span>
          </div>
        ))}
      </div>

      <Card>
        <CardHeader className="gap-2">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle className="text-base">Excel workbook import</CardTitle>
              <CardDescription className="mt-1">
                One workbook, one sheet per section — Customers, Invoices, Receivables, Expenses and
                Payment History. Every dropdown matches CashTwin exactly, and the Instructions sheet
                lists required fields, formats and allowed values.
              </CardDescription>
            </div>
            <Button size="sm" variant="secondary" onClick={downloadTemplate} disabled={buildingTemplate}>
              {buildingTemplate ? (
                <Loader2 className="mr-1.5 size-4 animate-spin" />
              ) : (
                <Download className="mr-1.5 size-4" />
              )}
              Download workbook (.xlsx)
            </Button>
          </div>
        </CardHeader>

        <CardContent>
          {!review ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                const file = e.dataTransfer.files?.[0];
                if (file) loadFile(file);
              }}
              className={cn(
                "flex flex-col items-center justify-center rounded-xl border border-dashed px-6 py-12 text-center transition-colors",
                dragging ? "border-primary bg-accent/40" : "bg-muted/20",
              )}
            >
              {lastResult ? (
                <div className="mb-4 flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-sm">
                  <CheckCircle2 className="size-4 text-emerald-600 dark:text-emerald-400" aria-hidden />
                  <span>
                    Import confirmed — {lastResult.inserted} new, {lastResult.updated} updated.
                  </span>
                </div>
              ) : null}
              <FileSpreadsheet className="size-8 text-muted-foreground" aria-hidden />
              <p className="mt-3 text-sm font-medium">Upload your financial data workbook</p>
              <p className="mt-1 max-w-sm text-xs text-muted-foreground">
                CashTwin Excel workbook (.xlsx), up to 4 MB. Download the workbook first if you don't
                have one yet.
              </p>
              <div className="mt-4">
                <Button size="sm" onClick={() => fileInputRef.current?.click()}>
                  <Upload className="mr-1.5 size-4" /> Choose workbook
                </Button>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx"
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) loadFile(file);
                  e.target.value = "";
                }}
              />
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-muted/20 p-3">
                <span className="truncate text-sm font-medium">{sourceName}</span>
                <Badge variant="secondary">{stats.total} rows</Badge>
                <Badge className="bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                  {stats.valid} ready
                </Badge>
                {stats.errors > 0 ? (
                  <Badge variant="destructive">{stats.errors} need fixing</Badge>
                ) : null}
                {stats.warnings > 0 ? (
                  <Badge className="bg-amber-500/15 text-amber-600 dark:text-amber-400">
                    {stats.warnings} warnings
                  </Badge>
                ) : null}
                <div className="ml-auto flex flex-wrap items-center gap-2">
                  <Button size="sm" variant="ghost" onClick={() => setShowOnlyIssues((v) => !v)}>
                    {showOnlyIssues ? "Show all rows" : "Show only issues"}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={resetReview} disabled={busy}>
                    Discard
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => setConfirmOpen(true)}
                    disabled={stats.errors > 0 || stats.total === 0 || busy}
                    title={
                      stats.errors > 0
                        ? "Fix every blocking error before confirming this import."
                        : undefined
                    }
                  >
                    Confirm import
                  </Button>
                </div>
              </div>

              {stats.errors > 0 ? (
                <div className="space-y-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
                    <p>
                      Import blocked: {stats.errors} row{stats.errors === 1 ? "" : "s"} have missing
                      or invalid required data. Nothing is imported until every error is fixed.
                    </p>
                  </div>
                  <ul className="ml-6 list-disc space-y-0.5 text-xs">
                    {stats.problems.slice(0, 8).map((problem, i) => (
                      <li key={i}>{problem}</li>
                    ))}
                    {stats.problems.length > 8 ? (
                      <li>…and {stats.problems.length - 8} more.</li>
                    ) : null}
                  </ul>
                </div>
              ) : null}

              <div className="overflow-x-auto pb-1">
                <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as DatasetKey)}>
                  <TabsList aria-label="Workbook sheet">
                    {DATASET_ORDER.map((key) => (
                      <TabsTrigger key={key} value={key}>
                        {SHEET_NAMES[key]}
                        <span className="ml-1.5 font-mono text-[0.6875rem] tabular-nums text-muted-foreground">
                          {(review[key] ?? []).length}
                        </span>
                      </TabsTrigger>
                    ))}
                  </TabsList>
                </Tabs>
              </div>

              <div className="overflow-x-auto rounded-lg border">
                <table className="w-full min-w-[720px] text-sm">
                  <thead className="bg-muted/40 text-left">
                    <tr>
                      <th className="w-16 px-3 py-2 text-xs font-medium text-muted-foreground">Row</th>
                      {spec.fields.map((f) => (
                        <th key={f.key} className="px-3 py-2 text-xs font-medium text-muted-foreground">
                          {f.label}
                          {f.required ? <span className="text-destructive"> *</span> : null}
                        </th>
                      ))}
                      <th className="w-10 px-3 py-2" />
                    </tr>
                  </thead>
                  <tbody>
                    {visibleRows.map((row) => {
                      const bad = rowHasError(row);
                      return (
                        <tr
                          key={row.index}
                          className={cn("border-t align-top", bad && "bg-destructive/5")}
                        >
                          <td className="px-3 py-2 text-xs text-muted-foreground">
                            {lines[activeTab]?.[row.index] ?? row.index + 2}
                          </td>
                          {spec.fields.map((field) => {
                            const issues = row.issues.filter((i) => i.field === field.key);
                            const hasError = issues.some((i) => i.level === "error");
                            const value = row.values[field.key] ?? "";
                            const update = (next: string) =>
                              setReview((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      [activeTab]: prev[activeTab].map((r, i) =>
                                        i === row.index ? { ...r, [field.key]: next } : r,
                                      ),
                                    }
                                  : prev,
                              );
                            return (
                              <td key={field.key} className="min-w-[9rem] px-2 py-1.5">
                                <FieldEditor
                                  field={field}
                                  value={value}
                                  invalid={hasError}
                                  onChange={update}
                                  label={`${field.label}, row ${row.index + 1}`}
                                />
                                {issues.map((issue, i) => (
                                  <p
                                    key={i}
                                    className={cn(
                                      "mt-1 text-[0.6875rem] leading-snug",
                                      issue.level === "error"
                                        ? "text-destructive"
                                        : "text-amber-600 dark:text-amber-400",
                                    )}
                                  >
                                    {issue.message}
                                    {issue.level === "error" && field.options
                                      ? ` Allowed: ${field.options.join(", ")}.`
                                      : ""}
                                  </p>
                                ))}
                              </td>
                            );
                          })}
                          <td className="px-2 py-1.5">
                            <Button
                              size="icon"
                              variant="ghost"
                              className="size-8"
                              aria-label={`Remove row ${row.index + 1}`}
                              onClick={() =>
                                setReview((prev) =>
                                  prev
                                    ? {
                                        ...prev,
                                        [activeTab]: prev[activeTab].filter(
                                          (_, i) => i !== row.index,
                                        ),
                                      }
                                    : prev,
                                )
                              }
                            >
                              <Trash2 className="size-3.5" />
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                    {visibleRows.length === 0 ? (
                      <tr className="border-t">
                        <td
                          colSpan={spec.fields.length + 2}
                          className="px-3 py-6 text-center text-sm text-muted-foreground"
                        >
                          No rows on the {SHEET_NAMES[activeTab]} sheet.
                        </td>
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="mt-4">
        <CardHeader>
          <CardTitle className="text-base">Your financial records</CardTitle>
          <CardDescription>
            Edit or remove any confirmed record directly here — no need to change the workbook.
            Changes update your forecast and risk analysis immediately.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="overflow-x-auto pb-1">
            <Tabs value={manageTab} onValueChange={(v) => setManageTab(v as DatasetKey)}>
              <TabsList aria-label="Record type">
                {DATASET_ORDER.map((key) => (
                  <TabsTrigger key={key} value={key}>
                    {DATASETS[key].label}
                    <span className="ml-1.5 font-mono text-[0.6875rem] tabular-nums text-muted-foreground">
                      {records ? records[key].length : "—"}
                    </span>
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          </div>

          {recordsQuery.isPending ? (
            <p className="text-sm text-muted-foreground">Loading your records…</p>
          ) : manageRows.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No {manageSpec.label.toLowerCase()} yet — upload your workbook above.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-lg border">
              <table className="w-full min-w-[720px] text-sm">
                <thead className="bg-muted/40 text-left">
                  <tr>
                    {manageSpec.fields.map((f) => (
                      <th key={f.key} className="px-3 py-2 text-xs font-medium text-muted-foreground">
                        {f.label}
                      </th>
                    ))}
                    <th className="w-24 px-3 py-2" />
                  </tr>
                </thead>
                <tbody>
                  {manageRows.map((record) => {
                    const editKey = `${manageTab}:${record.id}`;
                    const current = edits[editKey] ?? record.values;
                    const dirty = !!edits[editKey];
                    return (
                      <tr key={record.id} className="border-t align-top">
                        {manageSpec.fields.map((field) => (
                          <td key={field.key} className="min-w-[9rem] px-2 py-1.5">
                            <FieldEditor
                              field={field}
                              value={current[field.key] ?? ""}
                              label={`${field.label} for this ${manageSpec.label.toLowerCase()} record`}
                              onChange={(next) =>
                                setEdits((prev) => ({
                                  ...prev,
                                  [editKey]: { ...current, [field.key]: next },
                                }))
                              }
                            />
                          </td>
                        ))}
                        <td className="whitespace-nowrap px-2 py-1.5">
                          <Button
                            size="icon"
                            variant="ghost"
                            className="size-8"
                            aria-label="Save record"
                            disabled={!dirty || saveRecordMutation.isPending}
                            onClick={() =>
                              saveRecordMutation.mutate({
                                dataset: manageTab,
                                id: record.id,
                                values: current,
                              })
                            }
                          >
                            <Save className={cn("size-3.5", dirty && "text-primary")} />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="size-8"
                            aria-label="Remove record"
                            onClick={() =>
                              setPendingRecordDelete({ dataset: manageTab, id: record.id })
                            }
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="mt-4">
        <CardHeader>
          <CardTitle className="text-base">Confirmed imports</CardTitle>
          <CardDescription>
            Each confirmed workbook is kept as an import batch. Removing a batch removes only the
            records it created.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {batches.length === 0 ? (
            <p className="text-sm text-muted-foreground">No confirmed imports yet.</p>
          ) : (
            <ul className="divide-y rounded-lg border">
              {batches.map((batch) => (
                <li key={batch.id} className="flex flex-wrap items-center gap-2 px-3 py-2.5 text-sm">
                  <span className="truncate font-medium">{batch.source_name}</span>
                  <span className="text-xs text-muted-foreground">
                    {new Date(batch.created_at).toLocaleString()}
                  </span>
                  <span className="font-mono text-xs tabular-nums text-muted-foreground">
                    {Object.values(batch.counts ?? {}).reduce((t, n) => t + Number(n || 0), 0)} records
                  </span>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="ml-auto"
                    onClick={() => setPendingDelete(batch.id)}
                  >
                    <Trash2 className="mr-1.5 size-3.5" /> Remove
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <FinancialStatePanel businessId={businessId} workspaceLabel={businessName ?? "your business"} />

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ShieldCheck className="size-4 text-primary" aria-hidden /> Confirm import
            </DialogTitle>
            <DialogDescription>
              {stats.total} record{stats.total === 1 ? "" : "s"} will be saved to{" "}
              <span className="font-medium">{businessName}</span>. Review and validation are complete
              — no blocking errors remain.
            </DialogDescription>
          </DialogHeader>
          <div className="flex items-start gap-2 rounded-lg border bg-muted/20 p-3">
            <Checkbox id="consent" checked={consent} onCheckedChange={(v) => setConsent(v === true)} />
            <Label htmlFor="consent" className="text-sm font-normal leading-snug">
              I have reviewed and confirmed this financial data, and authorise CashTwin to use it for
              cash-flow planning and analysis for this business.
            </Label>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setConfirmOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => commitMutation.mutate()}
              disabled={!consent || stats.errors > 0 || commitMutation.isPending}
            >
              {commitMutation.isPending ? (
                <Loader2 className="mr-1.5 size-4 animate-spin" />
              ) : (
                <CheckCircle2 className="mr-1.5 size-4" />
              )}
              Confirm &amp; save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!pendingDelete} onOpenChange={(open) => !open && setPendingDelete(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Remove this import?</DialogTitle>
            <DialogDescription>
              Only the records created by this import batch are removed. This may change your
              forecast and risk analysis.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setPendingDelete(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => pendingDelete && deleteMutation.mutate(pendingDelete)}
              disabled={deleteMutation.isPending}
            >
              {deleteMutation.isPending ? <Loader2 className="mr-1.5 size-4 animate-spin" /> : null}
              Remove import
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={!!pendingRecordDelete}
        onOpenChange={(open) => !open && setPendingRecordDelete(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Remove this record?</DialogTitle>
            <DialogDescription>
              Removing this record may change your forecast and risk analysis. Linked records are not
              deleted automatically.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setPendingRecordDelete(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() =>
                pendingRecordDelete && deleteRecordMutation.mutate(pendingRecordDelete)
              }
              disabled={deleteRecordMutation.isPending}
            >
              {deleteRecordMutation.isPending ? (
                <Loader2 className="mr-1.5 size-4 animate-spin" />
              ) : null}
              Remove record
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
