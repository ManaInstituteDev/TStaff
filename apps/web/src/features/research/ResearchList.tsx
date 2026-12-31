import type { ReactNode } from "react";
import type { StageStatus, StageType } from "@tstaff/contracts";
import { ChevronLeft, Search } from "lucide-react";
import { Link } from "react-router-dom";
import {
  currentResearchStage,
  researchDisplayStatus,
  researchStages,
} from "./research-presentation.js";
import "./maktab-research-list.css";

export type ResearchListEntry = {
  id: string;
  title: string;
  status: string;
  stages: readonly { stageType: StageType; status: StageStatus }[];
};

export function ResearchListHeader({
  title,
  role,
  actions,
}: {
  title: string;
  role?: string | null | undefined;
  actions?: ReactNode;
}) {
  return (
    <header className="maktab-research-list__hero">
      <h1>{title}</h1>
      <div className="maktab-research-list__heading-tools">
        {role && <span>{role}</span>}
        {actions}
      </div>
    </header>
  );
}

export function ResearchListControls({
  search,
  stage,
  onSearch,
  onStage,
  children,
}: {
  search: string;
  stage: string;
  onSearch: (value: string) => void;
  onStage: (value: string) => void;
  children?: ReactNode;
}) {
  return (
    <div className="maktab-research-list__filters">
      <label>
        <span>جست‌وجوی پژوهش</span>
        <span className="maktab-research-list__search">
          <Search size={18} aria-hidden="true" />
          <input
            type="search"
            value={search}
            onChange={(event) => onSearch(event.target.value)}
          />
        </span>
      </label>
      <label>
        <span>مرحله</span>
        <select value={stage} onChange={(event) => onStage(event.target.value)}>
          <option value="">همهٔ مراحل</option>
          {researchStages.map(({ type, shortLabel }) => (
            <option key={type} value={type}>
              {shortLabel}
            </option>
          ))}
        </select>
      </label>
      {children}
    </div>
  );
}

export function ResearchStatus({
  status,
}: {
  status: { label: string; tone: string };
}) {
  return (
    <span className="maktab-research-status" data-tone={status.tone}>
      {status.label}
    </span>
  );
}

export function ResearchListTable<T extends ResearchListEntry>({
  items,
  href,
  meta,
  label,
}: {
  items: readonly T[];
  href: (item: T) => string;
  meta?: (item: T) => ReactNode;
  label: string;
}) {
  return (
    <table
      className="maktab-research-list__table"
      role="table"
      aria-label={label}
    >
      <thead role="rowgroup">
        <tr role="row">
          <th scope="col" role="columnheader">
            عنوان پژوهش
          </th>
          <th scope="col" role="columnheader">
            مرحله
          </th>
          <th scope="col" role="columnheader">
            وضعیت
          </th>
          <th scope="col" role="columnheader">
            <span className="sr-only">پیوند پژوهش</span>
          </th>
        </tr>
      </thead>
      <tbody role="rowgroup">
        {items.map((item) => {
          const current = currentResearchStage(item.stages);
          return (
            <tr key={item.id} role="row">
              <th
                scope="row"
                role="rowheader"
                className="maktab-research-list__item-title"
              >
                <strong>{item.title}</strong>
                {meta?.(item)}
              </th>
              <td role="cell" className="maktab-research-list__item-stage">
                <span className="maktab-research-list__stage-tag">
                  {current?.shortLabel ?? "ثبت نشده"}
                </span>
              </td>
              <td role="cell" className="maktab-research-list__item-status">
                <ResearchStatus
                  status={researchDisplayStatus(item, current?.stage)}
                />
              </td>
              <td role="cell" className="maktab-research-list__item-action">
                <Link to={href(item)} aria-label={`مشاهدهٔ پژوهش ${item.title}`}>
                  مشاهده
                  <ChevronLeft size={17} aria-hidden="true" />
                </Link>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
