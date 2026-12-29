import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  SCENARIO_EXECUTION_STAGE_LABELS,
  type ScenarioExecutionDto,
  type ScenarioExecutionStageStatus,
} from "@tstaff/contracts";
import { ChevronLeft, ClipboardCheck } from "../../shared/icons/index.js";
import { apiClient } from "../../shared/api-client.js";
import { Badge } from "../../shared/ui/Badge.js";
import { Card } from "../../shared/ui/Card.js";
import { DailyCalendar } from "../../shared/ui/DailyCalendar.js";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "../../shared/ui/StateFeedback.js";
import { ScenarioStageProgress } from "./ScenarioStageProgress.js";

const stageStatusLabel: Record<ScenarioExecutionStageStatus, string> = {
  LOCKED: "قفل",
  OPEN: "در حال انجام",
  SUBMITTED: "در انتظار تأیید",
  REVISION_REQUIRED: "نیازمند اصلاح",
  APPROVED: "تأییدشده",
};

const executionStates = {
  PENDING_APPROVAL: { label: "در انتظار تأیید مدیر پیگیری", tone: "warning" },
  ACTIVE: { label: "در جریان", tone: "info" },
  COMPLETED: { label: "تکمیل‌شده", tone: "success" },
  REJECTED: { label: "رد شده", tone: "danger" },
} as const;

export const ActivistOverviewPage: React.FC = () => {
  const [executions, setExecutions] = useState<ScenarioExecutionDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadExecutions = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      setExecutions(
        await apiClient.get<ScenarioExecutionDto[]>("/scenario-executions/my"),
      );
    } catch (error) {
      setExecutions([]);
      setLoadError(
        error instanceof Error ? error.message : "دریافت سناریوها ناموفق بود.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadExecutions();
  }, [loadExecutions]);

  const activeExecutions = executions.filter(
    (item) => item.status === "ACTIVE" || item.status === "PENDING_APPROVAL",
  );
  const historyExecutions = executions
    .filter((item) => item.status === "COMPLETED" || item.status === "REJECTED")
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  return (
    <div className="space-y-5">
      <DailyCalendar title="نمای کلی" />

      <div className="grid items-start gap-4 min-[1100px]:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        {loading ? (
          <LoadingState message="در حال بارگذاری سناریوها..." />
        ) : loadError ? (
          <ErrorState
            message={loadError}
            onRetry={() => void loadExecutions()}
          />
        ) : activeExecutions.length === 0 ? (
          <EmptyState
            title="سناریوی فعالی وجود ندارد"
            icon={<ClipboardCheck className="h-8 w-8 text-[#087674]" />}
          />
        ) : (
          <Card title="سناریوی فعال" variant="default">
            <ul className="grid gap-3">
              {activeExecutions.map((item) => {
                const current =
                  item.stages.find(
                    ({ status }) => status !== "APPROVED" && status !== "LOCKED",
                  ) ??
                  item.stages.find(({ status }) => status === "LOCKED") ??
                  item.stages.at(-1);
                const label = current
                  ? SCENARIO_EXECUTION_STAGE_LABELS[current.stageType]
                  : null;
                const state = executionStates[item.status];
                return (
                  <li key={item.id} className="min-w-0">
                    <Link
                      to={`/activist/scenarios?executionId=${encodeURIComponent(item.id)}`}
                      className="motion-control grid min-w-0 gap-3 rounded-xl border border-[var(--line)] bg-[var(--surface-muted)] p-3 hover:border-[var(--forest)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--forest)] sm:p-4"
                    >
                      <div className="flex items-start gap-2">
                        <ClipboardCheck
                          aria-hidden="true"
                          className="mt-0.5 h-5 w-5 shrink-0 text-[var(--forest)]"
                        />
                        <h4 className="min-w-0 break-words font-bold">
                          {item.scenarioTitle}
                        </h4>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        {current && label && (
                          <span className="text-sm text-[var(--muted)]">
                            {label} · {stageStatusLabel[current.status]}
                          </span>
                        )}
                        <Badge size="sm" variant={state.tone}>
                          {state.label}
                        </Badge>
                      </div>
                      <ScenarioStageProgress
                        stages={item.stages}
                        className="w-full"
                      />
                      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                        <p className="text-xs text-[var(--muted)]">
                          تاریخ تخصیص ·{" "}
                          <time dateTime={item.createdAt}>
                            {new Date(item.createdAt).toLocaleDateString("fa-IR")}
                          </time>
                        </p>
                        <span className="ms-auto flex min-h-8 items-center gap-1 text-sm font-bold text-[var(--forest)]">
                          مشاهدهٔ سناریو{" "}
                          <ChevronLeft aria-hidden="true" className="h-4 w-4" />
                        </span>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </Card>
        )}

        {!loading && !loadError && (
          <Card title="تاریخچه" variant="default">
            {historyExecutions.length === 0 ? (
              <p className="text-sm text-[var(--muted)]">
                هنوز سناریویی در تاریخچه نیست.
              </p>
            ) : (
              <ul className="divide-y divide-[var(--line)]">
                {historyExecutions.map((item) => {
                  const state = executionStates[item.status];
                  return (
                    <li key={item.id}>
                      <Link
                        to={`/activist/scenarios?executionId=${encodeURIComponent(item.id)}`}
                        className="flex items-center justify-between gap-3 py-3 text-sm hover:underline"
                      >
                        <span
                          className="min-w-0 truncate font-semibold"
                          title={item.scenarioTitle}
                        >
                          {item.scenarioTitle}
                        </span>
                        <span className="shrink-0">
                          <Badge size="sm" variant={state.tone}>
                            {state.label}
                          </Badge>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        )}
      </div>
    </div>
  );
};
