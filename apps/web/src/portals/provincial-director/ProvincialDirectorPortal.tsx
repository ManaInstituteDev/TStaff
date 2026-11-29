import { useCallback, useEffect, useState } from "react";
import { Building2, RefreshCw } from "lucide-react";
import { provinceNameFromId, type ProvincialCoverage } from "@tstaff/contracts";
import { useAuth } from "../../features/auth/AuthContext.js";
import { apiClient } from "../../shared/api-client.js";
import { Badge } from "../../shared/ui/Badge.js";
import { Button } from "../../shared/ui/Button.js";
import { Card } from "../../shared/ui/Card.js";
import { PageHeader } from "../../shared/ui/PageHeader.js";
import { ErrorState, LoadingState } from "../../shared/ui/StateFeedback.js";

const metrics = [
  { key: "registeredPeople", label: "افراد ثبت‌شده", color: "#087674" },
  { key: "submittedPeople", label: "افراد معرفی‌شده", color: "#25688b" },
  { key: "reviewingPeople", label: "در دست بررسی و مصاحبه", color: "#99641e" },
  { key: "activeResearchCases", label: "پژوهش‌های فعال", color: "#503c89" },
] as const;

export function ProvincialDirectorPortal() {
  const { currentUser } = useAuth();
  const [provinces, setProvinces] = useState<string[]>([]);
  const [coverage, setCoverage] = useState<ProvincialCoverage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [stats, scopes] = await Promise.all([
        apiClient.get<ProvincialCoverage>("/reporting/provincial-coverage"),
        apiClient.get<Array<{ provinceId: string; revokedAt?: string | null }>>(
          "/organization/scopes",
        ),
      ]);
      setCoverage(stats);
      setProvinces(
        scopes
          .filter(({ revokedAt }) => !revokedAt)
          .map(({ provinceId }) => provinceId),
      );
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "دریافت آمار تحت پوشش ناموفق بود.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const maximum = coverage
    ? Math.max(1, ...metrics.map(({ key }) => coverage[key]))
    : 1;

  return (
    <div className="space-y-6">
      <PageHeader
        title="داشبورد مدیر استانی"
        subtitle={currentUser?.fullName}
        actions={
          <Button
            variant="secondary"
            size="sm"
            icon={<RefreshCw className="h-4 w-4" />}
            loading={loading}
            onClick={() => void load()}
          >
            به‌روزرسانی
          </Button>
        }
      />
      <Card variant="default" className="space-y-5">
        <div className="flex flex-wrap items-center gap-3">
          <Building2
            aria-hidden="true"
            className="h-5 w-5 text-[var(--forest)]"
          />
          <h2 className="text-lg font-bold text-[var(--ink)]">تحت پوشش</h2>
          {provinces.map((id) => (
            <Badge key={id} variant="success" size="sm">
              {provinceNameFromId(id) ?? id}
            </Badge>
          ))}
        </div>
        {loading ? (
          <LoadingState message="در حال دریافت آمار..." />
        ) : error ? (
          <ErrorState message={error} onRetry={() => void load()} />
        ) : (
          coverage && (
            <>
              {provinces.length === 0 && (
                <p className="text-sm text-[var(--muted)]">
                  هنوز استان فعالی برای حساب شما تعیین نشده است.
                </p>
              )}
              <div className="grid gap-6 lg:grid-cols-2">
                <dl className="grid grid-cols-2 gap-3">
                  {metrics.map(({ key, label }) => (
                    <div
                      key={key}
                      className="rounded-2xl border border-[var(--line)] bg-[#eef5fa] p-4"
                    >
                      <dt className="text-sm text-[var(--muted)]">{label}</dt>
                      <dd className="mt-2 text-3xl font-bold tabular-nums text-[var(--ink)]">
                        {coverage[key].toLocaleString("fa-IR")}
                      </dd>
                    </div>
                  ))}
                </dl>
                <figure
                  aria-hidden="true"
                  className="space-y-3 rounded-2xl border border-[var(--line)] p-4 sm:p-5"
                >
                  {metrics.map(({ key, label, color }) => (
                    <div key={key} className="space-y-1.5">
                      <div className="flex justify-between gap-2 text-xs font-semibold text-[var(--muted)]">
                        <span>{label}</span>
                        <span>{coverage[key].toLocaleString("fa-IR")}</span>
                      </div>
                      <div className="h-2.5 overflow-hidden rounded-full bg-[#e5edf2]">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${(100 * coverage[key]) / maximum}%`,
                            backgroundColor: color,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </figure>
              </div>
            </>
          )
        )}
      </Card>
    </div>
  );
}
