import { useEffect, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { ChevronLeft, ChevronRight } from "../../shared/icons/index.js";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { ErrorState, LoadingState } from "../../shared/ui/StateFeedback.js";
import { ProfileAvatar } from "../auth/ProfileAvatar.js";
import { useScientificDashboard } from "./ScientificDashboardContext.js";
import { ScientificReviewRows } from "./ScientificReviewRows.js";
import {
  dashboardNumber,
  formatDashboardFollowUp,
  paginateDashboardRows,
  type ScientificDashboardData,
} from "./scientific-dashboard.js";
import "./scientific-dashboard.css";
import "./maktab-dashboard.css";

type WorkQueueRow = ScientificDashboardData["rows"][number] & {
  managers?: { scientific: string | null; provincial: string | null };
  assignmentPath?: string;
  searchText?: string;
};

export function WorkQueue({ rows, action, tracking = false, scientific = false }: {
  rows: WorkQueueRow[]; action?: ReactNode; tracking?: boolean; scientific?: boolean;
}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const requestedPage = Number(searchParams.get("queuePage") ?? 1);
  const query = tracking ? searchParams.get("q") ?? "" : "";
  const pendingOnly = tracking && searchParams.get("pending") === "1";
  const filtered = rows.filter((row) =>
    (!pendingOnly || row.count > 0) &&
    [row.name, row.phoneNumber, row.group, row.searchText, row.managers?.scientific, row.managers?.provincial]
      .join(" ").toLowerCase().includes(query.trim().toLowerCase()),
  );
  const pagination = paginateDashboardRows(filtered, requestedPage);
  const returnTo = `${location.pathname}${location.search}`;

  useEffect(() => {
    if (requestedPage !== pagination.page) {
      const next = new URLSearchParams(searchParams);
      if (pagination.page === 1) next.delete("queuePage");
      else next.set("queuePage", String(pagination.page));
      setSearchParams(next, { replace: true });
    }
  }, [pagination.page, requestedPage, searchParams, setSearchParams]);

  const changePage = (page: number) => {
    const next = new URLSearchParams(searchParams);
    if (page === 1) next.delete("queuePage");
    else next.set("queuePage", String(page));
    setSearchParams(next);
  };

  const changeFilter = (value: string, pending: boolean) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set("q", value);
    else next.delete("q");
    if (pending) next.set("pending", "1");
    else next.delete("pending");
    next.delete("queuePage");
    setSearchParams(next, { replace: true });
  };

  const pages = Array.from(
    { length: pagination.totalPages },
    (_, index) => index + 1,
  );
  const title = tracking ? "نیازمند اقدام" : scientific ? "نیازمند بررسی" : "کاربران نیازمند اقدام";
  return (
    <section
      className={scientific ? "maktab-review-queue" : "scientific-dashboard__card scientific-dashboard__queue"}
      aria-label={title}
    >
      <header className="scientific-dashboard__heading flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2>{title}</h2>
        </div>
        {action}
      </header>
      {tracking && (
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <input type="search" aria-label="جست‌وجوی کارتابل" placeholder="نام، شماره همراه، سناریو یا مدیر"
            className="min-w-40 flex-1 rounded-xl border border-[var(--line)] bg-[var(--surface)] p-2 text-sm"
            value={query} onChange={(event) => changeFilter(event.target.value, pendingOnly)} />
          {[
            { pending: false, label: "همهٔ موارد", count: rows.length },
            { pending: true, label: "نیازمند اقدام", count: rows.filter(({ count }) => count > 0).length },
          ].map(({ pending, label, count }) => (
            <button type="button" key={label} aria-pressed={pendingOnly === pending}
              className={`rounded-xl border border-[var(--line)] px-3 py-2 text-xs font-semibold ${pendingOnly === pending ? "bg-[var(--forest)] text-white" : ""}`}
              onClick={() => changeFilter(query, pending)}>
              {label} ({dashboardNumber.format(count)})
            </button>
          ))}
        </div>
      )}
      {filtered.length && scientific ? (
        <ScientificReviewRows rows={pagination.rows} returnTo={returnTo} />
      ) : filtered.length ? (
        <>
        <ul className="scientific-dashboard__mobile-queue space-y-3">
          {pagination.rows.map((row) => {
            const date = formatDashboardFollowUp(row.date);
            return (
              <li key={row.to} className="space-y-2 rounded-xl border border-[var(--line)] p-3">
                <div className="flex items-start justify-between gap-3">
                  <Link to={row.to} state={{ returnTo }} className="min-w-0 break-words font-bold underline">
                    {row.name}
                  </Link>
                  <span className="shrink-0 text-xs">{dashboardNumber.format(row.count)} اقدام</span>
                </div>
                <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-[var(--muted)]">
                  <span>{row.group}</span>
                  {date && row.date && <time dateTime={row.date}>{date}</time>}
                </div>
                {tracking && (
                  <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
                    {row.managers ? <>
                      <span>علمی · {row.managers.scientific ?? "تعیین نشده"}</span>
                      <span>استانی · {row.managers.provincial ?? "تعیین نشده"}</span>
                      {row.assignmentPath && <Link className="underline" to={row.assignmentPath}>انتساب‌ها</Link>}
                    </> : <span>—</span>}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        <div
          className="scientific-dashboard__desktop-queue overflow-x-auto overscroll-x-contain"
          role="region"
          aria-label={tracking ? "جدول نیازمند اقدام" : "جدول کارتابل"}
          tabIndex={0}
        >
          <table>
            <thead>
              <tr>
                <th scope="col">{tracking ? "مورد" : "عضو"}</th>
                <th scope="col">{tracking ? "نوع" : "سمت"}</th>
                {tracking && <th scope="col">مدیر علمی و مدیر استانی</th>}
                <th scope="col">اقدام‌های مورد نیاز</th>
                <th scope="col">تاریخ پیگیری</th>
              </tr>
            </thead>
            <tbody>
              {pagination.rows.map((row) => {
                const date = formatDashboardFollowUp(row.date);
                return (
                  <tr key={row.to}>
                    <th scope="row">
                      <Link
                        className="scientific-dashboard__member"
                        to={row.to}
                        state={{ returnTo }}
                      >
                        <ProfileAvatar />
                        <span>
                          <strong>{row.name}</strong>
                        </span>
                      </Link>
                    </th>
                    <td>{row.group}</td>
                    {tracking && (
                      <td className="min-w-40">
                        {row.managers ? <>
                          <div>علمی · {row.managers.scientific ?? "تعیین نشده"}</div>
                          <div>استانی · {row.managers.provincial ?? "تعیین نشده"}</div>
                          {row.assignmentPath && <Link className="underline" to={row.assignmentPath}>انتساب‌ها</Link>}
                        </> : "—"}
                      </td>
                    )}
                    <td>
                      <span className="scientific-dashboard__count">
                        {dashboardNumber.format(row.count)}
                      </span>
                    </td>
                    <td>
                      {date && row.date ? (
                        <time dateTime={row.date}>{date}</time>
                      ) : (
                        "—"
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        </>
      ) : (
        <p className="scientific-dashboard__empty">
          موردی برای رسیدگی وجود ندارد.
        </p>
      )}
      {pagination.totalPages > 1 && (
        <nav
          className="scientific-dashboard__pagination"
          aria-label="صفحه‌بندی نیازمند اقدام"
        >
          <button
            type="button"
            aria-label="صفحهٔ قبل"
            disabled={pagination.page === 1}
            onClick={() => changePage(pagination.page - 1)}
          >
            <ChevronRight aria-hidden="true" />
          </button>
          {pages.map((page) => (
            <button
              key={page}
              type="button"
              aria-label={`صفحهٔ ${dashboardNumber.format(page)}`}
              aria-current={page === pagination.page ? "page" : undefined}
              className={page === pagination.page ? "is-current" : undefined}
              onClick={() => changePage(page)}
            >
              {dashboardNumber.format(page)}
            </button>
          ))}
          <button
            type="button"
            aria-label="صفحهٔ بعد"
            disabled={pagination.page === pagination.totalPages}
            onClick={() => changePage(pagination.page + 1)}
          >
            <ChevronLeft aria-hidden="true" />
          </button>
        </nav>
      )}
    </section>
  );
}

function ResearchChart({
  research,
  researchTotal,
}: Pick<ScientificDashboardData, "research" | "researchTotal">) {
  const [activeStage, setActiveStage] = useState<string | null>(null);
  const circumference = 2 * Math.PI * 40;
  let start = 0;
  const segments = research
    .filter(({ count }) => count > 0)
    .map((stage) => {
      const fraction = countFraction(stage.count, researchTotal);
      const segment = {
        ...stage,
        start,
        length: circumference * fraction,
        angle: (start + fraction / 2) * 360 - 90,
      };
      start += fraction;
      return segment;
    });

  return (
    <section className="scientific-dashboard__card" aria-label="آمار پژوهش‌ها">
      <header className="scientific-dashboard__heading">
        <h2>آمار پژوهش‌ها</h2>
        <p>
          {researchTotal
            ? "پژوهش‌های فعال شما به تفکیک مرحله"
            : "پژوهش فعالی در کارتابل شما نیست."}
        </p>
      </header>
      <div
        className="scientific-dashboard__research-visual"
        onMouseLeave={() => setActiveStage(null)}
      >
        <svg
          className="scientific-dashboard__connectors"
          viewBox="0 10 100 80"
          aria-hidden="true"
        >
          {segments.map((segment) => {
            const radians = (segment.angle * Math.PI) / 180;
            const x1 = 50 + Math.cos(radians) * 26.8;
            const y1 = 50 + Math.sin(radians) * 26.8;
            const right =
              segment.key === "SOURCES" || segment.key === "EXPLANATION";
            const lower =
              segment.key === "EXPLANATION" || segment.key === "PRESCRIPTION";
            const x2 = right ? 68 : 32;
            const y2 = lower ? 79 : 21;
            const controlX = x1 + Math.cos(radians) * 8;
            const controlY = y1 + Math.sin(radians) * 8;
            const approachX = x2 + (right ? -9 : 9);
            return (
              <g key={segment.key}>
                <path
                  d={`M ${x1} ${y1} C ${controlX} ${controlY} ${approachX} ${y2} ${x2} ${y2}`}
                  stroke={segment.color}
                  className="scientific-dashboard__connector"
                />
                <circle cx={x1} cy={y1} r="1.5" fill={segment.color} stroke="var(--surface)" strokeWidth="0.85" />
                <circle cx={x2} cy={y2} r="1.25" fill={segment.color} />
              </g>
            );
          })}
        </svg>
        <ul className="scientific-dashboard__legend">
          {segments.map(({ key, label, count }) => {
            const right = key === "SOURCES" || key === "EXPLANATION";
            const lower = key === "EXPLANATION" || key === "PRESCRIPTION";
            return (
              <li key={key}>
                <button
                  type="button"
                  onMouseEnter={() => setActiveStage(key)}
                  onFocus={() => setActiveStage(key)}
                  onBlur={() => setActiveStage(null)}
                  aria-label={`${label}: ${dashboardNumber.format(count)} پژوهش`}
                  style={{
                    left: right ? "68%" : "32%",
                    top: lower ? "86.25%" : "13.75%",
                    transform: right ? "translateY(-50%)" : "translate(-100%, -50%)",
                    justifyContent: right ? "flex-end" : "flex-start",
                  }}
                >
                  <span>{label}</span>
                </button>
              </li>
            );
          })}
        </ul>
        <div className="scientific-dashboard__ring">
          <svg
            className="scientific-dashboard__ring-svg"
            viewBox="0 0 100 100"
            aria-hidden="true"
          >
            {segments.map((segment) => (
              <circle
                key={segment.key}
                cx="50"
                cy="50"
                r="40"
                fill="none"
                stroke={segment.color}
                strokeWidth="15"
                strokeDasharray={`${segment.length} ${circumference - segment.length}`}
                strokeDashoffset={-circumference * segment.start}
                transform="rotate(-90 50 50)"
                className={
                  activeStage === segment.key ? "is-active" : undefined
                }
                onMouseEnter={() => setActiveStage(segment.key)}
                onMouseLeave={() => setActiveStage(null)}
                onFocus={() => setActiveStage(segment.key)}
                onBlur={() => setActiveStage(null)}
              />
            ))}
          </svg>
          <span aria-label={`${dashboardNumber.format(researchTotal)} پژوهش`}>
            {dashboardNumber.format(researchTotal)}
          </span>
          {segments
            .filter(({ key }) => key === activeStage)
            .map((segment) => {
              const radians = (segment.angle * Math.PI) / 180;
              const x = 50 + Math.cos(radians) * 40;
              const y = 50 + Math.sin(radians) * 40;
              return (
                <bdi
                  key={segment.key}
                  className="scientific-dashboard__ring-value"
                  style={{ left: `${x}%`, top: `${y}%` }}
                  aria-hidden="true"
                >
                  {dashboardNumber.format(segment.count)}
                </bdi>
              );
            })}
        </div>
      </div>
      <p className="scientific-dashboard__stage-label" aria-live="polite">
        {segments.find(({ key }) => key === activeStage)?.label ?? ""}
      </p>
    </section>
  );
}

function countFraction(count: number, total: number) {
  return total > 0 ? count / total : 0;
}

function PeopleChart({ groups }: Pick<ScientificDashboardData, "groups">) {
  const step = Math.max(
    1,
    Math.ceil(Math.max(...groups.map(({ total }) => total)) / 4),
  );
  const scale = step * 4;

  return (
    <section className="scientific-dashboard__card" aria-label="آمار کاربران">
      <header className="scientific-dashboard__heading">
        <h2>آمار کاربران</h2>
      </header>
      <div className="scientific-dashboard__plot">
        <div className="scientific-dashboard__ticks" aria-hidden="true">
          {[scale, step * 3, step * 2, step, 0].map((tick) => (
            <span key={tick}>{dashboardNumber.format(tick)}</span>
          ))}
        </div>
        <ul className="scientific-dashboard__bars">
          {groups.map(({ label, total, pending }) => (
            <li
              key={label}
              title={`${label}، ${dashboardNumber.format(total)} نفر، ${dashboardNumber.format(pending)} نیازمند اقدام`}
            >
              <div
                className="scientific-dashboard__bar-track"
                aria-hidden="true"
              >
                <div
                  className="scientific-dashboard__bar"
                  style={{ height: `${(total / scale) * 100}%` }}
                >
                  <span
                    style={{
                      height: `${(total ? pending / total : 0) * 100}%`,
                    }}
                  />
                </div>
              </div>
              <span>{label}</span>
              <span className="sr-only">
                ، {dashboardNumber.format(total)} نفر،{" "}
                {dashboardNumber.format(pending)} نیازمند اقدام
              </span>
            </li>
          ))}
        </ul>
      </div>
      <div className="scientific-dashboard__legend">
        <span>
          <i className="scientific-dashboard__dot" /> سایر کاربران
        </span>
        <span>
          <i className="scientific-dashboard__dot scientific-dashboard__dot--pending" />{" "}
          نیازمند اقدام
        </span>
      </div>
    </section>
  );
}

export function ManagementDashboardPanels({ data, queueAction }: { data: ScientificDashboardData; queueAction?: ReactNode }) {
  return (
    <div className="scientific-dashboard__panels">
      <WorkQueue rows={data.rows} action={queueAction} />
      <div className="scientific-dashboard__charts">
        <ResearchChart research={data.research} researchTotal={data.researchTotal} />
        <PeopleChart groups={data.groups} />
      </div>
    </div>
  );
}

export function ScientificSupervisorDashboard() {
  const dashboard = useScientificDashboard();
  if (!dashboard) return null;
  const { state, retry } = dashboard;

  return (
    <div className="scientific-dashboard maktab-scientific-home">
      <header className="maktab-scientific-home__hero">
        <h1>کارنمای مدیر علمی</h1>
        {state.status === "ready" && (
          <dl className="maktab-scientific-home__metrics">
            <div>
              <dt>پژوهش فعال</dt>
              <dd>{dashboardNumber.format(state.data.researchTotal)}</dd>
            </div>
            <div>
              <dt>کاربر نیازمند اقدام</dt>
              <dd>{dashboardNumber.format(state.data.rows.length)}</dd>
            </div>
          </dl>
        )}
      </header>
      {state.status === "loading" ? (
        <LoadingState message="در حال دریافت آمار و کارهای نیازمند اقدام…" />
      ) : state.status === "error" ? (
        <ErrorState message={state.message} onRetry={retry} />
      ) : (
        <>
          <WorkQueue rows={state.data.rows} scientific />
          <details className="maktab-scientific-home__breakdown">
            <summary>آمار پژوهش‌ها و کاربران <ChevronDown size={18} aria-hidden="true" /></summary>
            <div className="maktab-scientific-home__charts">
              <ResearchChart research={state.data.research} researchTotal={state.data.researchTotal} />
              <PeopleChart groups={state.data.groups} />
            </div>
          </details>
        </>
      )}
    </div>
  );
}
