import React from "react";
import { ArrowRight, ChevronLeft } from "lucide-react";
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
  subtitle,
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
                <ChevronLeft className="h-3.5 w-3.5 text-[#627A91]" />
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

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
        <div className="space-y-1">
          {roleLabel && <span className="atlas-eyebrow">{roleLabel}</span>}
          {title && <h1 className="text-xl font-bold tracking-tight text-[var(--ink)] md:text-2xl">
            {title}
          </h1>}
          {subtitle && (
            <p className="text-xs leading-relaxed text-[var(--muted)] md:text-sm">
              {subtitle}
            </p>
          )}
        </div>

        {(actions || backHref) && <div className="flex flex-wrap items-center gap-2">
          {actions}
          {backHref && (
            <Link
              to={backHref}
              className="apple-btn inline-flex items-center gap-1.5 rounded-apple-md border border-[var(--line)] bg-[var(--surface-muted)] px-3.5 py-2 text-xs font-semibold text-[var(--ink)] transition hover:bg-[#EAF4FA]"
            >
              <ArrowRight className="h-3.5 w-3.5" />
              <span>{backText}</span>
            </Link>
          )}
        </div>}
      </div>
    </header>
  );
};
