import { useCallback, useEffect, useState } from "react";
import { useAutoRefresh } from "../../shared/useAutoRefresh.js";
import { UserPlus } from "lucide-react";
import { provinceNameFromId, type ProvincialCoverage } from "@tstaff/contracts";
import { Link } from "react-router-dom";
import { apiClient } from "../../shared/api-client.js";
import type { ApplicantItem } from "../../shared/types.js";
import { ActionList } from "../../shared/ui/ActionList.js";
import { Badge } from "../../shared/ui/Badge.js";
import { Card } from "../../shared/ui/Card.js";
import { CountBars } from "../../shared/ui/CountBars.js";
import { MetricStrip } from "../../shared/ui/MetricStrip.js";
import { PageHeader } from "../../shared/ui/PageHeader.js";
import { ErrorState, LoadingState } from "../../shared/ui/StateFeedback.js";

const metrics = [
  { key: "registeredPeople", label: "افراد ثبت‌شده" },
  { key: "submittedPeople", label: "افراد معرفی‌شده" },
  { key: "reviewingPeople", label: "در دست بررسی و مصاحبه" },
  { key: "activeResearchCases", label: "پژوهش‌های فعال" },
] as const;

export function ProvincialDirectorPortal() {
  const [provinces, setProvinces] = useState<string[]>([]);
  const [people, setPeople] = useState<ApplicantItem[]>([]);
  const [coverage, setCoverage] = useState<ProvincialCoverage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (background = false) => {
    if (!background) setLoading(true);
    if (!background) setError(null);
    try {
      const [stats, scopes, applicants] = await Promise.all([
        apiClient.get<ProvincialCoverage>("/reporting/provincial-coverage"),
        apiClient.get<Array<{ provinceId: string; revokedAt?: string | null }>>(
          "/organization/scopes",
        ),
        apiClient.get<ApplicantItem[]>("/reporting/provincial-people"),
      ]);
      setCoverage(stats);
      setPeople(applicants);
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

  const followUps = people
    .filter(
      ({ status }) =>
        status === "PENDING" ||
        status === "REOPEN_REQUESTED" ||
        status === "IN_REVIEW",
    )
    .sort((left, right) =>
      (right.updatedAt ?? right.createdAt ?? "").localeCompare(
        left.updatedAt ?? left.createdAt ?? "",
      ),
    )
    .slice(0, 5)
    .map((item) => ({
      to: `/admissions/people/${encodeURIComponent(item.id)}`,
      title: item.fullName,
      detail:
        item.status === "IN_REVIEW"
          ? "بررسی علمی"
          : item.status === "REOPEN_REQUESTED"
            ? "درخواست بازبینی"
            : item.initialSupervisorId
              ? "در صف بررسی"
              : "در انتظار تخصیص",
    }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="داشبورد مدیر استانی"
        subtitle="آمار افراد و پژوهش‌ها در قلمرو استانی"
        actions={
          <>

            <Link
              to="/admissions/new"
              className="atlas-cta gap-2 transition hover:bg-[#92f3e0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087674]/40"
            >
              <UserPlus aria-hidden="true" className="h-4 w-4" />
              افزودن عضو جدید
            </Link>
          </>
        }
      />
      {loading ? (
        <LoadingState message="در حال دریافت آمار…" />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void load()} />
      ) : (
        coverage && (
          <>
            <MetricStrip
              className="workspace-metrics"
              label="آمار قلمرو استانی"
              items={metrics
                .filter(({ key }) => key !== "submittedPeople")
                .map(({ key, label }) => ({ label, value: coverage[key] }))}
            />
            <div className="atlas-grid">
              <ActionList
                title="پذیرش‌های نیازمند پیگیری"
                empty="پرونده‌ای نیازمند پیگیری نیست."
                items={followUps}
              />
              <Card variant="default" title="افراد تحت پوشش">
                <CountBars
                  items={metrics.map(({ key, label }) => ({
                    label,
                    value: coverage[key],
                  }))}
                />
              </Card>
            </div>
            <Card variant="default" padding="sm">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <h2 className="font-bold">قلمرو فعال</h2>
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
