import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";

import { supabase } from "@/integrations/supabase/client";
import { getWorkspace } from "@/lib/import.functions";
import { getDigitalTwin } from "@/lib/twin.functions";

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
      const { data } = await supabase.auth.getSession();
      if (!data.session) throw new Error("Not signed in.");
      return fetchWorkspace();
    },
    retry: false,
  });

  const businessId = workspace.data?.real.id ?? null;

  const twinQuery = useQuery({
    queryKey: ["digital-twin", businessId],
    queryFn: () => {
      if (!businessId) throw new Error("Workspace not ready yet.");
      return fetchTwin({ data: { businessId, horizonDays: 90 } });
    },
    enabled: !!businessId,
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
  };
}
