import type { LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Info } from "lucide-react";

export type StatTone = "neutral" | "positive" | "warning" | "critical";

const toneClass: Record<StatTone, string> = {
  neutral: "text-foreground",
  positive: "text-success",
  warning: "text-warning",
  critical: "text-destructive",
};

export function StatCard({
  label,
  value,
  hint,
  tooltip,
  icon: Icon,
  tone = "neutral",
  loading = false,
}: {
  label: string;
  value: string;
  hint?: string;
  tooltip?: string;
  icon?: LucideIcon;
  tone?: StatTone;
  loading?: boolean;
}) {
  return (
    <Card>
      <CardContent className="p-5">
        <div className="flex items-start justify-between gap-3">
          <p className="min-w-0 truncate text-sm font-medium text-muted-foreground">{label}</p>
          <div className="flex shrink-0 items-center gap-1.5">
            {tooltip ? (
              <Tooltip>
                <TooltipTrigger
                  aria-label={`About ${label}`}
                  className="rounded-full text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Info className="size-3.5" />
                </TooltipTrigger>
                <TooltipContent className="max-w-56">{tooltip}</TooltipContent>
              </Tooltip>
            ) : null}
            {Icon ? <Icon className="size-4 text-muted-foreground" aria-hidden /> : null}
          </div>
        </div>
        {loading ? (
          <Skeleton className="mt-3 h-8 w-32" />
        ) : (
          <p className={cn("numeric mt-3 text-2xl font-semibold", toneClass[tone])}>{value}</p>
        )}
        {hint ? <p className="mt-1.5 text-xs text-muted-foreground">{hint}</p> : null}
      </CardContent>
    </Card>
  );
}
