import { useCallback, useEffect, useState } from "react";
import type { SupervisorWorkspaceUser } from "@tstaff/contracts";
import { apiClient } from "../../shared/api-client.js";
import { ActionList } from "../../shared/ui/ActionList.js";
import { MetricStrip } from "../../shared/ui/MetricStrip.js";
import { PageHeader } from "../../shared/ui/PageHeader.js";
import { ErrorState, LoadingState } from "../../shared/ui/StateFeedback.js";

type Notice = (
  type: "success" | "error" | "info" | "warning",
  title: string,
  message?: string,
) => void;
export function ScientificSupervisorDashboard({
  onNotify,
}: {
  onNotify: Notice;
}) {
  const [users, setUsers] = useState<SupervisorWorkspaceUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiClient.get<{ users: SupervisorWorkspaceUser[] }>(
        "/scientific-supervisors/me/workspace",
      );
      setUsers(data.users);
    } catch (cause) {
      const message =
        cause instanceof Error ? cause.message : "دریافت آمار ناموفق بود.";
      setError(message);
      onNotify("error", "داشبورد بارگذاری نشد", message);
    } finally {
      setLoading(false);
    }
  }, [onNotify]);
  useEffect(() => {
    void load();
  }, [load]);
  const interns = users.filter((user) => user.stage === "INTERN");
  const apprentices = users.filter((user) => user.stage === "APPRENTICE");
  return (
    <div className="space-y-5">
      <PageHeader
        title="داشبورد مدیر علمی"
        subtitle="آمار افراد تحت هدایت و موارد نیازمند رسیدگی"
      />
      {loading ? (
        <LoadingState message="در حال دریافت آمار و کارهای نیازمند اقدام..." />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void load()} />
      ) : (
        <>
          <MetricStrip
            label="خلاصه کارتابل"
            items={[
              { label: "پژوهشگران", value: interns.length },
              { label: "کارآموزان", value: apprentices.length },
              {
                label: "افراد نیازمند اقدام",
                value: users.filter((user) => user.pendingCount > 0).length,
                tone: "warning",
              },
            ]}
          />
          <ActionList
            title="کارهای نیازمند اقدام"
            empty="موردی برای رسیدگی وجود ندارد."
            items={users
              .filter((user) => user.pendingCount > 0)
              .slice(0, 5)
              .map((user) => ({
                to: `/supervision/users/${encodeURIComponent(user.id)}`,
                title: user.fullName,
                detail: `${user.pendingCount.toLocaleString("fa-IR")} درخواست`,
              }))}
          />
        </>
      )}
    </div>
  );
}
