import React from "react";
import { ArrowRight, ChevronLeft } from "../icons/index.js";
import { Link } from "react-router-dom";

export interface BreadcrumbItem {
  label: string;
  to?: string;
  onClick?: React.MouseEventHandler<HTMLAnchorElement>;
}

export interface PageHeaderProps {
  title?: React.ReactNode;
  roleLabel?: string;
  subtitle?: React.ReactNode;
  breadcrumbs?: BreadcrumbItem[];
  backTo?: string | { to: string; label?: string };
  backLabel?: string;
  actions?: React.ReactNode;
}

export const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  roleLabel,
  breadcrumbs,
  backTo,
  backLabel = "بازگشت",
  actions,
}) => {
  const backHref = typeof backTo === "string" ? backTo : backTo?.to;
  const backText =
    typeof backTo === "object" && backTo?.label ? backTo.label : backLabel;

  return (
    <header className="page-header">
      {breadcrumbs && breadcrumbs.length > 0 && (
        <nav
          aria-label="مسیر راهنما"
          className="page-breadcrumbs mb-2 flex flex-wrap items-center gap-1.5 text-xs text-[var(--muted)] sm:mb-3"
        >
          {breadcrumbs.map((crumb, index) => (
            <React.Fragment key={`${crumb.label}-${index}`}>
              {index > 0 && (
                  <ChevronLeft aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-[#627A91]" />
              )}
              {crumb.to ? (
                <Link
                  to={crumb.to}
                  onClick={crumb.onClick}
                  className="font-semibold text-[var(--forest)] hover:underline"
                >
                  {crumb.label}
                </Link>
              ) : (
                <span
                  className="font-bold text-[var(--ink)]"
                  aria-current="page"
                >
                  {crumb.label}
                </span>
              )}
            </React.Fragment>
          ))}
        </nav>
      )}

      {(title || roleLabel || actions || backHref) && <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 basis-56 space-y-1">
          {roleLabel && <span className="atlas-eyebrow">{roleLabel}</span>}
          {title && <h1 className="break-words text-xl font-bold tracking-tight text-[var(--ink)] md:text-2xl">
            {title}
          </h1>}

        </div>

        {(actions || backHref) && <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
          {actions}
          {backHref && (
            <Link
              to={backHref}
              className="apple-btn inline-flex min-h-11 max-w-full items-center gap-1.5 rounded-apple-md border border-[var(--line)] bg-[var(--surface-muted)] px-3.5 py-2 text-xs font-semibold text-[var(--ink)] transition hover:bg-[#EAF4FA] sm:min-h-9"
            >
              <ArrowRight aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
              <span>{backText}</span>
            </Link>
          )}
        </div>}
      </div>}
    </header>
  );
};
