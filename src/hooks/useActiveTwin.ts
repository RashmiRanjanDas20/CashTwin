import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";

import { supabase } from "@/integrations/supabase/client";
import { useDemoMode } from "@/lib/demo-mode";
import { enterDemoBusiness, getWorkspace } from "@/lib/import.functions";
import { getDigitalTwin } from "@/lib/twin.functions";

/**
 * Resolves the currently active business (demo or real) and its deterministic
 * digital-twin state. Mirrors the scoping rules used on Financial Data so every
 * screen reads exactly one workspace.
 */
export function useActiveTwin(horizonDays = 90) {
  const { demoMode } = useDemoMode();
  const fetchWorkspace = useServerFn(getWorkspace);
  const enterDemo = useServerFn(enterDemoBusiness);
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

  const demoQuery = useQuery({
    queryKey: ["demo-business"],
    queryFn: async () => {
      const { data } = await supabase.auth.getSession();
      if (!data.session) throw new Error("Not signed in.");
      return enterDemo({ data: { reload: false } });
    },
    enabled: demoMode,
    retry: false,
  });


  const activeBusiness = demoMode ? (demoQuery.data ?? null) : (workspace.data?.real ?? null);
  const businessId = activeBusiness?.id ?? null;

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
    demoMode,
    businessId,
    businessName: activeBusiness?.name ?? null,
    twin,
    horizonDays,
    isPending: (!!businessId && twinQuery.isPending) || workspace.isPending || (demoMode && demoQuery.isPending),
    isError: twinQuery.isError || workspace.isError,
  };
}
