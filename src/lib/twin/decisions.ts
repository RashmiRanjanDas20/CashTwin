/**
 * CashTwin C7 — Decisions layer.
 *
 * Planning options only. This module does NOT contain a second forecasting
 * engine: every option is expressed as a temporary, in-memory transformation of
 * the already-confirmed C4 `TwinInput`, which is then run through the exact same
 * `buildDigitalTwin` (C4) + `analyzeForecastRisk` (C5) pipeline used by Forecast,
 * Risk and the C6 Stress Lab. Nothing here writes to the database and nothing
 * here mutates the caller's input.
 */

import { buildDigitalTwin, type TwinInput, type TwinScenario } from "./engine";
import { analyzeForecastRisk, type ForecastRiskAnalysis } from "./risk";

export const DECISION_DISCLAIMER =
  "Planning simulations only. CashTwin does not approve, arrange or execute any financing, and no financial record is changed by exploring an option.";

export type DecisionCategory = "non_debt" | "invoice_finance" | "working_capital";

export type DecisionOptionId =
  | "receivable_acceleration"
  | "expense_reduction"
  | "supplier_terms"
  | "invoice_discounting"
  | "working_capital_loan";

export type DecisionParamKey =
  | "accelerationDays"
  | "discountPercent"
  | "expenseReductionPercent"
  | "supplierExtensionDays"
  | "advancePercent"
  | "financeFeePercentPerMonth"
  | "loanAmount"
  | "annualRatePercent"
  | "tenorMonths";

export type DecisionParams = Partial<Record<DecisionParamKey, number>>;

export type DecisionParamSpec = {
  key: DecisionParamKey;
  label: string;
  min: number;
  max: number;
  step: number;
  unit: "days" | "percent" | "currency" | "months";
  help: string;
};

export type DecisionImpact = {
  available: boolean;
  minimumCash: number | null;
  minimumCashDelta: number | null;
  minimumCashDate: string | null;
  gapDate: string | null;
  gapClosed: boolean;
  gapDelayedDays: number | null;
  shortfall: number | null;
  shortfallReduction: number | null;
  daysBelowThreshold: number;
  daysBelowThresholdDelta: number;
  closingBalance: number | null;
  resilienceScore: number | null;
  resilienceDelta: number | null;
};

export type DecisionEvaluation = {
  id: DecisionOptionId;
  category: DecisionCategory;
  categoryLabel: string;
  name: string;
  action: string;
  params: DecisionParams;
  paramSpecs: DecisionParamSpec[];
  /** False when the confirmed data cannot support this option at all. */
  applicable: boolean;
  unavailableReason: string | null;
  /** Why this option surfaced — each entry cites a confirmed data or risk signal. */
  triggers: string[];
  assumptions: string[];
  tradeOffs: string[];
  estimatedCost: number;
  costBasis: string;
  impact: DecisionImpact;
  analysis: ForecastRiskAnalysis;
  explanation: string;
};

export type DecisionsResult = {
  asOf: string;
  currency: string;
  horizonDays: number;
  /** Whether the comparison basis is the untouched baseline or a stress scenario. */
  basis: "baseline" | "scenario";
  scenario: TwinScenario;
  baseline: ForecastRiskAnalysis;
  options: DecisionEvaluation[];
  recommendedId: DecisionOptionId | null;
  recommendation: string;
  disclaimer: string;
};

const DAY_MS = 86_400_000;

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function toDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const d = new Date(`${String(value).slice(0, 10)}T00:00:00.000Z`);
  return Number.isNaN(d.getTime()) ? null : d;
}

function iso(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function shift(value: string, days: number): string {
  return iso(new Date(new Date(`${value}T00:00:00.000Z`).getTime() + days * DAY_MS));
}

function daysBetween(a: string, b: string): number {
  return Math.round(
    (new Date(`${a}T00:00:00.000Z`).getTime() - new Date(`${b}T00:00:00.000Z`).getTime()) / DAY_MS,
  );
}

function money(value: number, currency: string): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(value);
}

function day(value: string | null): string {
  if (!value) return "—";
  return new Date(`${value}T00:00:00.000Z`).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

const CATEGORY_LABEL: Record<DecisionCategory, string> = {
  non_debt: "Non-debt",
  invoice_finance: "Invoice finance",
  working_capital: "Working capital",
};

export const DECISION_PARAM_SPECS: Record<DecisionOptionId, DecisionParamSpec[]> = {
  receivable_acceleration: [
    {
      key: "accelerationDays",
      label: "Days earlier",
      min: 5,
      max: 45,
      step: 5,
      unit: "days",
      help: "How much earlier customers are assumed to pay in exchange for the discount.",
    },
    {
      key: "discountPercent",
      label: "Early-payment discount",
      min: 0.5,
      max: 5,
      step: 0.5,
      unit: "percent",
      help: "Discount offered on the accelerated invoice value.",
    },
  ],
  expense_reduction: [
    {
      key: "expenseReductionPercent",
      label: "Outflow reduction",
      min: 5,
      max: 20,
      step: 1,
      unit: "percent",
      help: "Assumed reduction applied to expected outflows across the horizon.",
    },
  ],
  supplier_terms: [
    {
      key: "supplierExtensionDays",
      label: "Extra supplier days",
      min: 5,
      max: 45,
      step: 5,
      unit: "days",
      help: "Assumed extension negotiated on payable due dates.",
    },
  ],
  invoice_discounting: [
    {
      key: "advancePercent",
      label: "Advance rate",
      min: 50,
      max: 90,
      step: 5,
      unit: "percent",
      help: "Share of eligible invoice value advanced up front.",
    },
    {
      key: "financeFeePercentPerMonth",
      label: "Fee per month",
      min: 0.5,
      max: 3,
      step: 0.25,
      unit: "percent",
      help: "Discounting fee charged per month on the advanced amount.",
    },
  ],
  working_capital_loan: [
    {
      key: "loanAmount",
      label: "Facility amount",
      min: 50_000,
      max: 5_000_000,
      step: 50_000,
      unit: "currency",
      help: "Short-term facility drawn to bridge the projected gap.",
    },
    {
      key: "annualRatePercent",
      label: "Interest rate (p.a.)",
      min: 8,
      max: 24,
      step: 0.5,
      unit: "percent",
      help: "Assumed annual interest rate on the drawn amount.",
    },
    {
      key: "tenorMonths",
      label: "Tenor",
      min: 3,
      max: 12,
      step: 1,
      unit: "months",
      help: "Months until the principal is repaid in full.",
    },
  ],
};

function clampParam(spec: DecisionParamSpec, value: number): number {
  const v = Number.isFinite(value) ? value : spec.min;
  return Math.min(spec.max, Math.max(spec.min, v));
}

/** Deterministic defaults derived from the business's own confirmed numbers. */
export function defaultParams(id: DecisionOptionId, baseline: ForecastRiskAnalysis): DecisionParams {
  switch (id) {
    case "receivable_acceleration":
      return { accelerationDays: 15, discountPercent: 2 };
    case "expense_reduction":
      return { expenseReductionPercent: 10 };
    case "supplier_terms":
      return { supplierExtensionDays: 15 };
    case "invoice_discounting":
      return { advancePercent: 80, financeFeePercentPerMonth: 1.5 };
    case "working_capital_loan": {
      const need = baseline.forecast.shortfall ?? 0;
      const rounded = Math.min(5_000_000, Math.max(50_000, Math.ceil(need / 50_000) * 50_000));
      return { loanAmount: rounded, annualRatePercent: 15, tenorMonths: 6 };
    }
  }
}

function resolveParams(
  id: DecisionOptionId,
  baseline: ForecastRiskAnalysis,
  overrides?: DecisionParams,
): DecisionParams {
  const merged = { ...defaultParams(id, baseline), ...(overrides ?? {}) };
  const out: DecisionParams = {};
  for (const spec of DECISION_PARAM_SPECS[id]) {
    out[spec.key] = clampParam(spec, merged[spec.key] ?? spec.min);
  }
  return out;
}

type OpenItem = ReturnType<typeof buildDigitalTwin>["receivables"]["items"][number];

/** Adds a temporary, simulation-only outflow (a decision cost) to a cloned input. */
function withCost(input: TwinInput, name: string, amount: number, date: string): TwinInput {
  if (amount <= 0) return input;
  return {
    ...input,
    expenses: [
      ...input.expenses,
      {
        id: `decision-cost-${name}-${date}`,
        name,
        amount: round2(amount),
        frequency: "one_time",
        category: "decision_simulation",
        next_due_date: date,
        is_active: true,
      },
    ],
  };
}

/** Adds a temporary, simulation-only inflow to a cloned input. */
function withInflow(input: TwinInput, id: string, amount: number, date: string): TwinInput {
  if (amount <= 0) return input;
  return {
    ...input,
    receivables: [
      ...input.receivables,
      {
        id: `decision-inflow-${id}`,
        customer_id: null,
        invoice_id: null,
        amount: round2(amount),
        expected_date: date,
        status: "pending",
      },
    ],
  };
}

type Applied = { input: TwinInput; cost: number; costBasis: string; note: string | null };

/**
 * Builds the simulated input for an option. Only copies are modified — the
 * confirmed records handed in by the caller are never touched.
 */
function applyOption(
  id: DecisionOptionId,
  params: DecisionParams,
  input: TwinInput,
  openItems: OpenItem[],
  currency: string,
): Applied {
  const asOf = input.asOf;
  const horizonEnd = shift(asOf, input.horizonDays);
  const futureItems = openItems.filter(
    (i) => i.expectedDate !== null && i.expectedDate > asOf && i.expectedDate <= horizonEnd,
  );

  switch (id) {
    case "receivable_acceleration": {
      const days = params.accelerationDays ?? 0;
      const discount = params.discountPercent ?? 0;
      const shifted = new Map<string, string>();
      let accelerated = 0;
      let earliest: string | null = null;
      for (const item of futureItems) {
        const target = shift(item.expectedDate!, -days);
        const next = target <= asOf ? shift(asOf, 1) : target;
        if (next >= item.expectedDate!) continue;
        shifted.set(`${item.source}:${item.id}`, next);
        accelerated = round2(accelerated + item.amount);
        if (earliest === null || next < earliest) earliest = next;
      }
      const next: TwinInput = {
        ...input,
        invoices: input.invoices.map((inv) => {
          const date = shifted.get(`invoice:${inv.id}`);
          return date ? { ...inv, expected_payment_date: date } : inv;
        }),
        receivables: input.receivables.map((r) => {
          const date = shifted.get(`receivable:${r.id}`);
          return date ? { ...r, expected_date: date } : r;
        }),
      };
      const cost = round2((accelerated * discount) / 100);
      return {
        input: withCost(next, "early-payment-discount", cost, earliest ?? shift(asOf, 1)),
        cost,
        costBasis: `${discount}% discount on ${money(accelerated, currency)} of invoices pulled forward by ${days} day(s).`,
        note: accelerated > 0 ? null : "No future-dated receivables can be pulled forward.",
      };
    }

    case "expense_reduction": {
      const pct = params.expenseReductionPercent ?? 0;
      const factor = 1 - pct / 100;
      return {
        input: {
          ...input,
          expenses: input.expenses.map((e) => ({ ...e, amount: round2(e.amount * factor) })),
        },
        cost: 0,
        costBasis: `No cash cost. Expected outflows are assumed ${pct}% lower across the horizon.`,
        note: input.expenses.length > 0 ? null : "No expenses on record to reduce.",
      };
    }

    case "supplier_terms": {
      const days = params.supplierExtensionDays ?? 0;
      return {
        input: {
          ...input,
          expenses: input.expenses.map((e) =>
            e.next_due_date ? { ...e, next_due_date: shift(e.next_due_date, days) } : e,
          ),
        },
        cost: 0,
        costBasis: `No direct cash cost. Payable due dates are assumed ${days} day(s) later.`,
        note: input.expenses.some((e) => e.next_due_date)
          ? null
          : "No dated payables to renegotiate.",
      };
    }

    case "invoice_discounting": {
      const advanceRate = (params.advancePercent ?? 0) / 100;
      const feeRate = (params.financeFeePercentPerMonth ?? 0) / 100;
      const eligible = futureItems.filter((i) => i.source === "invoice");
      const advanceDate = shift(asOf, 3);
      let advanceTotal = 0;
      let fee = 0;
      const residual = new Map<string, number>();
      for (const item of eligible) {
        const advance = round2(item.amount * advanceRate);
        advanceTotal = round2(advanceTotal + advance);
        const months = Math.max(1, daysBetween(item.expectedDate!, advanceDate)) / 30;
        fee = round2(fee + advance * feeRate * months);
        residual.set(item.id, round2(item.amount - advance));
      }
      let next: TwinInput = {
        ...input,
        invoices: input.invoices.map((inv) =>
          residual.has(inv.id) ? { ...inv, amount: residual.get(inv.id)! } : inv,
        ),
      };
      next = withInflow(next, "invoice-advance", advanceTotal, advanceDate);
      next = withCost(next, "discounting-fee", fee, advanceDate);
      return {
        input: next,
        cost: fee,
        costBasis: `${params.financeFeePercentPerMonth}% per month on ${money(advanceTotal, currency)} advanced against ${eligible.length} invoice(s), held to their expected payment dates.`,
        note: eligible.length > 0 ? null : "No future-dated invoices are eligible for discounting.",
      };
    }

    case "working_capital_loan": {
      const amount = params.loanAmount ?? 0;
      const rate = (params.annualRatePercent ?? 0) / 100;
      const tenor = params.tenorMonths ?? 0;
      const drawDate = shift(asOf, 5);
      const monthlyInterest = round2((amount * rate) / 12);
      let next = withInflow(input, "working-capital-drawdown", amount, drawDate);
      next = {
        ...next,
        expenses: [
          ...next.expenses,
          {
            id: "decision-wc-interest",
            name: "Working-capital interest",
            amount: monthlyInterest,
            frequency: "monthly",
            category: "decision_simulation",
            next_due_date: shift(drawDate, 30),
            is_active: true,
          },
        ],
      };
      const repayDate = shift(drawDate, tenor * 30);
      next = withCost(next, "principal-repayment", amount, repayDate);
      return {
        input: next,
        cost: round2(monthlyInterest * tenor),
        costBasis: `${params.annualRatePercent}% p.a. on ${money(amount, currency)} for ${tenor} month(s) — interest only; principal repaid on ${day(repayDate)}.`,
        note: amount > 0 ? null : "Set a facility amount to simulate this option.",
      };
    }
  }
}

const STATIC: Record<
  DecisionOptionId,
  { category: DecisionCategory; name: string; action: string; assumptions: string[]; tradeOffs: string[] }
> = {
  receivable_acceleration: {
    category: "non_debt",
    name: "Receivable acceleration",
    action: "Offer an early-payment discount so customers settle open invoices sooner.",
    assumptions: [
      "Every future-dated open receivable is assumed to accept the offer.",
      "Accelerated inflows never land before tomorrow.",
      "The discount is paid out of the invoice value on the accelerated date.",
    ],
    tradeOffs: [
      "Reduces realised revenue on every discounted invoice.",
      "Customers may expect the same discount on future invoices.",
    ],
  },
  expense_reduction: {
    category: "non_debt",
    name: "Expense reduction",
    action: "Reduce expected outflows across the planning horizon.",
    assumptions: [
      "The reduction applies uniformly to expected outflows on record.",
      "No penalty or one-off cost is assumed for cutting spend.",
    ],
    tradeOffs: [
      "Requires real operational cuts — deferring the decision does not deliver the saving.",
      "Uniform cuts may hit capacity or delivery commitments.",
    ],
  },
  supplier_terms: {
    category: "non_debt",
    name: "Supplier-term negotiation",
    action: "Negotiate later payment dates on payables already on record.",
    assumptions: [
      "Suppliers accept the extension without a price increase or late fee.",
      "Payable amounts stay unchanged; only their timing moves.",
    ],
    tradeOffs: [
      "Outflows are postponed, not removed — they land later in the horizon.",
      "Can strain supplier relationships if used repeatedly.",
    ],
  },
  invoice_discounting: {
    category: "invoice_finance",
    name: "Invoice discounting",
    action: "Advance part of the value of open invoices, and receive the balance when the customer pays.",
    assumptions: [
      "Only future-dated open invoices inside the horizon are eligible.",
      "The advance settles three days from today; fees accrue to each invoice's expected payment date.",
      "The financier collects the advanced share; the residual reaches you on the original expected date.",
    ],
    tradeOffs: [
      "Fees reduce the net value of every financed invoice.",
      "Customer payment behaviour still drives the residual — a late payer raises the effective fee.",
      "This is a planning simulation, not an offer, approval or arrangement of finance.",
    ],
  },
  working_capital_loan: {
    category: "working_capital",
    name: "Short-term working capital",
    action: "Draw a short-term facility to bridge the projected gap, then repay it over the tenor.",
    assumptions: [
      "The facility is drawn five days from today at the stated rate.",
      "Interest is serviced monthly; principal is repaid in full at the end of the tenor.",
      "No processing fee, security or covenant cost is modelled.",
    ],
    tradeOffs: [
      "Adds a fixed repayment obligation that lands inside or just beyond the horizon.",
      "Interest is a real cash cost even if the gap does not materialise.",
      "CashTwin does not assess eligibility and makes no lending or credit decision.",
    ],
  },
};

function triggersFor(id: DecisionOptionId, b: ForecastRiskAnalysis, currency: string): string[] {
  const out: string[] = [];
  const f = b.forecast;
  const gap = f.gapDate
    ? `Forecast: projected cash first falls below the safe-cash threshold on ${day(f.gapDate)}, with a maximum shortfall of ${money(f.shortfall ?? 0, currency)}.`
    : null;

  switch (id) {
    case "receivable_acceleration":
      if (gap) out.push(gap);
      if (b.concentration.available && b.concentration.topCustomer) {
        out.push(
          `Risk: ${b.concentration.topCustomer.customerName} holds ${b.concentration.topShare}% of outstanding receivables (${b.concentration.level} concentration).`,
        );
      }
      if (b.delayedPayment.available && (b.delayedPayment.averageDelayDays ?? 0) > 0) {
        out.push(
          `Payment history: customers pay on average ${b.delayedPayment.averageDelayDays} day(s) after the agreed date.`,
        );
      }
      break;
    case "expense_reduction":
      if (gap) out.push(gap);
      out.push(
        `Digital twin: expected outflows of ${money(f.expectedOutflows, currency)} over the ${f.horizonDays}-day horizon against inflows of ${money(f.expectedInflows, currency)}.`,
      );
      break;
    case "supplier_terms":
      if (gap) out.push(gap);
      out.push(
        `Digital twin: outflow timing is the lever — ${f.daysBelowThreshold} day(s) of the horizon are projected below the threshold.`,
      );
      break;
    case "invoice_discounting":
      if (gap) out.push(gap);
      if (b.delayedPayment.available) {
        out.push(
          `Payment history: ${b.delayedPayment.lateCount} of ${b.delayedPayment.sampleCount} comparable payments arrived late.`,
        );
      }
      if (b.delayedPayment.overdueTotal > 0) {
        out.push(`Receivables: ${money(b.delayedPayment.overdueTotal, currency)} is already overdue.`);
      }
      break;
    case "working_capital_loan":
      if (gap) out.push(gap);
      if (b.resilience.score !== null) {
        out.push(
          `Resilience indicator: ${b.resilience.score}/100 (${b.resilience.band}) — a bridge may be needed if non-debt levers are not enough.`,
        );
      }
      break;
  }
  if (out.length === 0) {
    out.push(
      `Forecast: no liquidity gap in the current ${f.horizonDays}-day projection — this option is shown for comparison only.`,
    );
  }
  return out;
}

function impactOf(option: ForecastRiskAnalysis, base: ForecastRiskAnalysis): DecisionImpact {
  const of = option.forecast;
  const bf = base.forecast;
  const available = of.available && bf.available;
  const minCash = of.lowest?.balance ?? null;
  const baseMin = bf.lowest?.balance ?? null;
  return {
    available,
    minimumCash: minCash,
    minimumCashDelta: minCash !== null && baseMin !== null ? round2(minCash - baseMin) : null,
    minimumCashDate: of.lowest?.date ?? null,
    gapDate: of.gapDate,
    gapClosed: bf.gapDate !== null && of.gapDate === null,
    gapDelayedDays:
      bf.gapDate && of.gapDate ? daysBetween(of.gapDate, bf.gapDate) : null,
    shortfall: of.shortfall,
    shortfallReduction:
      of.shortfall !== null && bf.shortfall !== null ? round2(bf.shortfall - of.shortfall) : null,
    daysBelowThreshold: of.daysBelowThreshold,
    daysBelowThresholdDelta: of.daysBelowThreshold - bf.daysBelowThreshold,
    closingBalance: of.closingBalance,
    resilienceScore: option.resilience.score,
    resilienceDelta:
      option.resilience.score !== null && base.resilience.score !== null
        ? round2(option.resilience.score - base.resilience.score)
        : null,
  };
}

function explain(
  name: string,
  impact: DecisionImpact,
  cost: number,
  currency: string,
  basis: "baseline" | "scenario",
): string {
  const against = basis === "scenario" ? "the current stress scenario" : "the baseline";
  if (!impact.available) {
    return `${name} cannot be projected — confirm a starting cash balance to see its effect.`;
  }
  const parts: string[] = [];
  if (impact.gapClosed) {
    parts.push(`closes the projected liquidity gap in ${against}`);
  } else if (impact.gapDelayedDays !== null && impact.gapDelayedDays > 0) {
    parts.push(`pushes the liquidity-gap date back by ${impact.gapDelayedDays} day(s)`);
  } else if ((impact.shortfallReduction ?? 0) > 0) {
    parts.push(`reduces the shortfall by ${money(impact.shortfallReduction ?? 0, currency)}`);
  } else if ((impact.minimumCashDelta ?? 0) > 0) {
    parts.push(`lifts the lowest projected cash by ${money(impact.minimumCashDelta ?? 0, currency)}`);
  } else {
    parts.push(`does not improve the lowest projected cash against ${against}`);
  }
  parts.push(
    `lowest projected cash becomes ${money(impact.minimumCash ?? 0, currency)} on ${day(impact.minimumCashDate)}`,
  );
  parts.push(cost > 0 ? `at an estimated cost of ${money(cost, currency)}` : "with no direct cash cost");
  return `${name} ${parts[0]}: ${parts[1]}, ${parts[2]}.`;
}

export const DECISION_OPTION_IDS: DecisionOptionId[] = [
  "receivable_acceleration",
  "expense_reduction",
  "supplier_terms",
  "invoice_discounting",
  "working_capital_loan",
];

/**
 * Evaluates every planning option against the confirmed data.
 * Pure and deterministic: same input + same params always produce the same result.
 */
export function evaluateDecisions(
  input: TwinInput,
  options: {
    horizonDays?: number;
    /** C6 scenario to evaluate against; when omitted the untouched baseline is used. */
    scenario?: TwinScenario | undefined;
    params?: Partial<Record<DecisionOptionId, DecisionParams>> | undefined;
  } = {},
): DecisionsResult {
  const horizonDays = options.horizonDays ?? input.horizonDays ?? 90;
  const scenario = options.scenario ?? { paymentDelayDays: 0, revenueShockPercent: 0, expenseShockPercent: 0 };
  const basisInput: TwinInput = { ...input, horizonDays, scenario };
  const basisTwin = buildDigitalTwin(basisInput);
  const baseline = analyzeForecastRisk(basisTwin, horizonDays);
  const currency = input.currency ?? "INR";
  const isScenario =
    basisTwin.scenario.paymentDelayDays !== 0 ||
    basisTwin.scenario.revenueShockPercent !== 0 ||
    basisTwin.scenario.expenseShockPercent !== 0;
  const basis: "baseline" | "scenario" = isScenario ? "scenario" : "baseline";

  const evaluations: DecisionEvaluation[] = DECISION_OPTION_IDS.map((id) => {
    const params = resolveParams(id, baseline, options.params?.[id]);
    const applied = applyOption(id, params, basisInput, basisTwin.receivables.items, currency);
    const analysis = analyzeForecastRisk(buildDigitalTwin(applied.input), horizonDays);
    const impact = impactOf(analysis, baseline);
    const meta = STATIC[id];
    return {
      id,
      category: meta.category,
      categoryLabel: CATEGORY_LABEL[meta.category],
      name: meta.name,
      action: meta.action,
      params,
      paramSpecs: DECISION_PARAM_SPECS[id],
      applicable: applied.note === null,
      unavailableReason: applied.note,
      triggers: triggersFor(id, baseline, currency),
      assumptions: meta.assumptions,
      tradeOffs: meta.tradeOffs,
      estimatedCost: applied.cost,
      costBasis: applied.costBasis,
      impact,
      analysis,
      explanation: applied.note
        ? `${meta.name} cannot be simulated: ${applied.note}`
        : explain(meta.name, impact, applied.cost, currency, basis),
    };
  });

  const usable = evaluations.filter(
    (e) =>
      e.applicable &&
      e.impact.available &&
      ((e.impact.minimumCashDelta ?? 0) > 0 ||
        (e.impact.shortfallReduction ?? 0) > 0 ||
        e.impact.gapClosed),
  );

  // Rank: closing the gap first, then cheapest improvement per rupee of cash gained,
  // with non-debt levers preferred on a tie.
  const rank = (e: DecisionEvaluation) => {
    const gain = Math.max(1, e.impact.minimumCashDelta ?? 0);
    const costRatio = e.estimatedCost / gain;
    const categoryRank = e.category === "non_debt" ? 0 : e.category === "invoice_finance" ? 1 : 2;
    return { gapClosed: e.impact.gapClosed ? 0 : 1, costRatio, categoryRank };
  };
  const sorted = [...usable].sort((a, b) => {
    const ra = rank(a);
    const rb = rank(b);
    if (ra.gapClosed !== rb.gapClosed) return ra.gapClosed - rb.gapClosed;
    if (Math.abs(ra.costRatio - rb.costRatio) > 1e-6) return ra.costRatio - rb.costRatio;
    return ra.categoryRank - rb.categoryRank;
  });

  const best = sorted[0] ?? null;
  const recommendation = !baseline.forecast.available
    ? "Confirm a starting cash balance in Financial Data so CashTwin can project the effect of each planning option."
    : best
      ? `${best.name} ranks first against ${basis === "scenario" ? "the current stress scenario" : "the baseline"}: it ${
          best.impact.gapClosed
            ? "closes the projected liquidity gap"
            : `improves the lowest projected cash by ${money(best.impact.minimumCashDelta ?? 0, currency)}`
        } for an estimated cost of ${money(best.estimatedCost, currency)}${
          best.category === "non_debt" ? " with no borrowing" : ""
        }. Review its assumptions and trade-offs before acting.`
      : baseline.forecast.gapDate
        ? "None of the planning options close the projected gap at their current settings — adjust the assumptions to explore stronger actions."
        : "No liquidity gap is projected, so no option is recommended. The comparison is shown for planning only.";

  return {
    asOf: input.asOf,
    currency,
    horizonDays,
    basis,
    scenario: basisTwin.scenario,
    baseline,
    options: evaluations,
    recommendedId: best?.id ?? null,
    recommendation,
    disclaimer: DECISION_DISCLAIMER,
  };
}
