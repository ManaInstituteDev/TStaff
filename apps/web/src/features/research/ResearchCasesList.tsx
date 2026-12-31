import { Link, useSearchParams } from "react-router-dom";
import { Plus } from "lucide-react";
import { getRoleLabel } from "../../app/navigation.js";
import type { SystemRole } from "@tstaff/contracts";
import type { ResearchCaseItem } from "../../shared/types.js";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "../../shared/ui/StateFeedback.js";
import {
  ResearchListControls,
  ResearchListHeader,
  ResearchListTable,
} from "./ResearchList.js";
import {
  currentResearchStage,
  researchCaseState,
  researchCaseStates,
  researchStages,
} from "./research-presentation.js";

export function ResearchCasesList({
  cases,
  role,
  ownerId,
  canManage,
  loading,
  error,
  onRetry,
  casePath,
}: {
  cases: ResearchCaseItem[];
  role: SystemRole | undefined;
  ownerId: string | undefined;
  canManage: boolean;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  casePath: (id: string) => string;
}) {
  const [params, setParams] = useSearchParams();
  const isIntern = role === "INTERN";
  const search = params.get("q") ?? "";
  const needle = search.trim().toLocaleLowerCase("fa");
  const requestedState = params.get("state") ?? "";
  const stateFilter = Object.hasOwn(researchCaseStates, requestedState)
    ? requestedState
    : "";
  const stageFilter =
    researchStages.find(({ type }) => type === params.get("stage"))?.type ?? "";
  const rows = cases.map((item) => ({
    ...item,
    state: researchCaseState(item),
  }));
  const filtered = rows.filter(
    (item) =>
      (!stateFilter || item.state === stateFilter) &&
      (!stageFilter ||
        currentResearchStage(item.stages)?.type === stageFilter) &&
      `${item.title} ${item.code} ${item.subject}`
        .toLocaleLowerCase("fa")
        .includes(needle),
  );
  const isHistorical = (item: (typeof rows)[number]) =>
    item.state === "archived" || item.state === "completed";
  const visible = isIntern
    ? filtered.filter((item) => !isHistorical(item))
    : filtered;
  const history = isIntern
    ? filtered
        .filter(isHistorical)
        .sort((a, b) =>
          (b.updatedAt ?? b.createdAt ?? "").localeCompare(
            a.updatedAt ?? a.createdAt ?? "",
          ),
        )
    : [];

  function setFilter(key: "q" | "state" | "stage", value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  }

  function metadata(item: ResearchCaseItem) {
    return (
      <span className="maktab-research-list__meta">
        {!isIntern && item.subject && item.subject !== item.title && (
          <span>{item.subject}</span>
        )}
        {item.createdAt && (
          <span>
            تخصیص{" "}
            <time dir="ltr" dateTime={item.createdAt}>
              {new Date(item.createdAt).toLocaleDateString("fa-IR")}
            </time>
          </span>
        )}
      </span>
    );
  }

  return (
    <div className="maktab-research-list">
      <ResearchListHeader
        title={isIntern ? "پژوهش‌های من" : "پرونده‌های پژوهش"}
        role={role && getRoleLabel(role)}
        actions={
          canManage &&
          ownerId && (
            <Link
              to={`/projects/new?researcherId=${encodeURIComponent(ownerId)}`}
              className="maktab-research-list__create"
            >
              <Plus size={17} aria-hidden="true" /> ایجاد پرونده جدید
            </Link>
          )
        }
      />
      <ResearchListControls
        search={search}
        stage={stageFilter}
        onSearch={(value) => setFilter("q", value)}
        onStage={(value) => setFilter("stage", value)}
      >
        <label>
          <span>وضعیت پژوهش</span>
          <select
            value={stateFilter}
            onChange={(event) => setFilter("state", event.target.value)}
          >
            <option value="">همهٔ وضعیت‌ها</option>
            {Object.entries(researchCaseStates).map(([value, { label }]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </ResearchListControls>
      {!ownerId && canManage ? (
        <EmptyState
          title="پژوهشگری انتخاب نشده است"
          description="ابتدا از کارتابل پژوهشگران یک فرد را انتخاب کنید."
        />
      ) : loading ? (
        <LoadingState message="در حال بارگذاری پرونده‌ها…" />
      ) : error ? (
        <ErrorState message={error} onRetry={onRetry} />
      ) : (
        <>
          {visible.length > 0 && (
            <ResearchListTable
              items={visible}
              label="فهرست پژوهش‌ها"
              href={(item) => casePath(item.id)}
              meta={metadata}
            />
          )}
          {filtered.length === 0 && (
            <EmptyState
              title={
                cases.length
                  ? "پژوهشی با این فیلترها یافت نشد"
                  : "پرونده‌ای ثبت نشده است"
              }
            />
          )}
          {history.length > 0 && (
            <section
              className="maktab-research-list__history"
              aria-labelledby="research-history-title"
            >
              <h2 id="research-history-title">تاریخچهٔ پژوهش‌ها</h2>
              <ResearchListTable
                items={history}
                label="تاریخچهٔ پژوهش‌ها"
                href={(item) => casePath(item.id)}
                meta={metadata}
              />
            </section>
          )}
        </>
      )}
    </div>
  );
}
