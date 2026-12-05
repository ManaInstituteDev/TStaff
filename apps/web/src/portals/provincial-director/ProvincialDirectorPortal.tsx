import { useCallback, useEffect, useState } from "react";
import { useAutoRefresh } from "../../shared/useAutoRefresh.js";
import { UserPlus } from "lucide-react";
import { provinceNameFromId, type ProvincialCoverage, type ProvincialDashboardRequest } from "@tstaff/contracts";
import { Link } from "react-router-dom";
import { apiClient } from "../../shared/api-client.js";
import { Badge } from "../../shared/ui/Badge.js";
import { Card } from "../../shared/ui/Card.js";
import { CountBars } from "../../shared/ui/CountBars.js";
import { DailyCalendar } from "../../shared/ui/DailyCalendar.js";
import { ErrorState, LoadingState } from "../../shared/ui/StateFeedback.js";
import { provincialFollowUpStatus } from "../../features/applicants/ApplicantActivity.js";
import "../../features/supervision/scientific-dashboard.css";

const metrics = [
  { key: "registeredPeople", label: "افراد ثبت‌شده" },
  { key: "submittedPeople", label: "افراد معرفی‌شده" },
  { key: "reviewingPeople", label: "در دست بررسی و مصاحبه" },
  { key: "activeResearchCases", label: "پژوهش‌های فعال" },
] as const;

export function ProvincialDirectorPortal() {
  const [provinces, setProvinces] = useState<string[]>([]);
  const [coverage, setCoverage] = useState<ProvincialCoverage | null>(null);
  const [requests, setRequests] = useState<ProvincialDashboardRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (background = false) => {
    if (!background) setLoading(true);
    if (!background) setError(null);
    try {
      const [stats, scopes, activity] = await Promise.all([
        apiClient.get<ProvincialCoverage>("/reporting/provincial-coverage"),
        apiClient.get<Array<{ provinceId: string; revokedAt?: string | null }>>(
          "/organization/scopes",
        ),
        apiClient.get<ProvincialDashboardRequest[]>("/reporting/provincial-requests"),
      ]);
      setCoverage(stats);
      setRequests([...activity].sort((left, right) =>
        Number(["APPROVED", "REJECTED"].includes(left.status)) - Number(["APPROVED", "REJECTED"].includes(right.status))
        || right.createdAt.localeCompare(left.createdAt),
      ));
      setProvinces(
        scopes
          .filter(({ revokedAt }) => !revokedAt)
          .map(({ provinceId }) => provinceId),
      );
      setError(null);
    } catch (cause) {
      if (background) return;
      setError(
        cause instanceof Error
          ? cause.message
          : "دریافت آمار تحت پوشش ناموفق بود.",
      );
    } finally {
      if (!background) setLoading(false);
    }
  }, []);

  useAutoRefresh(() => load(true), !loading);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-6">
      <DailyCalendar title="داشبورد مدیر استانی" />
      <div className="flex">
        <Link
          to="/admissions/new"
          className="atlas-cta gap-2 transition hover:bg-[#92f3e0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087674]/40"
        >
          <UserPlus aria-hidden="true" className="h-4 w-4" />
          افزودن عضو جدید
        </Link>
      </div>
      {loading ? (
        <LoadingState message="در حال دریافت آمار…" />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void load()} />
      ) : (
        coverage && (
          <>
            <Card variant="default" title="کارتابل پیگیری کاربران">
              {requests.length ? (
                <ul className="divide-y divide-[var(--line)]">
                  {requests.map(({ id, applicantId, title, fullName, status }) => (
                    <li key={id}>
                      <Link className="atlas-row" to={`/admissions/people/${encodeURIComponent(applicantId)}`}>
                        <strong>{fullName}</strong>
                        <small>{title} · {provincialFollowUpStatus[status] ?? status}</small>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-sm text-[var(--muted)]">درخواستی ثبت نشده است.</p>}
            </Card>
            <Card variant="default" title="افراد تحت پوشش">
              <CountBars
                items={metrics.map(({ key, label }) => ({
                  label,
                  value: coverage[key],
                }))}
              />
            </Card>
            <Card variant="default" padding="sm">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <h2 className="font-bold">استان های تحت پوشش</h2>
                {provinces.length > 0 ? (
                  provinces.map((id) => (
                    <Badge key={id} variant="success" size="sm">
                      {provinceNameFromId(id) ?? id}
                    </Badge>
                  ))
                ) : (
                  <span className="text-[var(--muted)]">تعیین نشده</span>
                )}
              </div>
            </Card>
          </>
        )
      )}
    </div>
  );
}
