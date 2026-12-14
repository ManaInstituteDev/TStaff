import React, { useCallback, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, FolderGit2, Search } from "../../shared/icons/index.js";
import { Link, useNavigate } from "react-router-dom";
import { useDirectoryParams } from "../../shared/useDirectoryParams.js";
import { getResearcherScoreLevel, RESEARCHER_SCORE_LEVELS, type SupervisorWorkspaceUser } from "@tstaff/contracts";
import { apiClient } from "../../shared/api-client.js";
import { Badge } from "../../shared/ui/Badge.js";
import { Button } from "../../shared/ui/Button.js";
import { Card } from "../../shared/ui/Card.js";
import { ResponsiveDisclosure } from "../../shared/ui/ResponsiveDisclosure.js";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "../../shared/ui/StateFeedback.js";
import { dashboardNumber } from "./scientific-dashboard.js";
import { ProfileAvatar } from "../auth/ProfileAvatar.js";
import { UserCredentialsButton } from "../auth/UserCredentialsButton.js";
import { PendingActionDot } from "./PendingActionDot.js";
import { ResearchStageProgress } from "../research/ResearchStageProgress.js";
import { sortWorkspacePeople, type WorkspaceSortField } from "./workspace-people-sort.js";
import { peopleProvince } from "./province-people-stats.js";
import { workspaceProfilePath } from "./profile-address.js";

type Notice = (
  type: "success" | "error" | "info" | "warning",
  title: string,
  message?: string,
) => void;

export type WorkspaceListPerson = Pick<SupervisorWorkspaceUser, "id" | "fullName" | "phoneNumber" | "stage" | "pendingCount" | "oldestPendingAt" | "city" | "provinceName" | "avatarUrl" | "scientificSupervisorName" | "apprenticeshipStartedAt" | "apprenticeshipScore" | "researcherScore"> & {
  provinceId?: SupervisorWorkspaceUser["provinceId"];
  canCreateResearch?: boolean;
  cases: Array<Pick<SupervisorWorkspaceUser["cases"][number], "id" | "title" | "status"> & {
    stages?: Array<{ stageType: string; status: string }>;
  }>;
};

const apprenticeshipDate = new Intl.DateTimeFormat("fa-IR", { dateStyle: "medium", timeZone: "Asia/Tehran" });

function startDate(value?: string | null) {
  if (!value) return "-";
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? <time dateTime={value}>{apprenticeshipDate.format(date)}</time> : "-";
}

function grade(value?: number | null) {
  return value == null ? "-" : dashboardNumber.format(value);
}

function researcherGrade(value?: number | null) {
  if (value == null) return "-";
  const level = getResearcherScoreLevel(value);
  const index = RESEARCHER_SCORE_LEVELS.findIndex((item) => item.key === level);
  return `${dashboardNumber.format(value)} · سطح ${dashboardNumber.format(index + 1)}`;
}

function location(person: WorkspaceListPerson) {
  return [person.provinceName, person.city || "شهر ثبت نشده"].filter(Boolean).join(" · ");
}

export function WorkspaceUserCards({ users, mobileOnly = true, directory = users, profilePath = workspaceProfilePath }: {
  users: WorkspaceListPerson[];
  directory?: WorkspaceListPerson[];
  mobileOnly?: boolean;
  profilePath?: typeof workspaceProfilePath;
}) {
  return (
    <ul className={mobileOnly ? "space-y-3 min-[900px]:hidden" : "grid gap-3 sm:grid-cols-2"}>
      {users.map((user) => (
        <li key={user.id}>
          <Link
            to={profilePath(user.id, user.fullName, directory)}
            className="block rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-3.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--forest)]"
          >
            <div className="flex items-center gap-3">
              <span className="[&>span]:h-12 [&>span]:w-12 [&_.animated-icon]:h-7 [&_.animated-icon]:w-7">
                <ProfileAvatar src={user.avatarUrl ?? null} large />
              </span>
              <div className="min-w-0 flex-1">
                <strong className="flex items-center gap-2 break-words text-sm"><span>{user.fullName}</span>{user.pendingCount > 0 && <PendingActionDot />}</strong>
                <p className="text-xs text-[var(--muted)]">{location(user)}</p>
                {user.stage === "APPRENTICE" && (
                  <dl className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-[var(--muted)]">
                    <div className="flex gap-1"><dt>تاریخ شروع کارآموزی</dt><dd>{startDate(user.apprenticeshipStartedAt)}</dd></div>
                    <div className="flex gap-1"><dt>نمره کارآموزی</dt><dd>{grade(user.apprenticeshipScore)}</dd></div>
                  </dl>
                )}
                <p className="mt-1 text-xs text-[var(--muted)]">مدیر علمی منتسب · <strong className="break-words text-[var(--ink)]">{user.scientificSupervisorName ?? "تعیین نشده"}</strong></p>
                {user.stage === "INTERN" && <p className="mt-1 text-xs text-[var(--muted)]">نمره پژوهشگر: <strong className="text-[var(--ink)]">{researcherGrade(user.researcherScore)}</strong></p>}
              </div>
              <ChevronLeft className="h-4 w-4 shrink-0 text-[var(--forest)]" aria-hidden="true" />
            </div>
          </Link>
          <div className="mt-2 flex justify-end">
            <UserCredentialsButton
              userId={user.id}
              userName={user.fullName}
              targetRoles={[user.stage]}
            />
          </div>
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
    <nav aria-label="صفحه‌بندی کارتابل کاربران" className="flex flex-wrap items-center justify-center gap-1">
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

export function WorkspaceUsersTable({ users, profilePath = workspaceProfilePath, readOnly = false, stageFilter, directory = users }: {
  users: WorkspaceListPerson[];
  profilePath?: typeof workspaceProfilePath;
  directory?: WorkspaceListPerson[];
  readOnly?: boolean;
  stageFilter?: "APPRENTICE" | "INTERN" | undefined;
}) {
  const navigate = useNavigate();
  const apprentices = stageFilter === "APPRENTICE";
  const researchers = stageFilter === "INTERN";
  function projects(user: WorkspaceListPerson, personPath: string) {
    if (apprentices) return startDate(user.apprenticeshipStartedAt);
    const activeCases = user.cases.filter(({ status }) =>
      status !== "ARCHIVED" && status !== "SUSPENDED" && status !== "COMPLETED",
    );
    if (activeCases.length === 0) {
      return <span className="text-xs text-[var(--muted)]">پژوهش فعالی ندارد</span>;
    }
    return (
      <ul className="flex flex-wrap gap-1.5">
        {activeCases.map((project) => (
          <li key={project.id} className="min-w-0 max-w-full">
            <Link
              to={readOnly ? personPath : `/projects/${encodeURIComponent(project.id)}?researcherId=${encodeURIComponent(user.id)}`}
              className="inline-flex max-w-full flex-wrap items-center gap-1 rounded-lg border border-[var(--line)] px-2 py-1 text-xs text-[var(--forest)] hover:underline max-sm:min-h-11"
            >
              <FolderGit2 className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span className="min-w-0 break-words">{project.title}</span>
              <ResearchStageProgress stages={project.stages} className="w-20 shrink-0" />
            </Link>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <>
    <ul className="grid gap-2 min-[900px]:hidden">
      {users.map((user) => {
        const personPath = profilePath(user.id, user.fullName, directory);
        return (
          <li key={user.id}>
            <ResponsiveDisclosure
              title={user.fullName}
              subtitle={location(user)}
              status={user.pendingCount > 0 ? <PendingActionDot /> : undefined}
            >
              {!readOnly && !user.canCreateResearch && <Badge variant="neutral" size="sm">فقط انتساب پژوهش</Badge>}
              <dl className="grid gap-2 text-sm">
                <div>
                  <dt className="text-xs text-[var(--muted)]">مدیر علمی منتسب</dt>
                  <dd className="break-words">{user.scientificSupervisorName ?? "تعیین نشده"}</dd>
                </div>
                <div>
                  <dt className="text-xs text-[var(--muted)]">{apprentices ? "تاریخ شروع کارآموزی" : "مسئله‌پژوهی"}</dt>
                  <dd>{projects(user, personPath)}</dd>
                </div>
                {apprentices && <div><dt className="text-xs text-[var(--muted)]">نمره کارآموزی</dt><dd>{grade(user.apprenticeshipScore)}</dd></div>}
                {researchers && <div><dt className="text-xs text-[var(--muted)]">نمره پژوهشگر · از ۲۰</dt><dd>{researcherGrade(user.researcherScore)}</dd></div>}
              </dl>
              <Link to={personPath} className="flex min-h-11 items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--surface-muted)] px-3 text-sm font-semibold text-[var(--forest)]">مشاهدهٔ پرونده</Link>
            </ResponsiveDisclosure>
          </li>
        );
      })}
    </ul>
    <div className="hidden overflow-x-auto overscroll-x-contain min-[900px]:block" role="region" aria-label="جدول کاربران" tabIndex={0}>
      <table className="w-full text-start text-sm">
        <thead className="text-xs text-[var(--muted)]">
          <tr>
            <th scope="col" className="p-3 text-start">
              نام و مشخصات
            </th>
            <th scope="col" className="p-3 text-start">مدیر علمی منتسب</th>
            <th scope="col" className="p-3 text-start">
              {apprentices ? "تاریخ شروع کارآموزی" : "مسئله‌پژوهی"}
            </th>
            {apprentices && <th scope="col" className="p-3 text-start">نمره کارآموزی</th>}
            {researchers && <th scope="col" className="p-3 text-start">نمره پژوهشگر · از ۲۰</th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--line)]">
          {users.map((user) => {
            const personPath = profilePath(user.id, user.fullName, directory);
            return (
              <tr
                key={user.id}
                className="cursor-pointer hover:bg-[var(--surface-muted)] focus-within:bg-[var(--surface-muted)]"
                onClick={(event) => {
                  if (event.defaultPrevented || (event.target instanceof Element && event.target.closest("a, button"))) return;
                  void navigate(personPath);
                }}
              >
                <th scope="row" className="p-3 text-start">
                  <Link to={personPath} className="inline-flex items-center gap-2 font-bold hover:underline">
                    <ProfileAvatar src={user.avatarUrl ?? null} />
                    {user.fullName}
                    {user.pendingCount > 0 && <PendingActionDot />}
                  </Link>
                  <p className="text-xs font-normal text-[var(--muted)]">{location(user)}</p>
                  {!readOnly && !user.canCreateResearch && (
                    <Badge variant="neutral" size="sm">
                      فقط انتساب پژوهش
                    </Badge>
                  )}
                  <div className="mt-1.5">
                    <UserCredentialsButton
                      userId={user.id}
                      userName={user.fullName}
                      targetRoles={[user.stage]}
                    />
                  </div>
                </th>
                <td className="break-words p-3">{user.scientificSupervisorName ?? "تعیین نشده"}</td>
                <td className="p-3">{projects(user, personPath)}</td>
                {apprentices && <td className="p-3">{grade(user.apprenticeshipScore)}</td>}
                {researchers && <td className="p-3"><span className="font-semibold">{researcherGrade(user.researcherScore)}</span></td>}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
    </>
  );
}

export const SupervisorWorkspaceView: React.FC<{
  onNotify: Notice;
  stageFilter?: "INTERN" | "APPRENTICE";
  readOnly?: boolean;
  loadPeople?: () => Promise<WorkspaceListPerson[]>;
  provinceId?: string;
  profilePath?: typeof workspaceProfilePath;
}> = ({ onNotify, stageFilter, readOnly = false, loadPeople, profilePath, provinceId }) => {
  const [users, setUsers] = useState<WorkspaceListPerson[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchParams, setSearchParams] = useDirectoryParams();

  const q = searchParams.get("q") ?? "";
  const pendingOnly = searchParams.get("pending") === "1";
  const sortOptions: Array<readonly [WorkspaceSortField, string]> = [
    ["name", "نام"],
    ["supervisor", "مدیر علمی منتسب"],
    ["pending", "تعداد اقدام‌های باز"],
    ...(stageFilter === "APPRENTICE"
      ? [["started", "تاریخ شروع کارآموزی"], ["apprenticeshipScore", "نمرهٔ کارآموزی"]] as const
      : [["research", "عنوان پژوهش"], ["researcherScore", "نمرهٔ پژوهشگر"]] as const),
  ];
  const sortField = sortOptions.find(([field]) => field === searchParams.get("sort"))?.[0];
  const descending = searchParams.get("order") === "desc";

  function setSort(field: string, order: string) {
    const next = new URLSearchParams(searchParams);
    next.delete("page");
    if (field) next.set("sort", field);
    else next.delete("sort");
    if (field && order === "desc") next.set("order", "desc");
    else next.delete("order");
    setSearchParams(next, { replace: true });
  }

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const people = loadPeople ? await loadPeople() : (await apiClient.get<{
        users: SupervisorWorkspaceUser[];
        total: number;
      }>("/scientific-supervisors/me/workspace")).users;
      setUsers(people);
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
  }, [loadPeople, onNotify]);

  useEffect(() => {
    void load();
  }, [load]);

  const setFilterQuery = (nextQ: string, nextPendingOnly: boolean) => {
    const next = new URLSearchParams(searchParams);
    if (!stageFilter || readOnly) next.delete("page");
    if (nextQ.trim()) next.set("q", nextQ);
    else next.delete("q");
    if (nextPendingOnly) next.set("pending", "1");
    else next.delete("pending");
    setSearchParams(next, { replace: true });
  };

  const scopedUsers = users.filter((user) =>
    (!stageFilter || user.stage === stageFilter) && (!provinceId || peopleProvince(user) === provinceId));
  const pendingUsers = scopedUsers.filter((user) => user.pendingCount > 0);
  const needle = q.trim().toLowerCase();
  const filtered = sortWorkspacePeople((pendingOnly ? pendingUsers : scopedUsers).filter((user) => {
    if (!needle) return true;
    const searchable =
      `${user.fullName} ${user.phoneNumber} ${user.cases.map((project) => project.title).join(" ")}`.toLowerCase();
    return searchable.includes(needle);
  }), sortField, descending);
  const showResults = !loading && !loadError && filtered.length > 0;
  const pageSize = readOnly ? 5 : workspacePageSize;
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const requestedPage = Number(searchParams.get("page"));
  const page = Number.isSafeInteger(requestedPage) ? Math.min(pageCount, Math.max(1, requestedPage)) : 1;
  const pageUsers = filtered.slice((page - 1) * pageSize, page * pageSize);

  return (
    <div className="space-y-3">
      <Card variant="default" padding="sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className={stageFilter ? "text-lg font-bold max-[899px]:sr-only" : "sr-only"}>{stageFilter === "APPRENTICE" ? "کارآموزان" : stageFilter === "INTERN" ? "پژوهشگران" : "کارتابل کاربران"}</h1>
          <div className="relative flex-1 max-[899px]:basis-full">
            <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#536E84]" />
            <input
              type="search"
              aria-label="جست‌وجوی کاربر یا پرونده"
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

          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <label htmlFor="workspace-sort" className="text-xs font-semibold">مرتب‌سازی</label>
            <select id="workspace-sort" value={sortField ?? ""} onChange={(event) => setSort(event.target.value, descending ? "desc" : "asc")}
              className="min-h-11 max-w-full rounded-xl border border-[var(--line)] bg-white px-2 text-sm sm:min-h-9">
              <option value="">ترتیب پیش‌فرض</option>
              {sortOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
            {sortField && (
              <select aria-label="جهت مرتب‌سازی" value={descending ? "desc" : "asc"}
                onChange={(event) => setSort(sortField, event.target.value)}
                className="min-h-11 rounded-xl border border-[var(--line)] bg-white px-2 text-sm sm:min-h-9">
                <option value="asc">صعودی</option>
                <option value="desc">نزولی</option>
              </select>
            )}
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
              همهٔ کاربران ({dashboardNumber.format(scopedUsers.length)})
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
            <WorkspaceUsersTable directory={users} users={readOnly ? pageUsers : filtered} profilePath={profilePath} readOnly={readOnly} stageFilter={stageFilter} />
          )}
        </div>
      </Card>
      {stageFilter && showResults && <WorkspaceUserCards directory={users} users={readOnly ? pageUsers : filtered} profilePath={profilePath} />}
      {(!stageFilter || readOnly) && showResults && (
        <>
          {!stageFilter && <WorkspaceUserCards directory={users} users={pageUsers} mobileOnly={false} profilePath={profilePath} />}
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
