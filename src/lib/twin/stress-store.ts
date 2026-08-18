/**
 * Shares the C6 Stress Lab's current scenario with the C7 Decisions page so the
 * two modules stay internally consistent. Session-scoped and temporary: this is
 * a UI hand-off only, never a source of financial truth.
 */

import type { TwinScenario } from "./engine";

const KEY = "cashtwin.stress-scenario";

export function saveStressScenario(businessId: string | null, scenario: TwinScenario) {
  if (typeof window === "undefined" || !businessId) return;
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify({ businessId, scenario }));
  } catch {
    /* storage unavailable — the Decisions page simply falls back to baseline */
  }
}

export function readStressScenario(businessId: string | null): TwinScenario | null {
  if (typeof window === "undefined" || !businessId) return null;
  try {
    const raw = window.sessionStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { businessId?: string; scenario?: TwinScenario };
    if (parsed.businessId !== businessId || !parsed.scenario) return null;
    const s = parsed.scenario;
    if (
      typeof s.paymentDelayDays !== "number" ||
      typeof s.revenueShockPercent !== "number" ||
      typeof s.expenseShockPercent !== "number"
    ) {
      return null;
    }
    return s;
  } catch {
    return null;
  }
}
