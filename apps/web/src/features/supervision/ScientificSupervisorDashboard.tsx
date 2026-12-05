import { useState } from "react";
import { DailyCalendar } from "../../shared/ui/DailyCalendar.js";
import { Link } from "react-router-dom";
import { ErrorState, LoadingState } from "../../shared/ui/StateFeedback.js";
import { ProfileAvatar } from "../auth/ProfileAvatar.js";
import { useScientificDashboard } from "./ScientificDashboardContext.js";
import {
  dashboardNumber,
  formatDashboardFollowUp,
  type ScientificDashboardData,
} from "./scientific-dashboard.js";
import "./scientific-dashboard.css";

function WorkQueue({ rows }: Pick<ScientificDashboardData, "rows">) {
  return (
    <section
      className="scientific-dashboard__card scientific-dashboard__queue"
      aria-label="کارتابل مدیریت"
    >
      <header className="scientific-dashboard__heading">
        <h2>کارتابل مدیریت</h2>
        <p>افراد نیازمند اقدام</p>
      </header>
      {rows.length ? (
        <div className="overflow-x-auto overscroll-x-contain" role="region" aria-label="جدول کارتابل" tabIndex={0}>
          <table>
            <thead>
              <tr>
                <th scope="col">عضو</th>
                <th scope="col">سمت</th>
                <th scope="col">اقدام‌های مورد نیاز</th>
                <th scope="col">تاریخ پیگیری</th>
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, 8).map((row) => {
                const date = formatDashboardFollowUp(row.date);
                return (
                  <tr key={row.to}>
                    <th scope="row">
                      <Link
                        className="scientific-dashboard__member"
                        to={row.to}
                      >
                        <ProfileAvatar />
                        <span>
                          <strong>{row.name}</strong>
                          <bdi>{row.phoneNumber}</bdi>
                        </span>
                      </Link>
                    </th>
                    <td>{row.group}</td>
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
      ) : (
        <p className="scientific-dashboard__empty">
          موردی برای رسیدگی وجود ندارد.
        </p>
      )}
      {rows.length > 8 && (
        <Link className="scientific-dashboard__more" to="/supervision/people">
          مشاهدهٔ همهٔ افراد
        </Link>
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
      <div className="scientific-dashboard__ring" onMouseLeave={() => setActiveStage(null)}>
        <svg className="scientific-dashboard__ring-svg" viewBox="0 0 100 100" aria-hidden="true">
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
              className={activeStage === segment.key ? "is-active" : undefined}
              onMouseEnter={() => setActiveStage(segment.key)}
              onFocus={() => setActiveStage(segment.key)}
              onBlur={() => setActiveStage(null)}
            />
          ))}
        </svg>
        <span aria-label={`${dashboardNumber.format(researchTotal)} پژوهش`}>
          {dashboardNumber.format(researchTotal)}
        </span>
        {segments.filter(({ key }) => key === activeStage).map((segment) => {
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
      {researchTotal > 0 && (
        <ul className="scientific-dashboard__legend">
          {segments.map(({ key, label, count, color }) => (
              <li key={key}>
                <button
                  type="button"
                  onMouseEnter={() => setActiveStage(key)}
                  onFocus={() => setActiveStage(key)}
                  onBlur={() => setActiveStage(null)}
                  aria-label={`${label}: ${dashboardNumber.format(count)} پژوهش`}
                >
                  <span className="scientific-dashboard__dot" style={{ backgroundColor: color }} />
                  <span>{label}</span>
                  <strong>{dashboardNumber.format(count)}</strong>
                </button>
              </li>
            ))}
        </ul>
      )}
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
    <section className="scientific-dashboard__card" aria-label="آمار افراد">
      <header className="scientific-dashboard__heading">
        <h2>آمار افراد</h2>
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
          <i className="scientific-dashboard__dot" /> سایر افراد
        </span>
        <span>
          <i className="scientific-dashboard__dot scientific-dashboard__dot--pending" />{" "}
          نیازمند اقدام
        </span>
      </div>
    </section>
  );
}

export function ScientificSupervisorDashboard() {
  const dashboard = useScientificDashboard();
  if (!dashboard) return null;
  const { state, retry } = dashboard;

  return (
    <div className="scientific-dashboard">
      <DailyCalendar title="داشبورد مدیر علمی" />
      {state.status === "loading" ? (
        <LoadingState message="در حال دریافت آمار و کارهای نیازمند اقدام…" />
      ) : state.status === "error" ? (
        <ErrorState message={state.message} onRetry={retry} />
      ) : (
        <div className="scientific-dashboard__panels">
          <WorkQueue rows={state.data.rows} />
          <div className="scientific-dashboard__charts">
            <ResearchChart
              research={state.data.research}
              researchTotal={state.data.researchTotal}
            />
            <PeopleChart groups={state.data.groups} />
          </div>
        </div>
      )}
    </div>
  );
}
