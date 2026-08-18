/**
 * C8 — sanitized CashTwin context builder.
 *
 * Reads the ALREADY calculated C4–C7 outputs (engine, forecast/risk, scenario,
 * decisions) and projects a small, question-relevant, PII-light object.
 * No financial logic lives here: every number is copied verbatim.
 */

import { buildDigitalTwin, normalizeScenario, type TwinInput, type TwinScenario } from "@/lib/twin/engine";
import { analyzeForecastRisk, RESILIENCE_DISCLAIMER, type ForecastRiskAnalysis } from "@/lib/twin/risk";
import { DECISION_DISCLAIMER, evaluateDecisions } from "@/lib/twin/decisions";

export type AskTopic =
  | "position"
  | "liquidity"
  | "risk"
  | "resilience"
  | "scenario"
  | "decisions";

const TOPIC_PATTERNS: Array<{ topic: AskTopic; re: RegExp }> = [
  { topic: "liquidity", re: /liquid|shortfall|gap|cash out|run out|dangerous|threshold|lowest|shortage|deficit/i },
  { topic: "risk", re: /risk|concentrat|customer|late|delay|overdue|payment behaviour|behavior/i },
  { topic: "resilience", re: /resilien|score|indicator|rating|fell|drop|decrease/i },
  { topic: "scenario", re: /stress|scenario|what if|what happens|shock|revenue fall|revenue drop|expense|delay/i },
  { topic: "decisions", re: /option|decision|financ|loan|discount|supplier|reduce|improve|best|cheapest|cost|recommend/i },
  { topic: "position", re: /position|situation|overview|summary|cash|inflow|outflow|explain|simple terms/i },
];

/** Deterministic keyword routing — never invents data, only narrows the payload. */
export function selectTopics(question: string): AskTopic[] {
  const hits = TOPIC_PATTERNS.filter((p) => p.re.test(question)).map((p) => p.topic);
  const topics = new Set<AskTopic>(hits.length ? hits : (["position", "liquidity", "risk"] as AskTopic[]));
  topics.add("position"); // headline cash figures are always useful grounding
  return [...topics];
}

function forecastSlice(a: ForecastRiskAnalysis) {
  const f = a.forecast;
  return {
    available: f.available,
    unavailableReason: f.reason,
    horizonDays: f.horizonDays,
    asOf: f.asOf,
    horizonEnd: f.horizonEnd,
    expectedInflows: f.expectedInflows,
    expectedOutflows: f.expectedOutflows,
    netMovement: f.netMovement,
    closingBalance: f.closingBalance,
    safeCashThreshold: f.threshold.value,
    safeCashThresholdBasis: f.threshold.explanation,
    minimumProjectedCash: f.lowest?.balance ?? null,
    minimumProjectedCashDate: f.lowest?.date ?? null,
    liquidityGapDate: f.gapDate,
    liquidityShortfall: f.shortfall,
    daysBelowSafeCashThreshold: f.daysBelowThreshold,
  };
}

function riskSlice(a: ForecastRiskAnalysis) {
  return {
    liquidity: {
      level: a.liquidity.level,
      hasGap: a.liquidity.hasGap,
      daysToGap: a.liquidity.daysToGap,
      explanation: a.liquidity.explanation,
    },
    delayedPayment: {
      level: a.delayedPayment.level,
      sampleCount: a.delayedPayment.sampleCount,
      minimumSamples: a.delayedPayment.minimumSamples,
      averageDelayDays: a.delayedPayment.averageDelayDays,
      medianDelayDays: a.delayedPayment.medianDelayDays,
      onTimeCount: a.delayedPayment.onTimeCount,
      lateCount: a.delayedPayment.lateCount,
      overdueTotal: a.delayedPayment.overdueTotal,
      explanation: a.delayedPayment.explanation,
    },
    concentration: {
      level: a.concentration.level,
      totalOutstandingReceivables: a.concentration.totalOutstanding,
      topCustomerName: a.concentration.topCustomer?.customerName ?? null,
      topCustomerSharePercent: a.concentration.topShare,
      topCustomerAmount: a.concentration.topCustomer?.amount ?? null,
      top3SharePercent: a.concentration.top3Share,
      explanation: a.concentration.explanation,
    },
    shockTolerance: {
      inflowReductionPercent: a.shock.inflowReductionPercent,
      breaksThreshold: a.shock.breaksThreshold,
      explanation: a.shock.explanation,
    },
  };
}

function resilienceSlice(a: ForecastRiskAnalysis) {
  return {
    score: a.resilience.score,
    band: a.resilience.band,
    factors: a.resilience.factors.map((f) => ({
      label: f.label,
      score: f.score,
      effectiveWeight: f.effectiveWeight,
      detail: f.detail,
    })),
    missingFactors: a.resilience.missing,
    weightingNote: a.resilience.weightingNote,
    disclaimer: RESILIENCE_DISCLAIMER,
  };
}

export type AskContext = Record<string, unknown>;

/**
 * Builds the sanitized context object sent to Gemini.
 * `input` is the confirmed C3 data; all analysis comes from C4–C7 functions.
 */
export function buildAskContext(
  input: TwinInput,
  question: string,
  scenario?: TwinScenario | null,
): { topics: AskTopic[]; context: AskContext } {
  const topics = selectTopics(question);
  const horizonDays = input.horizonDays ?? 90;
  const stress = normalizeScenario(scenario);
  const isStressed =
    stress.paymentDelayDays !== 0 || stress.revenueShockPercent !== 0 || stress.expenseShockPercent !== 0;

  const baseline = analyzeForecastRisk(buildDigitalTwin({ ...input, horizonDays }), horizonDays);
  const stressed = isStressed
    ? analyzeForecastRisk(buildDigitalTwin({ ...input, horizonDays, scenario: stress }), horizonDays)
    : null;

  const context: AskContext = {
    generatedBy: "CashTwin deterministic engine (C4–C7)",
    asOf: input.asOf,
    currency: input.currency ?? "INR",
    horizonDays,
    stressScenarioActive: isStressed,
    baseline: { forecast: forecastSlice(baseline) },
  };

  if (topics.includes("risk") || topics.includes("liquidity")) {
    (context["baseline"] as Record<string, unknown>)["risk"] = riskSlice(baseline);
  }
  if (topics.includes("resilience") || topics.includes("scenario") || topics.includes("decisions")) {
    (context["baseline"] as Record<string, unknown>)["resilience"] = resilienceSlice(baseline);
  }

  if (isStressed) {
    context["currentStressAssumptions"] = {
      paymentDelayDays: stress.paymentDelayDays,
      revenueShockPercent: stress.revenueShockPercent,
      expenseShockPercent: stress.expenseShockPercent,
    };
    context["stressed"] = {
      forecast: forecastSlice(stressed!),
      risk: riskSlice(stressed!),
      resilience: resilienceSlice(stressed!),
    };
  }

  if (topics.includes("decisions")) {
    const decisions = evaluateDecisions(input, {
      horizonDays,
      scenario: isStressed ? stress : undefined,
    });
    context["decisionOptions"] = {
      basis: decisions.basis,
      recommendedOption: decisions.recommendedId,
      recommendationExplanation: decisions.recommendation,
      disclaimer: DECISION_DISCLAIMER,
      options: decisions.options.map((o) => ({
        name: o.name,
        category: o.categoryLabel,
        applicable: o.applicable,
        unavailableReason: o.unavailableReason,
        estimatedCost: o.estimatedCost,
        costBasis: o.costBasis,
        minimumCash: o.impact.minimumCash,
        minimumCashImprovement: o.impact.minimumCashDelta,
        liquidityGapDate: o.impact.gapDate,
        gapClosed: o.impact.gapClosed,
        shortfallReduction: o.impact.shortfallReduction,
        resilienceScore: o.impact.resilienceScore,
        resilienceChange: o.impact.resilienceDelta,
        assumptions: o.assumptions,
        tradeOffs: o.tradeOffs,
        explanation: o.explanation,
      })),
    };
  }

  const flags = baseline.dataQuality;
  if (Array.isArray(flags) && flags.length) {
    context["dataQualityNotes"] = flags.map((f: { severity: string; message: string }) => ({
      severity: f.severity,
      message: f.message,
    }));
  }

  return { topics, context };
}
