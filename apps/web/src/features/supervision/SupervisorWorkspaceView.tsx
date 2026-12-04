import React, { useCallback, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, FolderGit2, Search } from "lucide-react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import type { SupervisorWorkspaceUser } from "@tstaff/contracts";
import { apiClient } from "../../shared/api-client.js";
import { ActionList } from "../../shared/ui/ActionList.js";
import { Badge } from "../../shared/ui/Badge.js";
import { Button } from "../../shared/ui/Button.js";
import { Card } from "../../shared/ui/Card.js";
import { MetricStrip } from "../../shared/ui/MetricStrip.js";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "../../shared/ui/StateFeedback.js";
import { dashboardNumber } from "./scientific-dashboard.js";
import { ProfileAvatar } from "../auth/ProfileAvatar.js";
import { PendingActionDot } from "./PendingActionDot.js";

type Notice = (
  type: "success" | "error" | "info" | "warning",
  title: string,
  message?: string,
) => void;

function workspaceProfilePath(userId: string): string {
  return `/supervision/users/${encodeURIComponent(userId)}`;
}

export function WorkspaceUserCards({ users, mobileOnly = true }: {
  users: SupervisorWorkspaceUser[];
  mobileOnly?: boolean;
}) {
  return (
    <ul className={mobileOnly ? "space-y-3 min-[900px]:hidden" : "grid gap-3 sm:grid-cols-2"}>
      {users.map((user) => (
        <li key={user.id}>
          <Link
            to={workspaceProfilePath(user.id)}
            className="block rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-3.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--forest)]"
          >
            <div className="flex items-center gap-3">
              <span className="[&>span]:h-12 [&>span]:w-12 [&_svg]:h-6 [&_svg]:w-6">
                <ProfileAvatar large />
              </span>
              <div className="min-w-0 flex-1">
                <strong className="flex items-center gap-2 break-words text-sm"><span>{user.fullName}</span>{user.pendingCount > 0 && <PendingActionDot />}</strong>
                <p className="text-xs text-[var(--muted)]">
                  <bdi dir="ltr">{user.phoneNumber}</bdi>
                </p>
              </div>
              <ChevronLeft className="h-4 w-4 shrink-0 text-[var(--forest)]" aria-hidden="true" />
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}

const workspacePageSize = 10;

function WorkspacePagination({ page, total, onPageChange }: {
  page: number;
  total: number;
  onPageChange: (page: number) => void;
}) {
  const pages = [...new Set([1, page - 1, page, page + 1, total])]
    .filter((number) => number >= 1 && number <= total).sort((a, b) => a - b);
  const buttonClass = "inline-flex h-9 min-w-8 items-center justify-center rounded-full text-sm font-semibold disabled:opacity-40";
  return (
    <nav aria-label="صفحه‌بندی کارتابل افراد" className="flex flex-wrap items-center justify-center gap-1">
      <button type="button" aria-label="صفحهٔ قبل" disabled={page === 1} className={buttonClass} onClick={() => onPageChange(page - 1)}>
        <ChevronRight size={17} aria-hidden="true" />
      </button>
      {pages.map((number, index) => (
        <React.Fragment key={number}>
          {index > 0 && number - pages[index - 1]! > 1 && <span aria-hidden="true">…</span>}
          <button type="button" aria-label={`صفحهٔ ${dashboardNumber.format(number)}`} aria-current={page === number ? "page" : undefined}
            className={`${buttonClass} ${page === number ? "bg-[var(--forest)] text-white" : "bg-[var(--surface)] text-[var(--ink)]"}`}
            onClick={() => onPageChange(number)}>
            {dashboardNumber.format(number)}
          </button>
        </React.Fragment>
      ))}
      <button type="button" aria-label="صفحهٔ بعد" disabled={page === total} className={buttonClass} onClick={() => onPageChange(page + 1)}>
        <ChevronLeft size={17} aria-hidden="true" />
      </button>
    </nav>
  );
}

export function WorkspaceUsersTable({ users }: { users: SupervisorWorkspaceUser[] }) {
  const navigate = useNavigate();
  return (
    <div className="overflow-x-auto overscroll-x-contain" role="region" aria-label="جدول افراد" tabIndex={0}>
      <table className="w-full text-start text-sm">
        <thead className="text-xs text-[var(--muted)]">
          <tr>
            <th scope="col" className="p-3 text-start">
              نام و مشخصات
            </th>
            <th scope="col" className="p-3 text-start">
              مسئله‌پژوهی
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--line)]">
          {users.map((user) => {
            const profilePath = workspaceProfilePath(user.id);
            const activeCases = user.cases.filter(({ status }) =>
              status !== "ARCHIVED" && status !== "SUSPENDED" && status !== "COMPLETED",
            );
            return (
              <tr
                key={user.id}
                className="cursor-pointer hover:bg-[var(--surface-muted)] focus-within:bg-[var(--surface-muted)]"
                onClick={(event) => {
                  if (event.defaultPrevented || (event.target instanceof Element && event.target.closest("a"))) return;
                  void navigate(profilePath);
                }}
              >
                <th scope="row" className="p-3 text-start">
                  <Link to={profilePath} className="inline-flex items-center gap-2 font-bold hover:underline">
                    {user.fullName}
                    {user.pendingCount > 0 && <PendingActionDot />}
                  </Link>
                  <bdi className="block text-xs font-normal text-[var(--muted)]">
                    {user.phoneNumber}
                  </bdi>
                  {!user.canCreateResearch && (
                    <Badge variant="neutral" size="sm">
                      فقط انتساب پژوهش
                    </Badge>
                  )}
                </th>
                <td className="p-3">
                  {activeCases.length > 0 ? (
                    <ul className="flex flex-wrap gap-1.5">
                      {activeCases.map((project) => (
                        <li key={project.id}>
                          <Link
                            to={`/projects/${encodeURIComponent(project.id)}?researcherId=${encodeURIComponent(user.id)}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-[var(--line)] px-2 py-1 text-xs text-[var(--forest)] hover:underline"
                          >
                            <FolderGit2
                              className="h-3 w-3"
                              aria-hidden="true"
                            />
                            {project.code} · {project.title}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <span className="text-xs text-[var(--muted)]">پژوهش فعالی ندارد</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export const SupervisorWorkspaceView: React.FC<{
  onNotify: Notice;
  stageFilter?: "INTERN" | "APPRENTICE";
}> = ({ onNotify, stageFilter }) => {
  const [users, setUsers] = useState<SupervisorWorkspaceUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();

  const q = searchParams.get("q") ?? "";
  const pendingOnly = searchParams.get("pending") === "1";

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const response = await apiClient.get<{
        users: SupervisorWorkspaceUser[];
        total: number;
      }>("/scientific-supervisors/me/workspace");
      setUsers(response.users);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "دریافت کارتابل مدیر علمی ناموفق بود.";
      setUsers([]);
      setLoadError(message);
      onNotify("error", "کارتابل بارگذاری نشد", message);
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    void load();
  }, [load]);

  const setFilterQuery = (nextQ: string, nextPendingOnly: boolean) => {
    const next = new URLSearchParams(searchParams);
    if (!stageFilter) next.delete("page");
    if (nextQ.trim()) next.set("q", nextQ);
    else next.delete("q");
    if (nextPendingOnly) next.set("pending", "1");
    else next.delete("pending");
    setSearchParams(next, { replace: true });
  };

  const scopedUsers = stageFilter
    ? users.filter((user) => user.stage === stageFilter)
    : users;
  const pendingUsers = scopedUsers.filter((user) => user.pendingCount > 0);
  const needle = q.trim().toLowerCase();
  const filtered = (pendingOnly ? pendingUsers : scopedUsers).filter((user) => {
    if (!needle) return true;
    const searchable =
      `${user.fullName} ${user.phoneNumber} ${user.cases.map((project) => `${project.title} ${project.code}`).join(" ")}`.toLowerCase();
    return searchable.includes(needle);
  });
  const title =
    stageFilter === "APPRENTICE"
      ? "کارآموزان"
      : stageFilter === "INTERN"
        ? "پژوهشگران"
        : "کارتابل افراد";
  const showResults = !loading && !loadError && filtered.length > 0;
  const pageCount = Math.max(1, Math.ceil(filtered.length / workspacePageSize));
  const requestedPage = Number(searchParams.get("page"));
  const page = Number.isSafeInteger(requestedPage) ? Math.min(pageCount, Math.max(1, requestedPage)) : 1;
  const pageUsers = filtered.slice((page - 1) * workspacePageSize, page * workspacePageSize);

  return (
    <div className="space-y-3">
      {!stageFilter && !loading && !loadError && (
        <div className="atlas-grid">
          <ActionList
            title="افراد نیازمند اقدام"
            empty="همه درخواست‌های کارتابل شما رسیدگی شده‌اند."
            items={pendingUsers.slice(0, 5).map((u) => ({
              to: "/supervision/users/" + encodeURIComponent(u.id),
              title: u.fullName,
              detail: u.pendingCount.toLocaleString("fa-IR") + " درخواست",
            }))}
          />
          <MetricStrip
            label="خلاصه کارتابل"
            items={[
              { label: "افراد تحت هدایت", value: scopedUsers.length },
              {
                label: "نیازمند اقدام",
                value: pendingUsers.length,
                tone: "warning",
              },
            ]}
          />
        </div>
      )}
      <Card variant="default" padding="sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className={`text-lg font-bold ${stageFilter ? "max-[899px]:sr-only" : "max-[899px]:basis-full"}`}>{title}</h1>
          <div className="relative flex-1 max-[899px]:basis-full">
            <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#536E84]" />
            <input
              type="search"
              aria-label="جست‌وجوی فرد یا پرونده"
              placeholder={
                stageFilter
                  ? "نام، شماره همراه یا عنوان و کد پژوهش"
                  : "جست‌وجو بر اساس نام، شماره همراه یا عنوان/کد پژوهش..."
              }
              value={q}
              onChange={(e) => setFilterQuery(e.target.value, pendingOnly)}
              className="w-full rounded-xl border border-[#087674]/20 bg-[#FFFFFF] py-2.5 pr-9 pl-3 text-sm text-[#162F48] placeholder:text-[#536E84] focus:border-[#087674] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              aria-pressed={!pendingOnly}
              onClick={() => setFilterQuery(q, false)}
              className={`rounded-xl px-3 py-2 text-xs font-semibold transition ${
                !pendingOnly
                  ? `bg-[var(--forest)] text-white ${stageFilter ? "max-[899px]:bg-[#087674]" : ""}`
                  : "border border-[#087674]/20 bg-[#EAF3FA]/60 text-[#162F48]"
              }`}
            >
              همهٔ افراد ({dashboardNumber.format(scopedUsers.length)})
            </button>
            <button
              type="button"
              aria-pressed={pendingOnly}
              onClick={() => setFilterQuery(q, true)}
              className={`rounded-xl px-3 py-2 text-xs font-semibold transition ${
                pendingOnly
                  ? `bg-[#B43A31] text-white ${stageFilter ? "max-[899px]:bg-[#087674]" : ""}`
                  : stageFilter
                    ? "border border-[#087674]/15 bg-[#EAF3FA]/60 text-[#496479] min-[900px]:border-[#B43A31]/35 min-[900px]:bg-[#B43A31]/10 min-[900px]:text-[#B83B2B]"
                    : "border border-[#B43A31]/35 bg-[#B43A31]/10 text-[#B83B2B]"
              }`}
            >
              نیازمند اقدام ({dashboardNumber.format(pendingUsers.length)})
            </button>
          </div>
        </div>
        <div className={`mt-3 border-t border-[var(--line)] pt-1 ${showResults ? (stageFilter ? "hidden min-[900px]:block" : "hidden") : ""}`}>
          {loading ? (
            <LoadingState message="در حال بارگذاری کارتابل پژوهشگران..." />
          ) : loadError ? (
            <ErrorState message={loadError} onRetry={() => void load()} />
          ) : filtered.length === 0 ? (
            <EmptyState
              title="کاربری با این مشخصات یافت نشد"
              description={
                scopedUsers.length === 0
                  ? "هنوز کارآموز یا پژوهشگری به شما منتسب نشده است."
                  : "فیلتر جست‌وجو یا وضعیت را تغییر دهید."
              }
              action={
                q || pendingOnly ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setFilterQuery("", false)}
                  >
                    پاک‌کردن فیلترها
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <WorkspaceUsersTable users={filtered} />
          )}
        </div>
      </Card>
      {stageFilter && showResults && <WorkspaceUserCards users={filtered} />}
      {!stageFilter && showResults && (
        <>
          <WorkspaceUserCards users={pageUsers} mobileOnly={false} />
          {pageCount > 1 && <WorkspacePagination page={page} total={pageCount} onPageChange={(nextPage) => {
            const next = new URLSearchParams(searchParams);
            if (nextPage === 1) next.delete("page");
            else next.set("page", String(nextPage));
            setSearchParams(next);
          }} />}
        </>
      )}
    </div>
  );
};
