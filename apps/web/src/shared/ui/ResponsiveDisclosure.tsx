import type { ReactNode } from "react";
import { ChevronDown } from "../icons/index.js";

export function ResponsiveDisclosure({ title, subtitle, status, children }: {
  title: ReactNode;
  subtitle?: ReactNode;
  status?: ReactNode;
  children: ReactNode;
}) {
  return (
    <details className="group min-w-0 rounded-xl border border-[var(--line)]">
      <summary className="flex min-h-11 cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 rounded-xl px-3 py-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--forest)] [&::-webkit-details-marker]:hidden">
        <span className="grid min-w-0 flex-1 basis-24 gap-1">
          <strong className="break-words text-sm">{title}</strong>
          {subtitle && <span className="break-words text-xs text-[var(--muted)]">{subtitle}</span>}
        </span>
        {status}
        <ChevronDown aria-hidden="true" className="ms-auto h-4 w-4 shrink-0 group-open:rotate-180" />
      </summary>
      <div className="grid gap-3 border-t border-[var(--line)] p-3">{children}</div>
    </details>
  );
}
