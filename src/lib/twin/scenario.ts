/**
 * C6 Stress Lab — deterministic what-if layer.
 *
 * Reuses the C4 engine (`buildDigitalTwin`) and the C5 forecast/risk analysis
 * (`analyzeForecastRisk`). Nothing here writes to the database: a scenario is
 * a temporary set of assumptions applied to already-loaded confirmed data.
 */

import {
  BASELINE_SCENARIO,
  buildDigitalTwin,
  normalizeScenario,
  type TwinInput,
  type TwinScenario,
} from "./engine";
import { analyzeForecastRisk, type ForecastRiskAnalysis } from "./risk";

export type ScenarioMetrics = {
  available: boolean;
  expectedInflows: number;
  expectedOutflows: number;
  netMovement: number;
  closingBalance: number | null;
  minimumCash: number | null;
  minimumCashDate: string | null;
  gapDate: string | null;
  shortfall: number | null;
  daysBelowThreshold: number;
  safeCashThreshold: number;
  liquidityLevel: ForecastRiskAnalysis["liquidity"]["level"];
  delayedPaymentLevel: ForecastRiskAnalysis["delayedPayment"]["level"];
  concentrationLevel: ForecastRiskAnalysis["concentration"]["level"];
  resilienceScore: number | null;
  resilienceBand: ForecastRiskAnalysis["resilience"]["band"];
};

export type ScenarioSide = {
  analysis: ForecastRiskAnalysis;
  metrics: ScenarioMetrics;
};

/** Structured, deterministic result — the shape future C7/C8 layers consume. */
export type ScenarioComparison = {
  asOf: string;
  currency: string;
  horizonDays: number;
  parameters: TwinScenario;
  isBaseline: boolean;
  baseline: ScenarioSide;
  stressed: ScenarioSide;
  delta: {
    expectedInflows: number;
    expectedOutflows: number;
    minimumCash: number | null;
    shortfall: number | null;
    daysBelowThreshold: number;
    resilienceScore: number | null;
    gapDateChanged: boolean;
  };
  explanation: string;
};

function metricsOf(analysis: ForecastRiskAnalysis): ScenarioMetrics {
  const f = analysis.forecast;
  return {
    available: f.available,
    expectedInflows: f.expectedInflows,
    expectedOutflows: f.expectedOutflows,
    netMovement: f.netMovement,
    closingBalance: f.closingBalance,
    minimumCash: f.lowest?.balance ?? null,
    minimumCashDate: f.lowest?.date ?? null,
    gapDate: f.gapDate,
    shortfall: f.shortfall,
    daysBelowThreshold: f.daysBelowThreshold,
    safeCashThreshold: f.threshold.value,
    liquidityLevel: analysis.liquidity.level,
    delayedPaymentLevel: analysis.delayedPayment.level,
    concentrationLevel: analysis.concentration.level,
    resilienceScore: analysis.resilience.score,
    resilienceBand: analysis.resilience.band,
  };
}

function diff(a: number | null, b: number | null): number | null {
  if (a === null || b === null) return null;
  return Math.round((a - b) * 100) / 100;
}

function formatParams(s: TwinScenario): string {
  const parts: string[] = [];
  if (s.paymentDelayDays) parts.push(`a ${s.paymentDelayDays}-day customer payment delay`);
  if (s.revenueShockPercent) parts.push(`a ${s.revenueShockPercent > 0 ? "+" : ""}${s.revenueShockPercent}% revenue shock`);
  if (s.expenseShockPercent) parts.push(`a ${s.expenseShockPercent > 0 ? "+" : ""}${s.expenseShockPercent}% expense shock`);
  if (parts.length === 0) return "current assumptions";
  if (parts.length === 1) return parts[0]!;
  return `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

function money(value: number, currency: string): string {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency, maximumFractionDigits: 0 }).format(
    value,
  );
}

function day(value: string): string {
  return new Date(`${value}T00:00:00.000Z`).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

/**
 * Computes baseline and stressed states from the same confirmed input.
 * Deterministic: identical input + scenario always yields identical output.
 */
export function buildScenarioComparison(
  input: TwinInput,
  scenarioInput: TwinScenario,
  horizonDays?: number,
): ScenarioComparison {
  const parameters = normalizeScenario(scenarioInput);
  const isBaseline =
    parameters.paymentDelayDays === 0 &&
    parameters.revenueShockPercent === 0 &&
    parameters.expenseShockPercent === 0;

  const baselineAnalysis = analyzeForecastRisk(
    buildDigitalTwin({ ...input, scenario: BASELINE_SCENARIO }),
    horizonDays,
  );
  const stressedAnalysis = isBaseline
    ? baselineAnalysis
    : analyzeForecastRisk(buildDigitalTwin({ ...input, scenario: parameters }), horizonDays);

  const baseline = { analysis: baselineAnalysis, metrics: metricsOf(baselineAnalysis) };
  const stressed = { analysis: stressedAnalysis, metrics: metricsOf(stressedAnalysis) };

  const currency = input.currency ?? "INR";
  const b = baseline.metrics;
  const s = stressed.metrics;

  let explanation: string;
  if (!s.available) {
    explanation =
      stressed.analysis.forecast.reason ??
      "The projected cash curve cannot be calculated for this scenario.";
  } else if (isBaseline) {
    explanation = b.gapDate
      ? `With no scenario adjustments, projected cash falls below the safe-cash threshold of ${money(b.safeCashThreshold, currency)} on ${day(b.gapDate)}.`
      : `With no scenario adjustments, projected cash stays above the safe-cash threshold of ${money(b.safeCashThreshold, currency)} for the whole horizon.`;
  } else if (s.gapDate && !b.gapDate) {
    explanation = `Under ${formatParams(parameters)}, projected cash falls below the safe-cash threshold of ${money(s.safeCashThreshold, currency)} on ${day(s.gapDate)}, with a shortfall of ${money(s.shortfall ?? 0, currency)}. No liquidity gap occurs in the baseline.`;
  } else if (s.gapDate && b.gapDate) {
    const moved = s.gapDate !== b.gapDate;
    explanation = `Under ${formatParams(parameters)}, the liquidity gap ${moved ? `moves from ${day(b.gapDate)} to ${day(s.gapDate)}` : `stays on ${day(s.gapDate)}`}, with the shortfall changing from ${money(b.shortfall ?? 0, currency)} to ${money(s.shortfall ?? 0, currency)}.`;
  } else if (!s.gapDate && b.gapDate) {
    explanation = `Under ${formatParams(parameters)}, no liquidity gap occurs — projected cash stays above the safe-cash threshold of ${money(s.safeCashThreshold, currency)}. The baseline gap on ${day(b.gapDate)} disappears.`;
  } else {
    explanation = `Under ${formatParams(parameters)}, no liquidity gap occurs — the lowest projected cash of ${money(s.minimumCash ?? 0, currency)}${s.minimumCashDate ? ` on ${day(s.minimumCashDate)}` : ""} stays above the safe-cash threshold of ${money(s.safeCashThreshold, currency)}.`;
  }

  return {
    asOf: input.asOf,
    currency,
    horizonDays: stressed.analysis.forecast.horizonDays,
    parameters,
    isBaseline,
    baseline,
    stressed,
    delta: {
      expectedInflows: Math.round((s.expectedInflows - b.expectedInflows) * 100) / 100,
      expectedOutflows: Math.round((s.expectedOutflows - b.expectedOutflows) * 100) / 100,
      minimumCash: diff(s.minimumCash, b.minimumCash),
      shortfall: diff(s.shortfall ?? 0, b.shortfall ?? 0),
      daysBelowThreshold: s.daysBelowThreshold - b.daysBelowThreshold,
      resilienceScore: diff(s.resilienceScore, b.resilienceScore),
      gapDateChanged: s.gapDate !== b.gapDate,
    },
    explanation,
  };
}
