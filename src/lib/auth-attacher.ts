import { createMiddleware } from "@tanstack/react-start";

import { waitForAccessToken } from "@/lib/supabase-session";

/**
 * Project-specific replacement for the generated `attachSupabaseAuth`.
 *
 * The generated attacher reads `supabase.auth.getSession()` once; during
 * session restore that can be null, so the RPC goes out without a bearer token
 * and the server rejects it. This version waits (bounded) for the restored
 * session before attaching the header.
 */
export const attachSupabaseAuthWhenReady = createMiddleware({ type: "function" }).client(
  async ({ next }) => {
    const token = typeof window === "undefined" ? null : await waitForAccessToken();
    return next({ headers: token ? { Authorization: `Bearer ${token}` } : {} });
  },
);
