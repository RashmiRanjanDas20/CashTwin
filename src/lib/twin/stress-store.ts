/**
 * Session-scoped UI state shared by the C6 Stress Lab, the C7 Decisions page
 * and C8 Ask CashTwin. This holds only temporary what-if assumptions and the
 * active conversation — never financial truth, and never a data snapshot.
 * Cleared on sign-out.
 */

import type { TwinScenario } from "./engine";

const KEY = "cashtwin.stress-scenario";
const CHAT_KEY = "cashtwin.ask-conversation";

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

/** True when the stored scenario actually differs from baseline assumptions. */
export function isStressScenarioActive(scenario: TwinScenario | null): boolean {
  return (
    !!scenario &&
    (scenario.paymentDelayDays !== 0 ||
      scenario.revenueShockPercent !== 0 ||
      scenario.expenseShockPercent !== 0)
  );
}

/**
 * Feature-local context choice (Decisions / Ask CashTwin). This only records
 * which already-existing context a feature reads — it never creates, edits or
 * clears a scenario, and never touches financial data.
 */
export type TwinContextFeature = "decisions" | "ask";
const CONTEXT_KEY = "cashtwin.context-choice";

type ContextMap = Partial<Record<TwinContextFeature, boolean>> & { businessId?: string };

function readContextMap(): ContextMap {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.sessionStorage.getItem(CONTEXT_KEY);
    return raw ? (JSON.parse(raw) as ContextMap) : {};
  } catch {
    return {};
  }
}

export function readContextChoice(businessId: string | null, feature: TwinContextFeature): boolean {
  if (!businessId) return false;
  const map = readContextMap();
  return map.businessId === businessId && map[feature] === true;
}

export function saveContextChoice(
  businessId: string | null,
  feature: TwinContextFeature,
  useStress: boolean,
) {
  if (typeof window === "undefined" || !businessId) return;
  try {
    const prev = readContextMap();
    const base: ContextMap = prev.businessId === businessId ? prev : {};
    window.sessionStorage.setItem(
      CONTEXT_KEY,
      JSON.stringify({ ...base, businessId, [feature]: useStress }),
    );
  } catch {
    /* storage unavailable — the choice simply stays in memory */
  }
}

export type AskTurn = { question: string; answer: string; usedStressScenario: boolean };


export function saveAskConversation(businessId: string | null, turns: AskTurn[]) {
  if (typeof window === "undefined" || !businessId) return;
  try {
    // Keep the stored conversation small; only the active thread is needed.
    window.sessionStorage.setItem(
      CHAT_KEY,
      JSON.stringify({ businessId, turns: turns.slice(-20) }),
    );
  } catch {
    /* storage unavailable — the conversation simply stays in memory */
  }
}

export function readAskConversation(businessId: string | null): AskTurn[] {
  if (typeof window === "undefined" || !businessId) return [];
  try {
    const raw = window.sessionStorage.getItem(CHAT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as { businessId?: string; turns?: AskTurn[] };
    if (parsed.businessId !== businessId || !Array.isArray(parsed.turns)) return [];
    return parsed.turns.filter(
      (t) => t && typeof t.question === "string" && typeof t.answer === "string",
    );
  } catch {
    return [];
  }
}

export function clearAskConversation() {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(CHAT_KEY);
  } catch {
    /* ignore */
  }
}

/** Privacy boundary: drop all temporary session state on sign-out. */
export function clearTwinSessionState() {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(KEY);
    window.sessionStorage.removeItem(CHAT_KEY);
    window.sessionStorage.removeItem(CONTEXT_KEY);

  } catch {
    /* ignore */
  }
}
