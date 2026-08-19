import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";

import { getWorkspace } from "@/lib/import.functions";
import { getDigitalTwin } from "@/lib/twin.functions";
import { requireAccessToken } from "@/lib/supabase-session";

// Bounded retry: transient network/session hiccups recover, real failures surface.
const RETRY_LIMIT = 2;
const retryDelay = (attempt: number) => Math.min(1_000 * 2 ** attempt, 4_000);

/**
 * Resolves the authenticated user's business and its deterministic digital-twin
 * state, so every screen reads exactly one workspace.
 */
export function useActiveTwin(horizonDays = 90) {
  const fetchWorkspace = useServerFn(getWorkspace);
  const fetchTwin = useServerFn(getDigitalTwin);

  const workspace = useQuery({
    queryKey: ["workspace"],
    queryFn: async () => {
      // Never query before the session is actually available.
      await requireAccessToken();
      return fetchWorkspace();
    },
    retry: RETRY_LIMIT,
    retryDelay,
  });

  const businessId = workspace.data?.real.id ?? null;

  const twinQuery = useQuery({
    queryKey: ["digital-twin", businessId],
    queryFn: async () => {
      if (!businessId) throw new Error("Workspace not ready yet.");
      await requireAccessToken();
      return fetchTwin({ data: { businessId, horizonDays: 90 } });
    },
    enabled: !!businessId,
    retry: RETRY_LIMIT,
    retryDelay,
  });

  // Never render a state computed for a workspace we have already left.
  const twin = twinQuery.data?.businessId === businessId ? twinQuery.data : undefined;

  return {
    businessId,
    businessName: workspace.data?.real.name ?? null,
    twin,
    horizonDays,
    isPending: (!!businessId && twinQuery.isPending) || workspace.isPending,
    isError: twinQuery.isError || workspace.isError,
    retry: () => {
      void workspace.refetch();
      if (businessId) void twinQuery.refetch();
    },
    isRetrying: workspace.isFetching || twinQuery.isFetching,
  };
}
