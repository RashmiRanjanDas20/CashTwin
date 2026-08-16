import { useEffect } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Loader2 } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export const Route = createFileRoute("/auth/callback")({
  component: AuthCallback,
});

function AuthCallback() {
  const navigate = useNavigate({ from: "/auth/callback" });

  useEffect(() => {
    supabase.auth
      .getUser()
      .then(({ data, error }) => {
        if (error || !data.user) {
          throw error ?? new Error("No session found after OAuth callback");
        }
        navigate({ to: "/dashboard" });
      })
      .catch((err) => {
        toast.error(err instanceof Error ? err.message : "OAuth callback failed");
        navigate({ to: "/auth" });
      });
  }, [navigate]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="flex flex-col items-center gap-3 text-center">
        <Loader2 className="size-8 animate-spin text-primary" />
        <p className="text-sm text-muted-foreground">Completing sign-in…</p>
      </div>
    </div>
  );
}
