import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import type { SupervisorWorkspaceUser } from "@tstaff/contracts";
import { getRoleLabel } from "../../app/navigation.js";
import { apiClient } from "../../shared/api-client.js";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "../../shared/ui/StateFeedback.js";
import { useAuth } from "../auth/AuthContext.js";
import {
  ResearchListControls,
  ResearchListHeader,
  ResearchListTable,
} from "../research/ResearchList.js";
import {
  currentResearchStage,
  researchStages,
} from "../research/research-presentation.js";

const statusFilters = [
  { value: "", label: "همهٔ وضعیت‌ها" },
  { value: "active", label: "جاری" },
  { value: "archived", label: "آرشیوشده" },
] as const;

export function SupervisorResearchDirectory() {
  const { currentUser } = useAuth();
  const [params, setParams] = useSearchParams();
  const [users, setUsers] = useState<SupervisorWorkspaceUser[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const query = params.get("q") ?? "";
  const status =
    statusFilters.find(({ value }) => value === params.get("state"))?.value ??
    "";
  const stage =
    researchStages.find(({ type }) => type === params.get("stage"))?.type ?? "";
  function setFilter(key: "q" | "state" | "stage", value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  }
  const load = useCallback(async () => {
    setUsers(null);
    setError(null);
    try {
      const workspace = await apiClient.get<{
        users: SupervisorWorkspaceUser[];
      }>("/scientific-supervisors/me/workspace");
      setUsers(workspace.users);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "دریافت پرونده‌ها ناموفق بود.",
      );
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  const needle = query.trim().toLocaleLowerCase("fa");
  const rows = (users ?? [])
    .flatMap((user) => user.cases.map((item) => ({ user, item })))
    .filter(
      ({ user, item }) =>
        (!status || (item.status === "ARCHIVED") === (status === "archived")) &&
        (!stage || currentResearchStage(item.stages)?.type === stage) &&
        `${item.title} ${item.code} ${item.subject} ${user.fullName}`
          .toLocaleLowerCase("fa")
          .includes(needle),
    )
    .map(({ user, item }) => {
      const archived = item.status === "ARCHIVED";
      const needsAction =
        item.canReview &&
        !archived &&
        (item.stages.some(({ status }) => status === "SUBMITTED") ||
          user.changeRequests.some(
            ({ researchCaseId, status }) =>
              researchCaseId === item.id && status === "PENDING",
          ));
      return {
        ...item,
        user,
        needsAction,
        priority: archived ? 2 : needsAction ? 0 : 1,
      };
    })
    .sort(
      (a, b) => a.priority - b.priority || a.title.localeCompare(b.title, "fa"),
    );
  return (
    <div className="maktab-research-list">
      <ResearchListHeader
        title="مسئله‌پژوهی‌ها"
        role={currentUser && getRoleLabel(currentUser.role)}
        actions={
          (users ?? []).some(
            (user) => user.stage === "INTERN" && user.canCreateResearch,
          ) && (
            <Link to="/projects/new" className="maktab-research-list__create">
              ایجاد پژوهش
            </Link>
          )
        }
      />
      <ResearchListControls
        search={query}
        stage={stage}
        onSearch={(value) => setFilter("q", value)}
        onStage={(value) => setFilter("stage", value)}
      >
        <label>
          <span>وضعیت پرونده</span>
          <select
            value={status}
            onChange={(event) => setFilter("state", event.target.value)}
          >
            {statusFilters.map(({ value, label }) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </ResearchListControls>
      {error ? (
        <ErrorState message={error} onRetry={() => void load()} />
      ) : !users ? (
        <LoadingState message="در حال بارگذاری پرونده‌ها…" />
      ) : rows.length === 0 ? (
        <EmptyState
          title="پرونده‌ای یافت نشد"
          description={
            query || status || stage
              ? "جست‌وجو یا فیلترها را تغییر دهید."
              : undefined
          }
        />
      ) : (
        <ResearchListTable
          items={rows}
          label="فهرست مسئله‌پژوهی‌ها"
          href={(item) =>
            `/projects/${encodeURIComponent(item.id)}?researcherId=${encodeURIComponent(item.user.id)}`
          }
          meta={({ user, needsAction }) => (
            <span className="maktab-research-list__meta">
              {user.fullName}
              {needsAction && (
                <span className="maktab-research-list__pending">
                  نیازمند اقدام شما
                </span>
              )}
            </span>
          )}
        />
      )}
    </div>
  );
}
