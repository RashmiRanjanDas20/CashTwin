import { useMemo, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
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
import { parseCsv, normalizeHeader, toCsv } from "@/lib/import/csv";
import {
  DATASETS,
  DATASET_ORDER,
  emptyRow,
  rowHasError,
  validateRows,
  type DatasetKey,
  type ImportRow,
} from "@/lib/import/datasets";
import { buildDemoRows } from "@/lib/import/demo";
import { commitImport, getWorkspace } from "@/lib/import.functions";

export const Route = createFileRoute("/_authenticated/financial-data")({
  head: () => ({
    meta: [
      { title: "Financial Data — CashTwin" },
      {
        name: "description",
        content:
          "Import, review and correct invoices, receivables, expenses and payment history before they feed the CashTwin digital twin.",
      },
      { property: "og:title", content: "Financial Data — CashTwin" },
      {
        property: "og:description",
        content: "Import, review and correct your financial records with full consent and control.",
      },
    ],
  }),
  component: FinancialData,
});

const MAX_FILE_BYTES = 2 * 1024 * 1024;

function FinancialData() {
  const queryClient = useQueryClient();
  const fetchWorkspace = useServerFn(getWorkspace);
  const commit = useServerFn(commitImport);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [dataset, setDataset] = useState<DatasetKey>("customers");
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [sourceName, setSourceName] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [consent, setConsent] = useState(false);
  const [showOnlyIssues, setShowOnlyIssues] = useState(false);

  const workspace = useQuery({
    queryKey: ["workspace"],
    queryFn: () => fetchWorkspace(),
  });

  const spec = DATASETS[dataset];

  const validated = useMemo(
    () =>
      validateRows(dataset, rows, {
        knownCustomers: workspace.data?.validation.knownCustomers ?? [],
        knownInvoiceNumbers: workspace.data?.validation.knownInvoiceNumbers ?? [],
      }),
    [dataset, rows, workspace.data],
  );

  const errorCount = validated.filter(rowHasError).length;
  const warningCount = validated.filter(
    (r) => !rowHasError(r) && r.issues.some((i) => i.level === "warning"),
  ).length;
  const validCount = validated.length - errorCount;

  const visibleRows = showOnlyIssues
    ? validated.filter((r) => r.issues.length > 0)
    : validated;

  function resetReview() {
    setRows([]);
    setSourceName(null);
    setConsent(false);
    setShowOnlyIssues(false);
  }

  function loadFile(file: File) {
    if (!/\.csv$/i.test(file.name) && file.type !== "text/csv") {
      toast.error("Only .csv files are supported.");
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      toast.error("That file is larger than 2 MB. Split it into smaller files.");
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
        const mapped = mapRows(dataset, table.headers, table.rows);
        if (mapped.matched === 0) {
          toast.error(
            `None of the columns matched ${spec.label}. Download the template to see expected headers.`,
          );
          return;
        }
        setRows(mapped.rows);
        setSourceName(file.name);
        setConsent(false);
        toast.success(`Parsed ${mapped.rows.length} rows from ${file.name}.`);
      } catch {
        toast.error("That CSV could not be parsed.");
      }
    };
    reader.readAsText(file);
  }

  function loadDemo() {
    setRows(buildDemoRows(dataset));
    setSourceName(`Demo ${spec.label.toLowerCase()} (sample data)`);
    setConsent(false);
    toast.success(`Loaded sample ${spec.label.toLowerCase()} into review.`);
  }

  function downloadTemplate() {
    const headers = spec.fields.map((f) => f.key);
    const sample = buildDemoRows(dataset).slice(0, 3).map((r) => headers.map((h) => r[h] ?? ""));
    const blob = new Blob([toCsv(headers, sample)], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `cashtwin-${dataset}-template.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const commitMutation = useMutation({
    mutationFn: async () => {
      const businessId = workspace.data?.business.id;
      if (!businessId) throw new Error("Workspace not ready yet.");
      const payload = validated.filter((r) => !rowHasError(r)).map((r) => r.values);
      return commit({ data: { businessId, dataset, rows: payload } });
    },
    onSuccess: (result) => {
      setConfirmOpen(false);
      const kept = validated.filter(rowHasError);
      setRows(kept.map((r) => r.values));
      setConsent(false);
      queryClient.invalidateQueries({ queryKey: ["workspace"] });
      toast.success(
        `Confirmed ${result.inserted} new and ${result.updated} updated ${spec.label.toLowerCase()} record(s).`,
        {
          description: kept.length
            ? `${kept.length} row(s) still need corrections and were kept in review.`
            : "These records are now trusted CashTwin financial data.",
        },
      );
    },
    onError: (error: Error) => {
      toast.error(error.message || "We couldn't confirm this import. Please try again.");
    },
  });

  const importAllDemo = useMutation({
    mutationFn: async () => {
      const businessId = workspace.data?.business.id;
      if (!businessId) throw new Error("Workspace not ready yet.");
      let total = 0;
      for (const key of DATASET_ORDER) {
        const result = await commit({
          data: { businessId, dataset: key, rows: buildDemoRows(key) },
        });
        total += result.inserted + result.updated;
      }
      return total;
    },
    onSuccess: (total) => {
      resetReview();
      queryClient.invalidateQueries({ queryKey: ["workspace"] });
      toast.success(`Demo business loaded — ${total} records confirmed.`, {
        description: "Illustrative sample data, not a real company.",
      });
    },
    onError: (error: Error) => toast.error(error.message || "Demo import failed."),
  });

  const counts = workspace.data?.counts;
  const busy = commitMutation.isPending || importAllDemo.isPending;

  return (
    <>
      <PageHeader
        title="Financial Data"
        description="Import → parse → validate → review → correct → confirm. Nothing becomes trusted CashTwin data until you approve it."
        actions={
          <Button
            size="sm"
            variant="outline"
            onClick={() => importAllDemo.mutate()}
            disabled={busy || !workspace.data}
          >
            {importAllDemo.isPending ? (
              <Loader2 className="mr-1.5 size-4 animate-spin" />
            ) : (
              <Sparkles className="mr-1.5 size-4" />
            )}
            Load demo business
          </Button>
        }
      />

      <div className="mb-4 grid gap-3 sm:grid-cols-3 xl:grid-cols-5">
        {DATASET_ORDER.map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => {
              setDataset(key);
              resetReview();
            }}
            className={cn(
              "rounded-xl border p-3 text-left transition-colors",
              dataset === key ? "border-primary bg-accent/40" : "hover:bg-accent/30",
            )}
          >
            <span className="block text-xs font-medium text-muted-foreground">
              {DATASETS[key].label}
            </span>
            <span className="mt-1 block font-mono text-xl font-semibold tabular-nums">
              {counts ? counts[key] : "—"}
            </span>
            <span className="text-[0.6875rem] text-muted-foreground">confirmed records</span>
          </button>
        ))}
      </div>

      <Card>
        <CardHeader className="gap-2">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle className="text-base">Import {spec.label}</CardTitle>
              <CardDescription className="mt-1">{spec.description}</CardDescription>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="ghost" onClick={downloadTemplate}>
                <Download className="mr-1.5 size-4" /> Template
              </Button>
              <Button size="sm" variant="secondary" onClick={loadDemo} disabled={busy}>
                <Sparkles className="mr-1.5 size-4" /> Sample data
              </Button>
            </div>
          </div>
          <div className="overflow-x-auto pb-1">
            <Tabs value={dataset} onValueChange={(v) => { setDataset(v as DatasetKey); resetReview(); }}>
              <TabsList aria-label="Record type">
                {DATASET_ORDER.map((key) => (
                  <TabsTrigger key={key} value={key}>
                    {DATASETS[key].label}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          </div>
        </CardHeader>

        <CardContent>
          {rows.length === 0 ? (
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
              <FileSpreadsheet className="size-8 text-muted-foreground" aria-hidden />
              <p className="mt-3 text-sm font-medium">
                Drop a {spec.label.toLowerCase()} CSV here
              </p>
              <p className="mt-1 max-w-sm text-xs text-muted-foreground">
                CSV only, up to 2 MB. Headers are matched automatically — download the template if
                you're unsure of the columns.
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <Button size="sm" onClick={() => fileInputRef.current?.click()}>
                  <Upload className="mr-1.5 size-4" /> Choose CSV
                </Button>
                <Button size="sm" variant="outline" onClick={loadDemo}>
                  Use sample data
                </Button>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,text/csv"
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
                <Badge variant="secondary">{validated.length} rows</Badge>
                <Badge className="bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                  {validCount} ready
                </Badge>
                {errorCount > 0 ? (
                  <Badge variant="destructive">{errorCount} need fixing</Badge>
                ) : null}
                {warningCount > 0 ? (
                  <Badge className="bg-amber-500/15 text-amber-600 dark:text-amber-400">
                    {warningCount} warnings
                  </Badge>
                ) : null}
                <div className="ml-auto flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setShowOnlyIssues((v) => !v)}
                    disabled={errorCount + warningCount === 0}
                  >
                    {showOnlyIssues ? "Show all rows" : "Show only issues"}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={resetReview} disabled={busy}>
                    Discard
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => setConfirmOpen(true)}
                    disabled={validCount === 0 || busy}
                  >
                    Confirm {validCount} record{validCount === 1 ? "" : "s"}
                  </Button>
                </div>
              </div>

              {errorCount > 0 ? (
                <div className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
                  <p>
                    {errorCount} row{errorCount === 1 ? "" : "s"} can't be imported yet. Fix the
                    highlighted fields below — invalid rows are never discarded silently, and only
                    valid rows are confirmed.
                  </p>
                </div>
              ) : null}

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
                          <td className="px-3 py-2 text-xs text-muted-foreground">
                            {row.index + 1}
                          </td>
                          {spec.fields.map((field) => {
                            const issues = row.issues.filter((i) => i.field === field.key);
                            const hasError = issues.some((i) => i.level === "error");
                            const value = row.values[field.key] ?? "";
                            const update = (next: string) =>
                              setRows((prev) =>
                                prev.map((r, i) =>
                                  i === row.index ? { ...r, [field.key]: next } : r,
                                ),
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
                                setRows((prev) => prev.filter((_, i) => i !== row.index))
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

              <Button
                size="sm"
                variant="outline"
                onClick={() => setRows((prev) => [...prev, emptyRow(dataset)])}
              >
                Add a row manually
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ShieldCheck className="size-4 text-primary" aria-hidden /> Confirm import
            </DialogTitle>
            <DialogDescription>
              {validCount} valid {spec.label.toLowerCase()} record
              {validCount === 1 ? "" : "s"} will be saved to{" "}
              <span className="font-medium">{workspace.data?.business.name}</span>. Rows with errors
              stay in review.
            </DialogDescription>
          </DialogHeader>
          <div className="flex items-start gap-2 rounded-lg border bg-muted/20 p-3">
            <Checkbox
              id="consent"
              checked={consent}
              onCheckedChange={(v) => setConsent(v === true)}
            />
            <Label htmlFor="consent" className="text-sm font-normal leading-snug">
              I authorise CashTwin to use this financial data for cash-flow planning and analysis
              for this business. I can correct or remove it later.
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
              Confirm & save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function mapRows(dataset: DatasetKey, headers: string[], rawRows: string[][]) {
  const spec = DATASETS[dataset];
  const normalized = headers.map(normalizeHeader);
  const indexByField = new Map<string, number>();
  let matched = 0;

  for (const field of spec.fields) {
    const candidates = [field.key, ...(field.aliases ?? [])].map(normalizeHeader);
    const idx = normalized.findIndex((h) => candidates.includes(h));
    if (idx >= 0) {
      indexByField.set(field.key, idx);
      matched++;
    }
  }

  const rows = rawRows.map((cells) => {
    const row = emptyRow(dataset);
    for (const [key, idx] of indexByField) row[key] = (cells[idx] ?? "").trim();
    return row;
  });

  return { rows, matched };
}
