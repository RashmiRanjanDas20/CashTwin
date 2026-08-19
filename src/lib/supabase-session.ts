import { supabase } from "@/integrations/supabase/client";

/**
 * Right after page load (or a token refresh) the Supabase client may not have
 * restored the persisted session yet, so `getSession()` transiently resolves to
 * null. Firing a protected server function in that window produces the
 * intermittent "Unauthorized: No authorization header provided" failure.
 *
 * This helper waits — bounded — for the session to become available instead of
 * silently sending a tokenless request.
 */
export class SessionNotReadyError extends Error {
  constructor(message = "Your session is still loading. Please try again.") {
    super(message);
    this.name = "SessionNotReadyError";
  }
}

const TOTAL_WAIT_MS = 3_000;
const POLL_MS = 150;

export async function waitForAccessToken(): Promise<string | null> {
  const deadline = Date.now() + TOTAL_WAIT_MS;

  for (;;) {
    const { data, error } = await supabase.auth.getSession();
    if (!error && data.session?.access_token) return data.session.access_token;
    if (Date.now() >= deadline) return null;
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
  }
}

/** Throws a typed error when no authenticated session can be established. */
export async function requireAccessToken(): Promise<string> {
  const token = await waitForAccessToken();
  if (!token) throw new SessionNotReadyError();
  return token;
}
