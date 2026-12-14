import { useCallback, useEffect, useState } from "react";
import { useAutoRefresh } from "../../shared/useAutoRefresh.js";
import { UserPlus } from "../../shared/icons/index.js";
import { Link } from "react-router-dom";
import { Badge } from "../../shared/ui/Badge.js";
import { Card } from "../../shared/ui/Card.js";
import { DailyCalendar } from "../../shared/ui/DailyCalendar.js";
import { ErrorState, LoadingState } from "../../shared/ui/StateFeedback.js";
import { ManagementDashboardPanels } from "../../features/supervision/ScientificSupervisorDashboard.js";
import { ProvincialScopeNotice } from "../../features/supervision/ProvincialScopeNotice.js";
import { apiClient } from "../../shared/api-client.js";
import { activeProvincialCities, loadProvincialWorkspace } from "../../features/supervision/provincial-workspace.js";
import { summarizeScientificDashboard, type ScientificDashboardData } from "../../features/supervision/scientific-dashboard.js";

export function ProvincialDirectorPortal() {
  const [cities, setCities] = useState<string[]>([]);
  const [hasProvinceScope, setHasProvinceScope] = useState(true);
  const [dashboard, setDashboard] = useState<ScientificDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (background = false) => {
    if (!background) setLoading(true);
    if (!background) setError(null);
    try {
      const [workspace, scopes] = await Promise.all([
        loadProvincialWorkspace(),
        apiClient.get<Array<{ provinceId: string; revokedAt?: string | null }>>("/organization/scopes"),
      ]);
      const activeProvinceIds = scopes.filter(({ revokedAt }) => !revokedAt).map(({ provinceId }) => provinceId);
      setHasProvinceScope(activeProvinceIds.length > 0);
      setDashboard(summarizeScientificDashboard(workspace.users, workspace.applicants, true));
      setCities(activeProvincialCities(workspace.applicants, activeProvinceIds));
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
    <div className="scientific-dashboard">
      <DailyCalendar title="کارنما مدیر استانی" />
      {loading ? (
        <LoadingState message="در حال دریافت آمار…" />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void load()} />
      ) : (
        dashboard && (
          <>
            {!hasProvinceScope && <ProvincialScopeNotice />}
            <ManagementDashboardPanels
              data={dashboard}
              queueAction={
                hasProvinceScope ? (
                  <Link
                    to="/admissions/new"
                    className="atlas-cta shrink-0 gap-2 transition hover:bg-[#92f3e0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087674]/40"
                  >
                    <UserPlus aria-hidden="true" className="h-4 w-4" />
                    افزودن عضو جدید
                  </Link>
                ) : undefined
              }
            />
            <Card variant="default" padding="sm">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <h2 className="font-bold">شهرهای فعال</h2>
                {!hasProvinceScope ? (
                  <span className="text-[var(--muted)]">قلمرو استانی شما هنوز مشخص نشده است</span>
                ) : cities.length > 0 ? (
                  cities.map((city) => (
                    <Badge key={city} variant="success" size="sm">
                      {city}
                    </Badge>
                  ))
                ) : (
                  <span className="text-[var(--muted)]">شهری برای کاربران ثبت نشده است</span>
                )}
              </div>
            </Card>
          </>
        )
      )}
    </div>
  );
}
