import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type { SupervisorWorkspaceUser } from "@tstaff/contracts";
import { apiClient } from "../../shared/api-client.js";
import { Card } from "../../shared/ui/Card.js";
import { PageHeader } from "../../shared/ui/PageHeader.js";
import { EmptyState, ErrorState, LoadingState } from "../../shared/ui/StateFeedback.js";
import { PendingActionDot } from "./PendingActionDot.js";

export function SupervisorResearchDirectory() {
  const [users, setUsers] = useState<SupervisorWorkspaceUser[] | null>(null);
  const [error, setError] = useState(false);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [sort, setSort] = useState("title");
  const load = useCallback(async () => {
    setError(false);
    try {
      const workspace = await apiClient.get<{ users: SupervisorWorkspaceUser[] }>("/scientific-supervisors/me/workspace");
      setUsers(workspace.users);
    } catch {
      setError(true);
    }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const needle = query.trim().toLocaleLowerCase("fa");
  const rows = (users ?? []).flatMap((user) => user.cases.map((item) => ({ user, item })))
    .filter(({ user, item }) => (status === "all" || (item.status === "ARCHIVED") === (status === "archived"))
      && `${item.title} ${item.subject} ${item.code} ${user.fullName}`.toLocaleLowerCase("fa").includes(needle))
    .sort((a, b) => sort === "owner" ? a.user.fullName.localeCompare(b.user.fullName, "fa") :
      sort === "code" ? a.item.code.localeCompare(b.item.code, "fa", { numeric: true }) :
        a.item.title.localeCompare(b.item.title, "fa"));
  const inputStyle = "min-w-0 rounded-xl border border-[var(--line)] bg-[var(--surface)] p-2 text-sm";
  return (
    <div className="space-y-4">
      <PageHeader title="مسئله‌پژوهی‌ها" />
      <Card variant="default" padding="sm" className="grid gap-2 sm:grid-cols-[2fr_1fr_1fr]">
        <input type="search" aria-label="جست‌وجوی پرونده" placeholder="عنوان، کد یا نام پژوهشگر" value={query} onChange={(event) => setQuery(event.target.value)} className={inputStyle} />
        <select aria-label="وضعیت پرونده" value={status} onChange={(event) => setStatus(event.target.value)} className={inputStyle}>
          <option value="all">همه پرونده‌ها</option><option value="active">جاری</option><option value="archived">آرشیوشده</option>
        </select>
        <select aria-label="مرتب‌سازی پرونده‌ها" value={sort} onChange={(event) => setSort(event.target.value)} className={inputStyle}>
          <option value="title">بر اساس عنوان</option><option value="owner">بر اساس پژوهشگر</option><option value="code">بر اساس کد</option>
        </select>
      </Card>
      {error ? <ErrorState message="دریافت پرونده‌ها ناموفق بود." onRetry={() => void load()} /> :
        !users ? <LoadingState message="در حال بارگذاری پرونده‌ها…" /> :
        rows.length === 0 ? <EmptyState title="پرونده‌ای یافت نشد" /> :
        <ul className="space-y-2">
          {rows.map(({ user, item }) => {
            const needsAction = item.canReview && item.status !== "ARCHIVED" && (
              item.stages.some(({ status }) => status === "SUBMITTED") ||
              user.changeRequests.some(({ researchCaseId, status }) => researchCaseId === item.id && status === "PENDING")
            );
            return (
              <li key={item.id}>
                <Link className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--line)] bg-[var(--surface)] p-4 hover:underline" to={`/projects/${encodeURIComponent(item.id)}?researcherId=${encodeURIComponent(user.id)}`}>
                  <span><strong className="flex items-center gap-2">{item.title}{needsAction && <PendingActionDot />}</strong><span className="text-sm text-[var(--muted)]">{user.fullName} · <bdi>{item.code}</bdi></span></span>
                  <span className="text-sm">{item.status === "ARCHIVED" ? "آرشیوشده" : item.status === "SUSPENDED" ? "تعلیق‌شده" : "جاری"}</span>
                </Link>
              </li>
            );
          })}
        </ul>}
    </div>
  );
}
