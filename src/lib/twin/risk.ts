/**
 * CashTwin C5 — deterministic forecast + risk analytics.
 *
 * Pure functions over the C4 digital-twin state. No AI, no randomness, no I/O:
 * the same TwinState and threshold always produce the same result. Nothing here
 * fabricates data — every metric is either calculated from confirmed records or
 * explicitly reported as unavailable.
 */

import { formatDate, inr } from "@/lib/format";
import { MIN_PAYMENT_SAMPLES, type TwinState } from "./engine";

export type Level = "low" | "medium" | "high" | "unknown";

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

/** Linear score where `good` maps to 100 and `bad` maps to 0. */
function scale(value: number, good: number, bad: number): number {
  if (good === bad) return value <= good ? 100 : 0;
  const t = (value - bad) / (good - bad);
  return round2(clamp(t, 0, 1) * 100);
}

export type ThresholdInfo = {
  value: number;
  /** `configured` = saved by the user, `derived` = one month of expected outflows. */
  source: "configured" | "derived";
  explanation: string;
};

/**
 * Safe-cash threshold. When the business has not configured one, fall back to a
 * transparent, deterministic rule: one month of recurring outflows.
 */
export function resolveSafeCashThreshold(twin: TwinState): ThresholdInfo {
  const configured = twin.safeCashThreshold;
  if (configured !== null && configured !== undefined) {
    return {
      value: round2(configured),
      source: "configured",
      explanation: "Minimum safe-cash threshold you confirmed for this business.",
    };
  }
  const derived = round2(twin.outflows.recurringMonthly);
  return {
    value: derived,
    source: "derived",
    explanation:
      "No threshold configured — using one month of recurring outflows as a transparent default.",
  };
}

export type ForecastPoint = {
  date: string;
  inflow: number;
  outflow: number;
  balance: number | null;
  threshold: number;
};

export type ForecastResult = {
  available: boolean;
  reason: string | null;
  horizonDays: number;
  asOf: string;
  horizonEnd: string;
  threshold: ThresholdInfo;
  series: ForecastPoint[];
  expectedInflows: number;
  expectedOutflows: number;
  netMovement: number;
  closingBalance: number | null;
  lowest: { date: string; balance: number } | null;
  gapDate: string | null;
  gapBalance: number | null;
  shortfall: number | null;
  daysBelowThreshold: number;
};

export function buildForecast(twin: TwinState, horizonDays?: number): ForecastResult {
  const threshold = resolveSafeCashThreshold(twin);
  const limit =
    horizonDays === undefined ? twin.timeline.length : Math.min(twin.timeline.length, horizonDays + 1);
  const days = twin.timeline.slice(0, limit);

  const series: ForecastPoint[] = days.map((d) => ({
    date: d.date,
    inflow: d.inflow,
    outflow: d.outflow,
    balance: d.balance,
    threshold: threshold.value,
  }));

  const expectedInflows = round2(days.reduce((t, d) => t + d.inflow, 0));
  const expectedOutflows = round2(days.reduce((t, d) => t + d.outflow, 0));
  const available = twin.startingCash.available;

  let lowest: { date: string; balance: number } | null = null;
  let gapDate: string | null = null;
  let gapBalance: number | null = null;
  let daysBelow = 0;

  if (available) {
    for (const d of days) {
      const balance = d.balance!;
      if (lowest === null || balance < lowest.balance) lowest = { date: d.date, balance };
      if (balance < threshold.value) {
        daysBelow++;
        if (gapDate === null) {
          gapDate = d.date;
          gapBalance = balance;
        }
      }
    }
  }

  return {
    available,
    reason: available
      ? null
      : "No confirmed starting cash balance — the cash-position curve cannot be projected.",
    horizonDays: days.length ? days.length - 1 : 0,
    asOf: twin.asOf,
    horizonEnd: days.length ? days[days.length - 1]!.date : twin.asOf,
    threshold,
    series,
    expectedInflows,
    expectedOutflows,
    netMovement: round2(expectedInflows - expectedOutflows),
    closingBalance: available && days.length ? days[days.length - 1]!.balance : null,
    lowest,
    gapDate,
    gapBalance,
    shortfall:
      !available || lowest === null ? null : round2(Math.max(0, threshold.value - lowest.balance)),
    daysBelowThreshold: daysBelow,
  };
}

export type ConcentrationRisk = {
  available: boolean;
  level: Level;
  totalOutstanding: number;
  topShare: number | null;
  topCustomer: { customerId: string | null; customerName: string; amount: number; share: number } | null;
  top3Share: number | null;
  customers: Array<{
    customerId: string | null;
    customerName: string;
    amount: number;
    count: number;
    share: number;
  }>;
  explanation: string;
};

export function buildConcentrationRisk(twin: TwinState): ConcentrationRisk {
  const total = twin.receivables.outstandingTotal;
  if (total <= 0 || twin.receivables.byCustomer.length === 0) {
    return {
      available: false,
      level: "unknown",
      totalOutstanding: total,
      topShare: null,
      topCustomer: null,
      top3Share: null,
      customers: [],
      explanation: "No outstanding receivables — concentration cannot be calculated.",
    };
  }

  const customers = twin.receivables.byCustomer
    .map((c) => ({ ...c, share: round2((c.amount / total) * 100) }))
    .sort((a, b) => b.amount - a.amount);

  const top = customers[0]!;
  const top3Share = round2(
    (customers.slice(0, 3).reduce((t, c) => t + c.amount, 0) / total) * 100,
  );
  const level: Level = top.share >= 40 ? "high" : top.share >= 25 ? "medium" : "low";

  return {
    available: true,
    level,
    totalOutstanding: total,
    topShare: top.share,
    topCustomer: { customerId: top.customerId, customerName: top.customerName, amount: top.amount, share: top.share },
    top3Share,
    customers,
    explanation:
      `${top.customerName} holds ${top.share}% of your ${customers.length > 1 ? "outstanding receivables" : "single outstanding receivable"}` +
      ` (${inr(top.amount)} of ${inr(total)}).` +
      (level === "high"
        ? " A single late payment from this customer would move your cash position materially."
        : level === "medium"
          ? " Moderate dependence on one customer — worth monitoring."
          : " Receivables are reasonably spread across customers."),
  };
}

export type DelayedPaymentRisk = {
  available: boolean;
  level: Level;
  sampleCount: number;
  minimumSamples: number;
  averageDelayDays: number | null;
  medianDelayDays: number | null;
  onTimeCount: number;
  lateCount: number;
  onTimeRatio: number | null;
  byCustomer: TwinState["paymentBehaviour"]["byCustomer"];
  overdueTotal: number;
  explanation: string;
};

export function buildDelayedPaymentRisk(twin: TwinState): DelayedPaymentRisk {
  const b = twin.paymentBehaviour;
  if (!b.sufficientData) {
    return {
      available: false,
      level: "unknown",
      sampleCount: b.sampleCount,
      minimumSamples: MIN_PAYMENT_SAMPLES,
      averageDelayDays: null,
      medianDelayDays: null,
      onTimeCount: b.onTimeCount,
      lateCount: b.lateCount,
      onTimeRatio: null,
      byCustomer: b.byCustomer,
      overdueTotal: twin.receivables.overdueTotal,
      explanation: `Only ${b.sampleCount} comparable payment(s) on record. Payment-timing metrics need at least ${MIN_PAYMENT_SAMPLES} comparable payments, so CashTwin does not estimate them.`,
    };
  }

  const avg = b.averageDelayDays ?? 0;
  const level: Level = avg >= 15 ? "high" : avg >= 5 ? "medium" : "low";

  return {
    available: true,
    level,
    sampleCount: b.sampleCount,
    minimumSamples: MIN_PAYMENT_SAMPLES,
    averageDelayDays: b.averageDelayDays,
    medianDelayDays: b.medianDelayDays,
    onTimeCount: b.onTimeCount,
    lateCount: b.lateCount,
    onTimeRatio: b.onTimeRatio,
    byCustomer: b.byCustomer,
    overdueTotal: twin.receivables.overdueTotal,
    explanation:
      `Across ${b.sampleCount} comparable payments, customers pay on average ${avg} day(s) versus the agreed date` +
      ` (median ${b.medianDelayDays}; ${b.onTimeCount} on time, ${b.lateCount} late).`,
  };
}

export type LiquidityRisk = {
  available: boolean;
  level: Level;
  hasGap: boolean;
  gapDate: string | null;
  gapBalance: number | null;
  shortfall: number | null;
  daysToGap: number | null;
  daysBelowThreshold: number;
  lowest: { date: string; balance: number } | null;
  threshold: ThresholdInfo;
  explanation: string;
};

export function buildLiquidityRisk(forecast: ForecastResult): LiquidityRisk {
  if (!forecast.available) {
    return {
      available: false,
      level: "unknown",
      hasGap: false,
      gapDate: null,
      gapBalance: null,
      shortfall: null,
      daysToGap: null,
      daysBelowThreshold: 0,
      lowest: null,
      threshold: forecast.threshold,
      explanation: forecast.reason ?? "Insufficient data for a liquidity assessment.",
    };
  }

  const index = forecast.gapDate ? forecast.series.findIndex((p) => p.date === forecast.gapDate) : -1;
  const daysToGap = index >= 0 ? index : null;
  const hasGap = forecast.gapDate !== null;
  const level: Level = !hasGap
    ? forecast.lowest && forecast.lowest.balance < forecast.threshold.value * 1.25
      ? "medium"
      : "low"
    : (daysToGap ?? 0) <= 30
      ? "high"
      : "medium";

  return {
    available: true,
    level,
    hasGap,
    gapDate: forecast.gapDate,
    gapBalance: forecast.gapBalance,
    shortfall: forecast.shortfall,
    daysToGap,
    daysBelowThreshold: forecast.daysBelowThreshold,
    lowest: forecast.lowest,
    threshold: forecast.threshold,
    explanation: hasGap
      ? `Projected cash first falls below your safe-cash threshold on ${formatDate(forecast.gapDate)}, dropping to ${inr(forecast.gapBalance ?? 0)}. The maximum shortfall is ${inr(forecast.shortfall ?? 0)} below the threshold (lowest projected cash ${inr(forecast.lowest?.balance ?? 0)} on ${formatDate(forecast.lowest?.date ?? null)}). The projection stays below the threshold on ${forecast.daysBelowThreshold} day(s) of the horizon.`
      : `Projected cash stays above your safe-cash threshold of ${inr(forecast.threshold.value)} for the whole ${forecast.horizonDays}-day horizon. The lowest point is ${inr(forecast.lowest?.balance ?? 0)} on ${formatDate(forecast.lowest?.date ?? null)}.`,
  };
}

export type ShockTolerance = {
  available: boolean;
  /** Deterministic sensitivity check: expected inflows reduced by 15%. */
  inflowReductionPercent: number;
  lowest: { date: string; balance: number } | null;
  breaksThreshold: boolean | null;
  explanation: string;
};

/** Fixed 15% inflow-sensitivity check — a forecast robustness measure, not a scenario tool. */
export function buildShockTolerance(twin: TwinState, forecast: ForecastResult): ShockTolerance {
  if (!forecast.available || !twin.startingCash.available) {
    return {
      available: false,
      inflowReductionPercent: 15,
      lowest: null,
      breaksThreshold: null,
      explanation: "Needs a confirmed starting cash balance.",
    };
  }
  let balance = twin.startingCash.value;
  let lowest: { date: string; balance: number } | null = null;
  for (const p of forecast.series) {
    balance = round2(balance + p.inflow * 0.85 - p.outflow);
    if (lowest === null || balance < lowest.balance) lowest = { date: p.date, balance };
  }
  const breaks = (lowest?.balance ?? 0) < forecast.threshold.value;
  return {
    available: true,
    inflowReductionPercent: 15,
    lowest,
    breaksThreshold: breaks,
    explanation: breaks
      ? `If expected inflows arrived 15% lower, projected cash would drop to ${inr(lowest?.balance ?? 0)} on ${formatDate(lowest?.date ?? null)} — below the safe-cash threshold.`
      : `Even with expected inflows 15% lower, projected cash stays above the safe-cash threshold (low point ${inr(lowest?.balance ?? 0)} on ${formatDate(lowest?.date ?? null)}).`,
  };
}

export type ResilienceFactor = {
  key: string;
  label: string;
  /** Base (design) weight of the factor, out of 100. */
  weight: number;
  /** Weight actually applied after normalising across available factors. */
  effectiveWeight: number | null;
  score: number | null;
  detail: string;
};

export type ResilienceScore = {
  available: boolean;
  score: number | null;
  band: "strong" | "moderate" | "fragile" | "unknown";
  factors: ResilienceFactor[];
  /** Sum of base weights of the factors actually used. */
  appliedBaseWeight: number;
  /** True when excluded factors forced a re-weighting to 100%. */
  normalized: boolean;
  weightingNote: string;
  disclaimer: string;
  missing: string[];
};


export const RESILIENCE_DISCLAIMER =
  "Planning/resilience indicator — not a credit score, creditworthiness score or lending decision.";

export function buildResilienceScore(
  twin: TwinState,
  forecast: ForecastResult,
  concentration: ConcentrationRisk,
  delayed: DelayedPaymentRisk,
  liquidity: LiquidityRisk,
  shock: ShockTolerance,
): ResilienceScore {
  const factors: ResilienceFactor[] = [];
  const missing: string[] = [];

  // 1. Liquidity buffer — lowest projected cash relative to the threshold.
  if (forecast.available && forecast.lowest) {
    const t = forecast.threshold.value;
    const ratio = t > 0 ? forecast.lowest.balance / t : forecast.lowest.balance > 0 ? 2 : 0;
    factors.push({
      key: "buffer",
      label: "Liquidity buffer",
      weight: 30,
      effectiveWeight: null,
      score: scale(ratio, 2, 0.5),
      detail: `Lowest projected cash ${inr(forecast.lowest.balance)} vs threshold ${inr(t)} (${t > 0 ? Math.round(ratio * 100) : "—"}%).`,
    });
  } else {
    missing.push("Starting cash balance is required for the liquidity-buffer factor.");
  }

  // 2. Customer concentration.
  if (concentration.available) {
    factors.push({
      key: "concentration",
      label: "Customer concentration",
      weight: 20,
      effectiveWeight: null,
      score: scale(concentration.topShare!, 20, 60),
      detail: `Largest customer holds ${concentration.topShare}% of outstanding receivables.`,
    });
  } else {
    missing.push("No outstanding receivables — concentration factor excluded.");
  }

  // 3. Payment reliability — only with enough comparable payments.
  if (delayed.available) {
    const delayScore = scale(delayed.averageDelayDays ?? 0, 0, 30);
    const onTimeScore = (delayed.onTimeRatio ?? 0) * 100;
    factors.push({
      key: "reliability",
      label: "Payment reliability",
      weight: 20,
      effectiveWeight: null,
      score: round2(delayScore * 0.6 + onTimeScore * 0.4),
      detail: `Average delay ${delayed.averageDelayDays} day(s); ${delayed.onTimeCount}/${delayed.sampleCount} payments on time.`,
    });
  } else {
    missing.push(
      `Payment reliability needs at least ${delayed.minimumSamples} comparable payments (${delayed.sampleCount} on record).`,
    );
  }

  // 4. Projected liquidity gap.
  if (liquidity.available) {
    const score = !liquidity.hasGap
      ? 100
      : scale(liquidity.daysToGap ?? 0, forecast.horizonDays, 0) * 0.6;
    factors.push({
      key: "gap",
      label: "Projected liquidity gap",
      weight: 20,
      effectiveWeight: null,
      score: round2(score),
      detail: liquidity.hasGap
        ? `Gap projected on ${formatDate(liquidity.gapDate)} (in ${liquidity.daysToGap} day(s)).`
        : "No projected shortfall within the horizon.",
    });
  } else {
    missing.push("Liquidity-gap factor needs a projected cash curve.");
  }

  // 5. Shock tolerance — 15% inflow sensitivity.
  if (shock.available && shock.lowest) {
    const t = forecast.threshold.value;
    const ratio = t > 0 ? shock.lowest.balance / t : shock.lowest.balance > 0 ? 2 : 0;
    factors.push({
      key: "shock",
      label: "Shock tolerance",
      weight: 10,
      effectiveWeight: null,
      score: scale(ratio, 1.5, 0.25),
      detail: shock.explanation,
    });
  } else {
    missing.push("Shock-tolerance factor needs a projected cash curve.");
  }

  const usable = factors.filter((f) => f.score !== null);
  if (usable.length === 0) {
    return {
      available: false,
      score: null,
      band: "unknown",
      factors,
      appliedBaseWeight: 0,
      normalized: false,
      weightingNote: "No factor could be calculated from your confirmed data.",
      disclaimer: RESILIENCE_DISCLAIMER,
      missing,
    };
  }

  const totalWeight = usable.reduce((t, f) => t + f.weight, 0);
  for (const f of usable) {
    f.effectiveWeight = round2((f.weight / totalWeight) * 100);
  }
  // Final score is computed from the displayed (rounded) factor scores so the
  // headline number reconciles with the weights and values shown on the Risk page.
  const score = Math.round(
    usable.reduce((t, f) => t + Math.round(f.score!) * f.effectiveWeight!, 0) / 100,
  );
  const normalized = totalWeight !== 100;
  return {
    available: true,
    score,
    band: score >= 70 ? "strong" : score >= 45 ? "moderate" : "fragile",
    factors,
    appliedBaseWeight: totalWeight,
    normalized,
    weightingNote: normalized
      ? `Score uses only the ${usable.length} factor(s) available from your confirmed data (${totalWeight}% of the full weighting). Their weights are re-scaled to 100% — the applied weight is shown next to each factor.`
      : "All factors are available, so the design weights apply unchanged.",
    disclaimer: RESILIENCE_DISCLAIMER,

    missing,
  };
}

export type ForecastRiskAnalysis = {
  forecast: ForecastResult;
  concentration: ConcentrationRisk;
  delayedPayment: DelayedPaymentRisk;
  liquidity: LiquidityRisk;
  shock: ShockTolerance;
  resilience: ResilienceScore;
  dataQuality: TwinState["dataQuality"];
};

/** Single deterministic entry point used by the C5 UI. */
export function analyzeForecastRisk(twin: TwinState, horizonDays?: number): ForecastRiskAnalysis {
  const forecast = buildForecast(twin, horizonDays);
  const concentration = buildConcentrationRisk(twin);
  const delayedPayment = buildDelayedPaymentRisk(twin);
  const liquidity = buildLiquidityRisk(forecast);
  const shock = buildShockTolerance(twin, forecast);
  const resilience = buildResilienceScore(twin, forecast, concentration, delayedPayment, liquidity, shock);
  return { forecast, concentration, delayedPayment, liquidity, shock, resilience, dataQuality: twin.dataQuality };
}
