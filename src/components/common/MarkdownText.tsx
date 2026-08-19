import Markdown from "react-markdown";

import { cn } from "@/lib/utils";

/**
 * Renders a Markdown string using the app's semantic color tokens.
 *
 * Designed for assistant responses: bold, lists, paragraphs and plain text
 * all keep the surrounding foreground color so they work in light and dark
 * themes without hardcoded colors.
 */
interface MarkdownTextProps {
  children: string;
  className?: string;
}

export function MarkdownText({ children, className }: MarkdownTextProps) {
  return (
    <div
      className={cn(
        "markdown-response text-sm leading-relaxed text-foreground",
        className,
      )}
    >
      <Markdown
        components={{
          p: ({ node: _, ...props }) => (
            <p className="mb-2 last:mb-0" {...props} />
          ),
          strong: ({ node: _, ...props }) => (
            <strong className="font-semibold text-foreground" {...props} />
          ),
          em: ({ node: _, ...props }) => (
            <em className="italic text-foreground" {...props} />
          ),
          ul: ({ node: _, ...props }) => (
            <ul
              className="mb-2 list-disc space-y-1 pl-5 last:mb-0"
              {...props}
            />
          ),
          ol: ({ node: _, ...props }) => (
            <ol
              className="mb-2 list-decimal space-y-1 pl-5 last:mb-0"
              {...props}
            />
          ),
          li: ({ node: _, ...props }) => <li className="pl-0.5" {...props} />,
        }}
      >
        {children}
      </Markdown>
    </div>
  );
}
