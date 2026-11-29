import { useCallback, useEffect, useState } from "react";
import type { SupervisorWorkspaceUser } from "@tstaff/contracts";
import { apiClient } from "../../shared/api-client.js";
import type { ApplicantItem } from "../../shared/types.js";
import { useAuth } from "../auth/AuthContext.js";
import { ActionList } from "../../shared/ui/ActionList.js";
import { MetricStrip } from "../../shared/ui/MetricStrip.js";
import { Card } from "../../shared/ui/Card.js";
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
  const [admissions, setAdmissions] = useState<ApplicantItem[]>([]);
  const { currentUser } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [data, applicantData] = await Promise.all([
        apiClient.get<{ users: SupervisorWorkspaceUser[] }>(
          "/scientific-supervisors/me/workspace",
        ),
        apiClient.get<ApplicantItem[]>("/applicants"),
      ]);
      setUsers(data.users);
      setAdmissions(
        applicantData.filter(
          (item) =>
            item.initialSupervisorId === currentUser?.id &&
            ["PENDING", "REOPEN_REQUESTED", "IN_REVIEW"].includes(item.status),
        ),
      );
    } catch (cause) {
      const message =
        cause instanceof Error ? cause.message : "دریافت آمار ناموفق بود.";
      setError(message);
      onNotify("error", "داشبورد بارگذاری نشد", message);
    } finally {
      setLoading(false);
    }
  }, [currentUser?.id, onNotify]);
  useEffect(() => {
    void load();
  }, [load]);
  const interns = users.filter((user) => user.stage === "INTERN");
  const apprentices = users.filter((user) => user.stage === "APPRENTICE");
  return (
    <div className="space-y-5">
      {loading ? (
        <LoadingState message="در حال دریافت آمار و کارهای نیازمند اقدام..." />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void load()} />
      ) : (
        <>
          <Card
            variant="default"
            padding="none"
            className="supervisor-dashboard-metrics"
          >
            <MetricStrip
              label="آمار مدیر علمی"
              items={[
                { label: "پژوهشگران", value: interns.length },
                { label: "کارآموزان", value: apprentices.length },
                {
                  label: "افراد نیازمند اقدام",
                  value: users.filter((user) => user.pendingCount > 0).length,
                  tone: "warning",
                },
                {
                  label: "پذیرش نیازمند اقدام",
                  value: admissions.length,
                  tone: admissions.length ? "warning" : "default",
                },
              ]}
            />
          </Card>
          <ActionList
            title="کارهای نیازمند اقدام"
            empty="موردی برای رسیدگی وجود ندارد."
            items={[
              ...admissions.map((item) => ({
                to: `/admissions/${encodeURIComponent(item.id)}`,
                title: item.fullName,
                detail: "پروندهٔ پذیرش علمی",
              })),
              ...users
                .filter((user) => user.pendingCount > 0)
                .slice(0, 5)
                .map((user) => ({
                  to: `/supervision/users/${encodeURIComponent(user.id)}`,
                  title: user.fullName,
                  detail: `${user.pendingCount.toLocaleString("fa-IR")} درخواست`,
                })),
            ].slice(0, 8)}
          />
        </>
      )}
    </div>
  );
}
