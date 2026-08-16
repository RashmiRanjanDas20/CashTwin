import { cn } from "@/lib/utils";

/**
 * Responsive chart container placeholder. Real charts arrive with the
 * deterministic financial engine in a later checkpoint.
 */
export function ChartPlaceholder({
  label = "Chart area",
  note,
  className,
}: {
  label?: string;
  note?: string;
  className?: string;
}) {
  return (
    <div
      role="img"
      aria-label={`${label} placeholder`}
      className={cn(
        "relative h-56 w-full overflow-hidden rounded-xl border border-dashed border-border bg-surface/60 sm:h-72",
        className,
      )}
    >
      <div
        aria-hidden
        className="absolute inset-0 grid grid-rows-4 divide-y divide-border/70 opacity-70"
      >
        <div />
        <div />
        <div />
        <div />
      </div>
      <div className="absolute inset-0 grid place-items-center px-6 text-center">
        <div>
          <p className="text-sm font-medium text-muted-foreground">{label}</p>
          {note ? <p className="mt-1 text-xs text-muted-foreground/80">{note}</p> : null}
        </div>
      </div>
    </div>
  );
}
