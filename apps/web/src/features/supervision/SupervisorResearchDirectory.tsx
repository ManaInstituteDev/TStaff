import { useCallback, useEffect, useRef, useState } from "react";
import { Search, X } from "../../shared/icons/index.js";
import { Link } from "react-router-dom";
import type { SupervisorWorkspaceUser } from "@tstaff/contracts";
import { apiClient } from "../../shared/api-client.js";
import { PageHeader } from "../../shared/ui/PageHeader.js";
import { EmptyState, ErrorState, LoadingState } from "../../shared/ui/StateFeedback.js";
import { PendingActionDot } from "./PendingActionDot.js";
import { ResearchStageProgress } from "../research/ResearchStageProgress.js";

const statusFilters = [
  { value: "all", label: "همه" },
  { value: "active", label: "جاری" },
  { value: "archived", label: "آرشیوشده" },
] as const;

export function SupervisorResearchDirectory() {
  const [users, setUsers] = useState<SupervisorWorkspaceUser[] | null>(null);
  const [error, setError] = useState(false);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [searchOpen, setSearchOpen] = useState(false);
  const searchButton = useRef<HTMLButtonElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (searchOpen) searchInput.current?.focus();
  }, [searchOpen]);
  function closeSearch() {
    setQuery("");
    setSearchOpen(false);
    searchButton.current?.focus();
  }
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
      && `${item.title} ${item.subject} ${user.fullName}`.toLocaleLowerCase("fa").includes(needle))
    .map(({ user, item }) => {
      const archived = item.status === "ARCHIVED";
      const needsAction = item.canReview && !archived && (
        item.stages.some(({ status }) => status === "SUBMITTED") ||
        user.changeRequests.some(({ researchCaseId, status }) => researchCaseId === item.id && status === "PENDING")
      );
      return { user, item, needsAction, priority: archived ? 2 : needsAction ? 0 : 1 };
    })
    .sort((a, b) => a.priority - b.priority || a.item.title.localeCompare(b.item.title, "fa"));
  return (
    <div className="space-y-4">
      <PageHeader title="مسئله‌پژوهی‌ها" actions={(users ?? []).some((user) => user.stage === "INTERN" && user.canCreateResearch) && (
        <Link to="/projects/new" className="rounded-xl bg-[var(--forest)] px-4 py-2 text-sm text-white">ایجاد پژوهش</Link>
      )} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div role="group" aria-label="وضعیت پرونده" className="flex flex-wrap gap-2">
          {statusFilters.map(({ value, label }) => (
            <button key={value} type="button" aria-pressed={status === value}
              onClick={() => setStatus(value)}
              className={`min-h-11 rounded-full border px-3 text-sm font-semibold ${status === value
                ? "border-[var(--forest)] bg-[var(--forest)] text-white"
                : "border-[var(--line)] bg-[var(--surface)] text-[var(--ink)]"}`}>
              {label}
            </button>
          ))}
        </div>
        <button ref={searchButton} type="button"
          aria-label={searchOpen ? "بستن جست‌وجو" : "باز کردن جست‌وجو"}
          aria-expanded={searchOpen} aria-controls="research-directory-search"
          onClick={() => searchOpen ? closeSearch() : setSearchOpen(true)}
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[var(--line)] bg-[var(--surface)] text-[var(--forest)]">
          {searchOpen ? <X size={19} aria-hidden="true" /> : <Search size={19} aria-hidden="true" />}
        </button>
      </div>
      <div id="research-directory-search" hidden={!searchOpen}>
        <input ref={searchInput} type="search" aria-label="جست‌وجوی پرونده"
          placeholder="عنوان یا نام پژوهشگر" value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.preventDefault();
              closeSearch();
            }
          }}
          className="w-full rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3 py-2.5 text-sm" />
      </div>
      {error ? <ErrorState message="دریافت پرونده‌ها ناموفق بود." onRetry={() => void load()} /> :
        !users ? <LoadingState message="در حال بارگذاری پرونده‌ها…" /> :
        rows.length === 0 ? <EmptyState title="پرونده‌ای یافت نشد" /> :
        <ul className="space-y-2">
          {rows.map(({ user, item, needsAction }) => (
              <li key={item.id}>
                <Link className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--line)] bg-[var(--surface)] p-4 hover:underline" to={`/projects/${encodeURIComponent(item.id)}?researcherId=${encodeURIComponent(user.id)}`}>
                  <span><strong className="flex items-center gap-2">{item.title}{needsAction && <PendingActionDot />}</strong><span className="block text-sm text-[var(--muted)]">{user.fullName}</span><ResearchStageProgress stages={item.stages} className="mt-2 w-20" /></span>
                  <span className="text-sm">{item.status === "ARCHIVED" ? "آرشیوشده" : item.status === "SUSPENDED" ? "تعلیق‌شده" : "جاری"}</span>
                </Link>
              </li>
          ))}
        </ul>}
    </div>
  );
}
