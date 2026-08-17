import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

const STORAGE_KEY = "cashtwin.demo-mode";

type DemoModeValue = {
  /** True while the demo workspace is the active data context. */
  demoMode: boolean;
  enableDemoMode: () => void;
  disableDemoMode: () => void;
};

const DemoModeContext = createContext<DemoModeValue | null>(null);

/**
 * Demo mode is session-scoped: it survives in-app navigation and reloads of the
 * same browser session, but never carries into a new login (sessionStorage is
 * cleared on sign-out and is not shared across tabs/sessions).
 */
export function DemoModeProvider({ children }: { children: React.ReactNode }) {
  const [demoMode, setDemoMode] = useState(false);

  // Read after hydration so SSR and the first client render match.
  useEffect(() => {
    try {
      setDemoMode(window.sessionStorage.getItem(STORAGE_KEY) === "1");
    } catch {
      /* storage unavailable — stay in real business */
    }
  }, []);

  const enableDemoMode = useCallback(() => {
    setDemoMode(true);
    try {
      window.sessionStorage.setItem(STORAGE_KEY, "1");
    } catch {
      /* ignore */
    }
  }, []);

  const disableDemoMode = useCallback(() => {
    setDemoMode(false);
    clearDemoMode();
  }, []);

  const value = useMemo(
    () => ({ demoMode, enableDemoMode, disableDemoMode }),
    [demoMode, enableDemoMode, disableDemoMode],
  );

  return <DemoModeContext.Provider value={value}>{children}</DemoModeContext.Provider>;
}

/** Drops the persisted flag without needing the React context (used on sign-out). */
export function clearDemoMode() {
  try {
    window.sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

export function useDemoMode(): DemoModeValue {
  const ctx = useContext(DemoModeContext);
  if (!ctx) throw new Error("useDemoMode must be used inside DemoModeProvider");
  return ctx;
}
