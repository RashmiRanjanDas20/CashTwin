import type { ReactNode } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

/**
 * Structural placeholder for product areas that are implemented in later
 * checkpoints. No calculated financial values are shown here.
 */
export function PlaceholderPanel({
  title,
  description,
  points,
  children,
}: {
  title: string;
  description: string;
  points?: string[];
  children?: ReactNode;
}) {
  return (
    <Card>
      <CardHeader>
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
          <div className="min-w-0">
            <CardTitle className="text-base">{title}</CardTitle>
            <CardDescription className="mt-1">{description}</CardDescription>
          </div>
          <Badge variant="outline" className="shrink-0">
            Coming next
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {points?.length ? (
          <ul className="grid gap-2 sm:grid-cols-2">
            {points.map((p) => (
              <li
                key={p}
                className="flex items-start gap-2 rounded-lg border border-border bg-surface/60 px-3 py-2 text-sm text-muted-foreground"
              >
                <span aria-hidden className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary" />
                <span className="min-w-0">{p}</span>
              </li>
            ))}
          </ul>
        ) : null}
        {children}
      </CardContent>
    </Card>
  );
}
