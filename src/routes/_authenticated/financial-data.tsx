import { useMemo, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { useDemoMode } from "@/lib/demo-mode";

import {
  Upload,
  FileSpreadsheet,
  Sparkles,
  AlertTriangle,
  CheckCircle2,
  Trash2,
  Download,
  ShieldCheck,
  Loader2,
  FlaskConical,
  RotateCcw,
  LogOut,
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
import { parseCsv, toCsv } from "@/lib/import/csv";
import {
  DATASETS,
  DATASET_ORDER,
  emptyRow,
  rowHasError,
  validateRows,
  type DatasetKey,
  type ImportRow,
} from "@/lib/import/datasets";
import { UNIFIED_COLUMNS, emptyByDataset, parseUnified } from "@/lib/import/unified";
import { FinancialStatePanel } from "@/components/twin/FinancialStatePanel";
import {
  commitImport,
  enterDemoBusiness,
  getSummary,
  getWorkspace,
  removeImportBatch,
} from "@/lib/import.functions";

export const Route = createFileRoute("/_authenticated/financial-data")({
  head: () => ({
    meta: [
      { title: "Financial Data — CashTwin" },
      {
        name: "description",
        content:
          "Import one unified CSV of invoices, receivables, expenses and payment history, then review, correct and confirm it before it becomes trusted CashTwin data.",
      },
      { property: "og:title", content: "Financial Data — CashTwin" },
      {
        property: "og:description",
        content: "Import, review and correct your financial records with full consent and control.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: FinancialData,
});

const MAX_FILE_BYTES = 2 * 1024 * 1024;
type ByDataset = Record<DatasetKey, ImportRow[]>;

function FinancialData() {
  const queryClient = useQueryClient();
  const fetchWorkspace = useServerFn(getWorkspace);
  const fetchSummary = useServerFn(getSummary);
  const commit = useServerFn(commitImport);
  const enterDemo = useServerFn(enterDemoBusiness);
  const removeBatch = useServerFn(removeImportBatch);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { demoMode, enableDemoMode, disableDemoMode } = useDemoMode();
  const [review, setReview] = useState<ByDataset | null>(null);
  const [activeTab, setActiveTab] = useState<DatasetKey>("customers");
  const [sourceName, setSourceName] = useState<string>("");
  const [skipped, setSkipped] = useState<Array<{ line: number; reason: string }>>([]);
  const [dragging, setDragging] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [consent, setConsent] = useState(false);
  const [showOnlyIssues, setShowOnlyIssues] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<{ inserted: number; updated: number } | null>(null);
  const [buildingTemplate, setBuildingTemplate] = useState(false);

  const workspace = useQuery({
    queryKey: ["workspace"],
    queryFn: async () => {
      // Guard against a tokenless call while the session is gone/being restored.
      const { data } = await supabase.auth.getSession();
      if (!data.session) throw new Error("Not signed in.");
      return fetchWorkspace();
    },
    retry: false,
  });


  const demoQuery = useQuery({
    queryKey: ["demo-business"],
    queryFn: async () => {
      const { data } = await supabase.auth.getSession();
      if (!data.session) throw new Error("Not signed in.");
      return enterDemo({ data: { reload: false } });
    },
    enabled: demoMode,
    retry: false,
  });


  const activeBusiness = demoMode ? (demoQuery.data ?? null) : (workspace.data?.real ?? null);
  const businessId = activeBusiness?.id ?? null;

  const summary = useQuery({
    queryKey: ["summary", businessId],
    queryFn: () => {
      if (!businessId) throw new Error("Workspace not ready yet.");
      return fetchSummary({ data: { businessId } });
    },
    enabled: !!businessId,
  });

  // Never render or validate against a response belonging to the workspace we just left.
  const activeSummary = summary.data?.businessId === businessId ? summary.data : undefined;
  const counts = activeSummary?.counts;
  const totals = activeSummary?.totals;
  const batches = activeSummary?.batches ?? [];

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
    for (const key of DATASET_ORDER) {
      for (const row of validatedByDataset[key] ?? []) {
        total++;
        if (rowHasError(row)) errors++;
        else if (row.issues.some((i) => i.level === "warning")) warnings++;
      }
    }
    return { total, errors, warnings, valid: total - errors };
  }, [validatedByDataset]);

  function resetReview() {
    setReview(null);
    setSourceName("");
    setSkipped([]);
    setConsent(false);
    setShowOnlyIssues(false);
  }

  function loadTable(headers: string[], rows: string[][], name: string) {
    const parsed = parseUnified(headers, rows);
    if (!parsed.hasTypeColumn) {
      toast.error("This CSV has no record_type column.", {
        description: "Download the CashTwin template — it uses one file for all record types.",
      });
      return;
    }
    const totalRows = DATASET_ORDER.reduce((t, k) => t + parsed.byDataset[k].length, 0);
    if (totalRows === 0) {
      toast.error("No recognisable records found in that file.");
      return;
    }
    setReview(parsed.byDataset);
    setSkipped(parsed.skipped);
    setSourceName(name);
    setConsent(false);
    setLastResult(null);
    setActiveTab(DATASET_ORDER.find((k) => parsed.byDataset[k].length > 0) ?? "customers");
    toast.success(`Parsed ${totalRows} records from ${name}.`);
  }

  function loadFile(file: File) {
    const isXlsx = /\.xlsx$/i.test(file.name);
    if (!isXlsx && !/\.csv$/i.test(file.name) && file.type !== "text/csv") {
      toast.error("Only .xlsx or .csv files are supported.");
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      toast.error("That file is larger than 2 MB. Split it into smaller files.");
      return;
    }

    if (isXlsx) {
      void (async () => {
        try {
          const { readWorkbook } = await import("@/lib/import/template");
          const table = await readWorkbook(file);
          if (table.headers.length === 0 || table.rows.length === 0) {
            toast.error("No records found — the Data sheet looks empty.");
            return;
          }
          loadTable(table.headers, table.rows, file.name);
        } catch {
          toast.error("That Excel file could not be read.");
        }
      })();
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => toast.error("We couldn't read that file.");
    reader.onload = () => {
      try {
        const table = parseCsv(String(reader.result ?? ""));
        if (table.headers.length === 0 || table.rows.length === 0) {
          toast.error("No records found — the file looks empty or malformed.");
          return;
        }
        loadTable(table.headers, table.rows, file.name);
      } catch {
        toast.error("That CSV could not be parsed.");
      }
    };
    reader.readAsText(file);
  }

  function saveBlob(blob: Blob, filename: string) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function downloadXlsxTemplate() {
    setBuildingTemplate(true);
    try {
      const { buildTemplateWorkbook } = await import("@/lib/import/template");
      saveBlob(await buildTemplateWorkbook(), "cashtwin-financial-data-template.xlsx");
    } catch {
      toast.error("Could not build the Excel template. Use the CSV template instead.");
    } finally {
      setBuildingTemplate(false);
    }
  }

  function downloadCsvTemplate() {
    // Headers only — a blank sheet, so nothing illustrative can be imported by accident.
    saveBlob(new Blob([toCsv([...UNIFIED_COLUMNS], [])], { type: "text/csv" }), "cashtwin-financial-data-template.csv");
  }


  const commitMutation = useMutation({
    mutationFn: async () => {
      if (!businessId) throw new Error("Workspace not ready yet.");
      const payload = emptyByDataset();
      for (const key of DATASET_ORDER) {
        payload[key] = (validatedByDataset[key] ?? [])
          .filter((r) => !rowHasError(r))
          .map((r) => r.values);
      }
      return commit({
        data: { businessId, sourceName: sourceName || "Manual import", rows: payload },
      });
    },
    onSuccess: (result) => {
      setConfirmOpen(false);
      const remaining = emptyByDataset();
      let remainingCount = 0;
      for (const key of DATASET_ORDER) {
        const bad = (validatedByDataset[key] ?? []).filter(rowHasError).map((r) => r.values);
        remaining[key] = bad;
        remainingCount += bad.length;
      }
      setLastResult({ inserted: result.totalInserted, updated: result.totalUpdated });
      if (remainingCount > 0) {
        setReview(remaining);
        setConsent(false);
      } else {
        resetReview();
      }
      queryClient.invalidateQueries({ queryKey: ["summary", businessId] });
      queryClient.invalidateQueries({ queryKey: ["digital-twin", businessId] });
      toast.success(
        `Confirmed ${result.totalInserted} new and ${result.totalUpdated} updated record(s).`,
        {
          description: remainingCount
            ? `${remainingCount} row(s) still need corrections and were kept in review.`
            : "These records are now trusted CashTwin financial data.",
        },
      );
    },
    onError: (error: Error) =>
      toast.error(error.message || "We couldn't confirm this import. Please try again."),
  });

  const demoMutation = useMutation({
    mutationFn: (reload: boolean) => enterDemo({ data: { reload } }),
    onSuccess: (business, reload) => {
      resetReview();
      setLastResult(null);
      enableDemoMode();
      queryClient.setQueryData(["demo-business"], business);
      queryClient.invalidateQueries({ queryKey: ["summary", business.id] });
      queryClient.invalidateQueries({ queryKey: ["digital-twin", business.id] });
      toast.success(reload ? "Demo business reloaded." : "Demo business loaded.", {
        description: "Sample data lives in its own workspace — your real data is untouched.",
      });
    },
    onError: (error: Error) => toast.error(error.message || "Could not load the demo business."),
  });

  const deleteMutation = useMutation({
    mutationFn: (batchId: string) => removeBatch({ data: { businessId: businessId!, batchId } }),
    onSuccess: () => {
      setPendingDelete(null);
      queryClient.invalidateQueries({ queryKey: ["summary", businessId] });
      queryClient.invalidateQueries({ queryKey: ["digital-twin", businessId] });
      toast.success("Import removed.");
    },
    onError: (error: Error) => toast.error(error.message || "Could not remove that import."),
  });

  async function exitDemo() {
    const realBusinessId = workspace.data?.real.id;
    disableDemoMode();
    resetReview();
    setLastResult(null);
    await queryClient.cancelQueries({ queryKey: ["demo-business"] });
    queryClient.removeQueries({ queryKey: ["demo-business"] });
    queryClient.removeQueries({ queryKey: ["digital-twin"] });
    if (realBusinessId) {
      await queryClient.invalidateQueries({ queryKey: ["summary", realBusinessId] });
    }
    toast.success("Back in your real business.");
  }

  const busy = commitMutation.isPending || demoMutation.isPending;
  const spec = DATASETS[activeTab];
  const activeRows = validatedByDataset[activeTab] ?? [];
  const visibleRows = showOnlyIssues ? activeRows.filter((r) => r.issues.length > 0) : activeRows;

  return (
    <>
      <PageHeader
        title="Financial Data"
        description="One CSV in: parse → validate → review → correct → confirm. Nothing becomes trusted CashTwin data until you approve it."
        actions={
          demoMode ? (
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => demoMutation.mutate(true)}
                disabled={busy}
              >
                {demoMutation.isPending ? (
                  <Loader2 className="mr-1.5 size-4 animate-spin" />
                ) : (
                  <RotateCcw className="mr-1.5 size-4" />
                )}
                Reload demo
              </Button>
              <Button size="sm" variant="ghost" onClick={exitDemo} disabled={busy}>
                <LogOut className="mr-1.5 size-4" /> Exit demo
              </Button>
            </div>
          ) : (
            <Button
              size="sm"
              variant="outline"
              onClick={() => demoMutation.mutate(false)}
              disabled={busy || !workspace.data}
            >
              {demoMutation.isPending ? (
                <Loader2 className="mr-1.5 size-4 animate-spin" />
              ) : (
                <Sparkles className="mr-1.5 size-4" />
              )}
              Load demo business
            </Button>
          )
        }
      />

      {demoMode ? (
        <div className="mb-4 flex flex-wrap items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
          <FlaskConical className="size-4 text-amber-600 dark:text-amber-400" aria-hidden />
          <span className="font-medium">Demo mode — sample business</span>
          <span className="text-muted-foreground">
            Illustrative data in a separate workspace. Your real business data is unchanged.
          </span>
        </div>
      ) : null}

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
              <CardTitle className="text-base">Unified CSV import</CardTitle>
              <CardDescription className="mt-1">
                One template covers customers, invoices, receivables, expenses and payment history.
                The <code className="font-mono text-xs">record_type</code> column decides where each
                row belongs. The Excel template has dropdowns for every status, recurrence and
                direction field, plus an Instructions sheet; CSV uploads remain fully supported.
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="secondary"
                onClick={downloadXlsxTemplate}
                disabled={buildingTemplate}
              >
                {buildingTemplate ? (
                  <Loader2 className="mr-1.5 size-4 animate-spin" />
                ) : (
                  <Download className="mr-1.5 size-4" />
                )}
                Excel template (.xlsx)
              </Button>
              <Button size="sm" variant="ghost" onClick={downloadCsvTemplate}>
                <Download className="mr-1.5 size-4" /> Blank CSV
              </Button>
            </div>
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
                    Import confirmed — {lastResult.inserted} new, {lastResult.updated} updated. Your
                    data summary above is up to date.
                  </span>
                </div>
              ) : null}
              <FileSpreadsheet className="size-8 text-muted-foreground" aria-hidden />
              <p className="mt-3 text-sm font-medium">Drop your CashTwin .xlsx or .csv here</p>
              <p className="mt-1 max-w-sm text-xs text-muted-foreground">
Excel (.xlsx) or CSV, up to 2 MB. Headers are matched deterministically — download the
                template if you're unsure of the columns.
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <Button size="sm" onClick={() => fileInputRef.current?.click()}>
                  <Upload className="mr-1.5 size-4" /> Choose file
                </Button>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.csv,text/csv"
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
                    disabled={stats.valid === 0 || busy}
                  >
                    Confirm {stats.valid} record{stats.valid === 1 ? "" : "s"}
                  </Button>
                </div>
              </div>

              {skipped.length > 0 ? (
                <div className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
                  <AlertTriangle
                    className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400"
                    aria-hidden
                  />
                  <p>
                    {skipped.length} CSV row{skipped.length === 1 ? "" : "s"} were not recognised and
                    are not part of this import: {skipped.slice(0, 3).map((s) => `line ${s.line} — ${s.reason}`).join("; ")}
                    {skipped.length > 3 ? " …" : ""}
                  </p>
                </div>
              ) : null}

              {stats.errors > 0 ? (
                <div className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
                  <p>
                    {stats.errors} row{stats.errors === 1 ? "" : "s"} can't be imported yet. Fix the
                    highlighted fields — invalid rows are never discarded silently, and only valid
                    rows are confirmed.
                  </p>
                </div>
              ) : null}

              <div className="overflow-x-auto pb-1">
                <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as DatasetKey)}>
                  <TabsList aria-label="Record type">
                    {DATASET_ORDER.map((key) => (
                      <TabsTrigger key={key} value={key}>
                        {DATASETS[key].label}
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
                      <th className="w-10 px-3 py-2 text-xs font-medium text-muted-foreground">#</th>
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
                          <td className="px-3 py-2 text-xs text-muted-foreground">{row.index + 1}</td>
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
                                {field.type === "select" && field.options ? (
                                  <Select {...(value ? { value } : {})} onValueChange={update}>
                                    <SelectTrigger
                                      className={cn("h-8 text-xs", hasError && "border-destructive")}
                                    >
                                      <SelectValue placeholder="Select" />
                                    </SelectTrigger>
                                    <SelectContent>
                                      {field.options.map((o) => (
                                        <SelectItem key={o} value={o}>
                                          {o.replace(/_/g, " ")}
                                        </SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                ) : (
                                  <Input
                                    value={value}
                                    onChange={(e) => update(e.target.value)}
                                    type={field.type === "date" ? "date" : "text"}
                                    inputMode={field.type === "number" ? "decimal" : undefined}
                                    aria-label={`${field.label}, row ${row.index + 1}`}
                                    aria-invalid={hasError || undefined}
                                    className={cn(
                                      "h-8 text-xs",
                                      field.type === "number" && "font-mono tabular-nums",
                                      hasError && "border-destructive focus-visible:ring-destructive",
                                    )}
                                  />
                                )}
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
                          No {spec.label.toLowerCase()} rows in this file.
                        </td>
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </div>

              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  setReview((prev) =>
                    prev ? { ...prev, [activeTab]: [...prev[activeTab], emptyRow(activeTab)] } : prev,
                  )
                }
              >
                Add a {spec.label.toLowerCase()} row manually
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="mt-4">
        <CardHeader>
          <CardTitle className="text-base">Confirmed imports</CardTitle>
          <CardDescription>
            Each confirmed CSV is kept as an import batch. Removing a batch removes only the records
            it created.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {batches.length === 0 ? (
            <p className="text-sm text-muted-foreground">No confirmed imports yet.</p>
          ) : (
            <ul className="divide-y rounded-lg border">
              {batches.map((batch) => (
                <li
                  key={batch.id}
                  className="flex flex-wrap items-center gap-2 px-3 py-2.5 text-sm"
                >
                  <span className="truncate font-medium">{batch.source_name}</span>
                  <span className="text-xs text-muted-foreground">
                    {new Date(batch.created_at).toLocaleString()}
                  </span>
                  <span className="font-mono text-xs tabular-nums text-muted-foreground">
                    {Object.values(batch.counts ?? {}).reduce((t, n) => t + Number(n || 0), 0)}{" "}
                    records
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

      <FinancialStatePanel
        businessId={businessId}
        workspaceLabel={demoMode ? "demo business" : "real business"}
      />



      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ShieldCheck className="size-4 text-primary" aria-hidden /> Confirm import
            </DialogTitle>
            <DialogDescription>
              {stats.valid} valid record{stats.valid === 1 ? "" : "s"} will be saved to{" "}
              <span className="font-medium">{activeBusiness?.name}</span>
              {demoMode ? " (demo business)" : ""}. Rows with errors stay in review.
            </DialogDescription>
          </DialogHeader>
          <div className="flex items-start gap-2 rounded-lg border bg-muted/20 p-3">
            <Checkbox id="consent" checked={consent} onCheckedChange={(v) => setConsent(v === true)} />
            <Label htmlFor="consent" className="text-sm font-normal leading-snug">
              I authorise CashTwin to use this financial data for cash-flow planning and analysis for
              this business. I can correct or remove it later.
            </Label>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setConfirmOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => commitMutation.mutate()}
              disabled={!consent || commitMutation.isPending}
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
              Only the records created by this import batch are removed. Other imports and customers
              referenced elsewhere are kept.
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
    </>
  );
}

function formatInr(value: number): string {
  return new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(value);
}
