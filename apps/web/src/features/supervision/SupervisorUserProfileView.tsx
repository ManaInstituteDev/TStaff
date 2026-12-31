import { RecordedAt } from "../../shared/ui/RecordedAt.js";
import { formatJalaliDate } from "../../shared/jalali.js";
import {
  auditActionLabelFa,
  auditEntityLabelFa,
} from "../../shared/labels-fa.js";
import React, { useCallback, useEffect, useState } from "react";
import {
  Clock,
  FolderGit2,
  History,
  Lock,
  Plus,
  UserRound,
} from "../../shared/icons/index.js";
import { Link, useLocation, useParams, useSearchParams } from "react-router-dom";
import type {
  ResearchChangeRequestDto,

  StageType,
  SupervisorTraineeProfile,
  SupervisorWorkspaceUser,
  ProvincialPersonActivity,
} from "@tstaff/contracts";
import { getResearcherScoreLevel, RESEARCHER_SCORE_LEVELS } from "@tstaff/contracts";
import { orderSupervisorCases } from "./supervisor-user-profile.utils";
import { ApiError, apiClient } from "../../shared/api-client.js";
import { resolveWorkspaceProfileId } from "./profile-address.js";
import { ResearchProfileStats } from "./ResearchProfileStats.js";
import { ApprenticeEvaluationProcessCard } from "./ApprenticeEvaluationProcessCard.js";
import { ResearchStageProgress } from "../research/ResearchStageProgress.js";
import { Badge } from "../../shared/ui/Badge.js";
import { Button } from "../../shared/ui/Button.js";
import { Card } from "../../shared/ui/Card.js";
import { PageHeader } from "../../shared/ui/PageHeader.js";
import { provincialFollowUpStatus } from "../applicants/ApplicantActivity.js";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "../../shared/ui/StateFeedback.js";
import { useConfirm } from "../../shared/ui/ConfirmDialog.js";

type Notice = (
  type: "success" | "error" | "info" | "warning",
  title: string,
  message?: string,
) => void;

const STAGE_LABELS: Record<StageType, string> = {
  SOURCES: "مصاحبه",
  EXPLANATION: "تبیین مسئله",
  PRESCRIPTION: "تجویز راهکار",
  SCENARIO: "سناریونویسی",
};

const ACTION_LABELS: Record<string, string> = {
  STAGE_ROLLED_BACK: "بازگشت مرحله و علامت‌گذاری بازبینی",
  CHANGE_REQUEST_CREATED: "ثبت درخواست بازگشایی مرحله تأییدشده",
  CHANGE_REQUEST_APPROVED:
    "تأیید بازگشایی مرحله و انتقال به REVISION_REQUESTED",
  CHANGE_REQUEST_REJECTED: "رد درخواست بازگشایی مرحله",
  REVIEW_DECISION_RECORDED: "ثبت تصمیم بررسی علمی",
  SCENARIO_DECISION_RECORDED: "ثبت تصمیم بررسی سناریو",
  SUPERVISOR_ASSIGNED: "انتساب مدیر علمی به کاربر/پژوهش",
  SUPERVISOR_REVOKED: "لغو انتساب مدیر علمی",
  USER_PROMOTED_INTERN: "ارتقای کارآموز به کارورز",
  USER_PROMOTED_ACTIVIST: "ارتقای پژوهشگر به کنشگر",
  USER_SUSPENDED: "تعلیق حساب کاربری",
  USER_REACTIVATED: "فعال‌سازی مجدد حساب کاربری",
  RESEARCHER_SCORE_RECORDED: "ثبت یا ویرایش نمره پژوهشگر",
};

function paginateItems<T>(items: T[], requestedPage: number, pageSize: number) {
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
  const page = Math.min(Math.max(1, Math.floor(requestedPage) || 1), totalPages);
  const start = (page - 1) * pageSize;
  return { page, totalPages, items: items.slice(start, start + pageSize) };
}

const ProfilePagination: React.FC<{
  page: number;
  totalPages: number;
  onChange: (page: number) => void;
}> = ({ page, totalPages, onChange }) =>
  totalPages > 1 ? (
    <nav className="flex flex-wrap items-center justify-center gap-2 pt-2" aria-label="صفحه‌بندی">
      {Array.from({ length: totalPages }, (_, index) => index + 1).map((number) => (
        <button
          key={number}
          type="button"
          aria-current={page === number ? "page" : undefined}
          onClick={() => onChange(number)}
          className={`grid h-9 min-w-9 place-items-center rounded-xl border px-2 text-sm font-semibold ${page === number ? "border-[#087674] bg-[#087674] text-white" : "border-[#087674]/20 bg-white text-[#162F48]"}`}
        >
          {number.toLocaleString("fa-IR")}
        </button>
      ))}
    </nav>
  ) : null;

export const SupervisorUserProfileView: React.FC<{
  onNotify: Notice;
  tracking?: boolean;
  provincial?: { profile: SupervisorTraineeProfile; activity: ProvincialPersonActivity; embedded: boolean };
}> = ({
  onNotify,
  tracking = false,
  provincial,
}) => {
  const { userId } = useParams();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigationState =
    location.state && typeof location.state === "object"
      ? (location.state as { returnTo?: unknown })
      : null;
  const dashboardReturn =
    typeof navigationState?.returnTo === "string" &&
    (provincial
      ? /^\/province\/metrics(?:\?|$)/.test(navigationState.returnTo)
      : navigationState.returnTo.startsWith("/supervision/dashboard"))
      ? navigationState.returnTo
      : null;
  const confirm = useConfirm();
  const [loadedProfile, setProfile] = useState<SupervisorTraineeProfile | null>(null);
  const profile = provincial?.profile ?? loadedProfile;
  const peoplePath = tracking
    ? `/tracking/users?tab=${profile?.stage === "APPRENTICE" ? "apprentices" : "researchers"}`
    : "/supervision/users";
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [evalFeedback, setEvalFeedback] = useState("");
  const [evalScore, setEvalScore] = useState("");
  const [researcherScoreInput, setResearcherScoreInput] = useState("");
  const [changeReasons, setChangeReasons] = useState<Record<string, string>>(
    {},
  );
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const orderedCases = orderSupervisorCases(profile?.cases ?? []);
  const casePageData = paginateItems(
    orderedCases,
    Number(searchParams.get("casesPage") ?? 1),
    4,
  );
  const orderedHistory = [...(profile?.history ?? [])].sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt),
  );
  const currentResearcherScoreLevel = profile?.researcherScore == null
    ? null
    : getResearcherScoreLevel(profile.researcherScore);
  const historyPageData = paginateItems(
    orderedHistory,
    Number(searchParams.get("historyPage") ?? 1),
    4,
  );
  const changePage = (key: "casesPage" | "historyPage", page: number) => {
    const next = new URLSearchParams(searchParams);
    if (page === 1) next.delete(key);
    else next.set(key, String(page));
    setSearchParams(next);
  };

  const load = useCallback(async () => {
    if (!userId || provincial) return;
    setLoading(true);
    setLoadError(null);
    try {
      const profileId = userId.startsWith("~")
        ? resolveWorkspaceProfileId(userId, (await apiClient.get<{ users: SupervisorWorkspaceUser[] }>("/scientific-supervisors/me/workspace")).users)
        : userId;
      if (!profileId) throw new Error("پژوهشگر در فهرست کاربران قابل دسترسی یافت نشد.");
      const data = await apiClient.get<SupervisorTraineeProfile>(
        `/scientific-supervisors/me/trainees/${encodeURIComponent(profileId)}`,
      );
      setProfile(data);
      setResearcherScoreInput(data.researcherScore == null ? "" : String(data.researcherScore));
    } catch (error) {
      const msg =
        error instanceof Error
          ? error.message
          : "دریافت اطلاعات پژوهشگر ناموفق بود.";
      setProfile(null);
      setLoadError(msg);
    } finally {
      setLoading(false);
    }
  }, [provincial, userId]);

  useEffect(() => {
    void load();
  }, [load]);

  const saveResearcherScore = async () => {
    if (!profile || profile.stage !== "INTERN" || !profile.canCreateResearch || tracking || provincial) return;
    const score = Number(researcherScoreInput);
    if (!researcherScoreInput.trim() || !Number.isFinite(score) || score < 0 || score > 20) {
      onNotify("warning", "نمره نامعتبر است", "نمره باید بین ۰ تا ۲۰ باشد.");
      return;
    }
    const confirmed = await confirm({
      title: "ثبت نمره پژوهشگر",
      message: `آیا از ثبت نمره ${score.toLocaleString("fa-IR")} برای «${profile.fullName}» مطمئن هستید؟`,
    });
    if (!confirmed) return;
    setBusyKey("researcher-score");
    try {
      await apiClient.post(`/scientific-supervisors/me/trainees/${encodeURIComponent(profile.id)}/score`, { score });
      onNotify("success", "نمره پژوهشگر ثبت شد", `سطح ${RESEARCHER_SCORE_LEVELS.findIndex((level) => level.key === getResearcherScoreLevel(score)) + 1}`);
      await load();
    } catch (error) {
      onNotify("error", "ثبت نمره انجام نشد", error instanceof Error ? error.message : undefined);
    } finally { setBusyKey(null); }
  };

  const promoteToActivist = async () => {
    if (!profile || profile.stage !== "INTERN" || profile.isActivist || provincial || !profile.canCreateResearch) return;
    const confirmed = await confirm({
      title: "ارتقا به کنشگر",
      message: `آیا از ارتقای «${profile.fullName}» به کنشگر و فعال‌سازی پنل کنشگری او مطمئن هستید؟`,
    });
    if (!confirmed) return;
    setBusyKey("promote-activist");
    try {
      await apiClient.post(`/users/${encodeURIComponent(profile.id)}/promote-activist`, {});
      onNotify(
        "success",
        "ارتقا به کنشگر انجام شد",
        `حساب «${profile.fullName}» اکنون علاوه بر پژوهشگر، دسترسی پنل کنشگر را نیز دارد.`,
      );
      await load();
    } catch (error) {
      onNotify(
        "error",
        "ارتقا به کنشگر انجام نشد",
        error instanceof Error ? error.message : undefined,
      );
    } finally {
      setBusyKey(null);
    }
  };

  const decideEvaluation = async (
    decision: "APPROVED" | "REVISION_REQUIRED",
  ) => {
    if (provincial || !profile?.pendingStudyEvaluationId) return;
    const confirmed = await confirm({
      title: decision === "APPROVED" ? "تأیید ارزیابی و ارتقا به کارورز" : "درخواست مطالعه مجدد",
      message:
        decision === "APPROVED"
          ? `آیا از تأیید ارزیابی «${profile.fullName}» و ارتقای او به کارورز مطمئن هستید؟`
          : `آیا از ثبت درخواست مطالعه مجدد برای «${profile.fullName}» مطمئن هستید؟`,
      variant: decision === "REVISION_REQUIRED" ? "danger" : "default",
    });
    if (!confirmed) return;
    setBusyKey("evaluation");
    try {
      await apiClient.post(
        `/users/study-evaluations/${profile.pendingStudyEvaluationId}/decide`,
        {
          decision,
          ...(evalScore.trim() ? { score: Number(evalScore) } : {}),
          feedback:
            evalFeedback.trim() ||
            (decision === "APPROVED"
              ? "تسلط بر شیوه‌نامه‌ها تایید شد و ارتقا به سطح کارورز انجام گرفت."
              : "مطالعه مجدد منابع الزامی درخواست شد."),
        },
      );
      onNotify(
        decision === "APPROVED" ? "success" : "warning",
        decision === "APPROVED"
          ? "ارتقا به کارورز ثبت شد"
          : "درخواست مطالعه مجدد ثبت شد",
      );
      setEvalFeedback("");
      setEvalScore("");
      await load();
    } catch (error) {
      onNotify(
        "error",
        "ثبت تصمیم ارزیابی انجام نشد",
        error instanceof Error ? error.message : undefined,
      );
    } finally {
      setBusyKey(null);
    }
  };

  const decideChangeRequest = async (
    req: ResearchChangeRequestDto,
    decision: "APPROVED" | "REJECTED",
  ) => {
    const targetCase = profile?.cases.find((c) => c.id === req.researchCaseId);
    if (provincial || !targetCase) return;
    const reasonText = (changeReasons[req.id] ?? "").trim();
    if (reasonText.length < 5) {
      onNotify(
        "warning",
        "ثبت توضیح بررسی الزامی است",
        "حداقل ۵ کاراکتر دلیل برای تأیید یا رد درخواست بنویسید.",
      );
      return;
    }
    const confirmed = await confirm({
      title: decision === "APPROVED" ? "تأیید درخواست بازگشایی مرحله" : "رد درخواست بازگشایی مرحله",
      message:
        decision === "APPROVED"
          ? `آیا از تأیید بازگشایی مرحله برای پرونده «${targetCase.title}» مطمئن هستید؟ مراحل وابسته به وضعیت نیازمند بازبینی می‌روند.`
          : `آیا از رد درخواست بازگشایی مرحله برای پرونده «${targetCase.title}» مطمئن هستید؟`,
      variant: decision === "REJECTED" ? "danger" : "default",
    });
    if (!confirmed) return;
    setBusyKey(req.id);
    try {
      await apiClient.post(
        `/research-cases/${encodeURIComponent(req.researchCaseId)}/change-requests/${encodeURIComponent(req.id)}/decide`,
        {
          decision,
          reason: reasonText,
          expectedVersion: req.version,
          caseVersion: targetCase.version,
        },
      );
      onNotify(
        decision === "APPROVED" ? "success" : "info",
        decision === "APPROVED"
          ? "بازگشایی مرحله تأیید شد"
          : "درخواست بازگشایی رد شد",
        decision === "APPROVED"
          ? "مراحل وابسته مطابق قاعده D-05 به وضعیت نیازمند بازبینی رفتند."
          : undefined,
      );
      setChangeReasons((prev) => ({ ...prev, [req.id]: "" }));
      await load();
    } catch (error) {
      if (
        error instanceof ApiError &&
        (error.problem.status === 409 ||
          error.problem.code === "STALE_REVISION")
      ) {
        onNotify(
          "warning",
          "تضاد هم‌زمان (نسخهٔ قدیمی)",
          "این درخواست یا نسخه پژوهش پیش‌تر توسط مدیر علمی دیگر تصمیم‌گیری شده است. فهرست به‌روزرسانی می‌شود.",
        );
        await load();
      } else {
        onNotify(
          "error",
          "ثبت تصمیم درخواست بازگشایی انجام نشد",
          error instanceof Error ? error.message : undefined,
        );
      }
    } finally {
      setBusyKey(null);
    }
  };

  if (loading && !provincial)
    return <LoadingState message="در حال بارگذاری پروفایل کاربر..." />;
  if (loadError || !profile) {
    return (
      <div className="space-y-4">
        <PageHeader
          title="پروفایل پژوهشگر"
          breadcrumbs={[
            {
              label: dashboardReturn ? "کارنما" : "پژوهشگران",
              to: dashboardReturn ?? peoplePath,
            },
            { label: "جزئیات" },
          ]}
        />
        <ErrorState
          message={loadError ?? "کاربر در محدوده دسترسی شما یافت نشد."}
          onRetry={() => void load()}
        />
      </div>
    );
  }

  const showResearcherScore = profile.stage === "INTERN" &&
    (profile.researcherScore != null || (!provincial && profile.canCreateResearch));
  const canEditResearcherScore = !tracking && !provincial && profile.canCreateResearch;

  return (
    <div className="flex flex-col gap-6">
      {!provincial?.embedded && <PageHeader
        title={profile.fullName}
        subtitle={`${profile.stage === "INTERN" ? "کارورز پژوهشگر" : "کارآموز"} · ${profile.phoneNumber}`}
        breadcrumbs={[
          {
            label: dashboardReturn ? "کارنما" : provincial || tracking ? "کاربران" : "پژوهشگران",
            to: dashboardReturn ?? (provincial
              ? `/admissions?tab=${profile.stage === "INTERN" ? "researchers" : "apprentices"}`
              : peoplePath),
          },
          { label: profile.fullName },
        ]}
      />}

          <Card variant="default">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-base font-bold text-[#162F48]">
                <UserRound className="h-5 w-5 text-[#087674]" />
                اطلاعات کاربری
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <Badge
                  variant={profile.stage === "INTERN" ? "info" : "neutral"}
                  size="sm"
                >
                  {profile.stage === "INTERN" ? "کارورز" : "کارآموز"}
                </Badge>
                {profile.isActivist && (
                  <Badge variant="success" size="sm">
                    کنشگر
                  </Badge>
                )}
                {!provincial &&
                  profile.stage === "INTERN" &&
                  profile.canCreateResearch &&
                  !profile.isActivist && (
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      loading={busyKey === "promote-activist"}
                      disabled={busyKey !== null}
                      onClick={() => void promoteToActivist()}
                    >
                      ارتقا به کنشگر
                    </Button>
                  )}
                {profile.pendingCount > 0 && (
                  <Badge variant="danger" dot size="sm">
                    {profile.pendingCount} مورد نیازمند اقدام
                  </Badge>
                )}
              </div>
            </div>

            <div className={`grid items-start gap-4 ${showResearcherScore ? "min-[1050px]:grid-cols-[minmax(0,1fr)_13rem]" : ""}`}>
            {!provincial && !profile.canCreateResearch ? (
              <div className="flex items-start gap-3 rounded-xl border border-[#087674]/20 bg-[#EAF3FA]/70 p-4 text-xs leading-6 text-[#162F48]">
                <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[#087674]" />
                <div>
                  شما صرفاً به پژوهش(های) منتسب‌شده دسترسی دارید و اطلاعات کامل
                  پروفایل هویتی برای این نوع انتساب نمایش داده نمی‌شود.
                </div>
              </div>
            ) : (
              <dl className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
                <div className="rounded-xl bg-[#EAF3FA]/55 p-3">
                  <dt className="text-xs text-[#496479]">کد ملی</dt>
                  <dd className="mt-1 font-mono font-semibold text-[#162F48]">
                    {profile.nationalId || "ثبت نشده"}
                  </dd>
                </div>
                <div className="rounded-xl bg-[#EAF3FA]/55 p-3">
                  <dt className="text-xs text-[#496479]">سن (عدد صحیح)</dt>
                  <dd className="mt-1 font-semibold text-[#162F48]">
                    {profile.age ? `${profile.age} سال` : "ثبت نشده"}
                  </dd>
                </div>
                <div className="rounded-xl bg-[#EAF3FA]/55 p-3">
                  <dt className="text-xs text-[#496479]">استان</dt>
                  <dd className="mt-1 font-semibold text-[#162F48]">
                    {profile.provinceName || "ثبت نشده"}
                  </dd>
                </div>
                <div className="rounded-xl bg-[#EAF3FA]/55 p-3">
                  <dt className="text-xs text-[#496479]">شهر</dt>
                  <dd className="mt-1 font-semibold text-[#162F48]">{profile.city ?? "ثبت نشده"}</dd>
                </div>
                <div className="rounded-xl bg-[#EAF3FA]/55 p-3">
                  <dt className="text-xs text-[#496479]">شماره همراه</dt>
                  <dd
                    dir="ltr"
                    className="mt-1 text-right font-mono font-semibold text-[#162F48]"
                  >
                    {profile.phoneNumber}
                  </dd>
                </div>
                <div className="rounded-xl bg-[#EAF3FA]/55 p-3 sm:col-span-2">
                  <dt className="text-xs text-[#496479]">تحصیلات و رشته</dt>
                  <dd className="mt-1 font-semibold text-[#162F48]">
                    {[
                      profile.accountDetails?.education || profile.education,
                      profile.fieldOfStudy,
                    ]
                      .filter(Boolean)
                      .join(" · ") || "ثبت نشده"}
                  </dd>
                </div>
                {provincial && (
                  <div className="rounded-xl bg-[#EAF3FA]/55 p-3">
                    <dt className="text-xs text-[#496479]">مدیر علمی منتسب</dt>
                    <dd className="mt-1 font-semibold text-[#162F48]">{provincial.activity.supervisorName ?? "تعیین نشده"}</dd>
                  </div>
                )}
                {[
                    ["نام", profile.accountDetails?.firstName],
                    ["نام خانوادگی", profile.accountDetails?.lastName],
                    ["کد ملی خوداظهاری", profile.accountDetails?.reportedNationalId],
                    ["تاریخ تولد", formatJalaliDate(profile.accountDetails?.birthDate)],
                    ["محل تولد", profile.accountDetails?.birthPlace],
                    [
                      "جنسیت",
                      { FEMALE: "زن", MALE: "مرد", OTHER: "سایر", "": "" }[
                        profile.accountDetails?.gender ?? ""
                      ],
                    ],
                    [
                      "وضعیت تأهل",
                      { SINGLE: "مجرد", MARRIED: "متأهل", OTHER: "سایر", "": "" }[
                        profile.accountDetails?.maritalStatus ?? ""
                      ],
                    ],
                    ["تعداد فرزندان", profile.accountDetails?.childrenCount],
                    ["تلفن ثابت", profile.accountDetails?.landline],
                    ["نشانی", profile.accountDetails?.address],
                    ["سوابق", profile.accountDetails?.experience],
                    ["مهارت‌ها", profile.accountDetails?.skills],
                ].filter(([, value]) => !provincial || value != null).map(([label, value]) => (
                    <div key={label} className="rounded-xl bg-[#EAF3FA]/55 p-3">
                      <dt className="text-xs text-[#496479]">{label}</dt>
                      <dd className="mt-1 whitespace-pre-wrap break-words font-semibold text-[#162F48]">
                        {value === "" || value == null ? "ثبت نشده" : value}
                      </dd>
                    </div>
                  ))}
              </dl>
            )}
        {showResearcherScore && <section className="w-full max-w-[18rem] rounded-xl border border-[var(--line)] bg-[var(--surface-muted)] p-3" aria-labelledby="researcher-score-heading">
          <h3 id="researcher-score-heading" className="mb-2 text-sm font-bold">نمره‌دهی پژوهشگر</h3>
          <div className="grid gap-2">
            <p className="text-xs text-[var(--muted)]">نمره فعلی: <strong className="text-[var(--ink)]">{profile.researcherScore == null ? "ثبت نشده" : `${profile.researcherScore} از ۲۰ · ${RESEARCHER_SCORE_LEVELS.find((level) => level.key === currentResearcherScoreLevel)?.label}`}</strong></p>
            {canEditResearcherScore && <>
              <label className="block text-xs font-semibold">نمره از ۰ تا ۲۰
                <input type="number" min="0" max="20" step="0.1" inputMode="decimal" value={researcherScoreInput} onChange={(event) => setResearcherScoreInput(event.target.value)} className="mt-1 min-h-11 w-full rounded-xl border border-[var(--line)] bg-white px-2 py-1 text-base sm:min-h-9 sm:text-sm" />
              </label>
              <Button type="button" size="sm" loading={busyKey === "researcher-score"} disabled={busyKey !== null} onClick={() => void saveResearcherScore()}>ثبت نمره</Button>
            </>}
          </div>
        </section>}
            </div>
          </Card>
      <ResearchProfileStats cases={profile.cases} />

      {/* 2. Pending Actions Section */}
      {provincial?.activity.requests?.length ? (
        <section className="space-y-3" aria-label="درخواست‌ها و موارد نیازمند رسیدگی">
          {provincial.activity.requests.map(({ id, title, status, createdAt }) => (
            <Card key={id} variant="elevated" className="space-y-2 border-[#087674]/20">
              <h3 className="text-sm font-bold text-[#162F48]">{title}</h3>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Badge variant={status === "APPROVED" ? "success" : status === "REJECTED" ? "danger" : "warning"} size="sm">
                  {provincialFollowUpStatus[status] ?? status}
                </Badge>
                <RecordedAt value={createdAt} />
              </div>
            </Card>
          ))}
        </section>
      ) : null}
      {!provincial && (profile.pendingStudyEvaluationId ||
        profile.changeRequests.length > 0) && (
        <section
          className="space-y-3"
          aria-label="درخواست‌ها و موارد نیازمند رسیدگی"
        >
          {profile.pendingStudyEvaluationId && (
            <ApprenticeEvaluationProcessCard
              evaluation={
                profile.pendingStudyEvaluation ?? {
                  id: profile.pendingStudyEvaluationId,
                  createdAt: new Date().toISOString(),
                }
              }
              apprenticeName={profile.fullName}
              busy={busyKey === "evaluation"}
              evalScore={evalScore}
              evalFeedback={evalFeedback}
              onEvalScoreChange={setEvalScore}
              onEvalFeedbackChange={setEvalFeedback}
              onDecide={decideEvaluation}
              onRefresh={load}
              onNotify={onNotify}
            />
          )}

          {profile.changeRequests.map((req) => {
            const targetCase = profile.cases.find(
              (c) => c.id === req.researchCaseId,
            );
            const canDecideChange =
              req.status === "PENDING" && targetCase?.canReview === true;
            return (
              <Card
                key={req.id}
                variant="default"
                className={
                  req.status === "PENDING"
                    ? "border-[#B43A31]/40 space-y-3"
                    : "space-y-2"
                }
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="neutral" size="sm">
                        درخواست بازگشایی مرحله
                      </Badge>
                      <Badge variant="info" size="sm">
                        {STAGE_LABELS[req.targetStage]}
                      </Badge>
                      <Badge
                        variant={
                          req.status === "PENDING"
                            ? "danger"
                            : req.status === "APPROVED"
                              ? "success"
                              : "neutral"
                        }
                        size="sm"
                      >
                        {req.status === "PENDING"
                          ? "در انتظار بررسی"
                          : req.status === "APPROVED"
                            ? "تأییدشده"
                            : "ردشده"}
                      </Badge>
                    </div>
                    <p className="mt-2 text-sm font-semibold text-[#162F48]">
                      پرونده:{" "}
                      {targetCase
                        ? `${targetCase.code} · ${targetCase.title}`
                        : req.researchCaseId}
                    </p>
                    <p className="mt-1 text-xs leading-6 text-[#496479]">
                      دلیل پژوهشگر: {req.reason}
                    </p>
                    {req.decisionReason && (
                      <p className="mt-1 text-xs font-medium text-[#087674]">
                        پاسخ مدیر علمی: {req.decisionReason}
                      </p>
                    )}
                  </div>
                  <span className="text-[11px] text-[#496479]">
                    <RecordedAt value={req.createdAt} />
                  </span>
                </div>

                {canDecideChange && (
                  <div className="space-y-2 border-t border-[#087674]/10 pt-3">
                    <input
                      type="text"
                      value={changeReasons[req.id] ?? ""}
                      onChange={(e) =>
                        setChangeReasons((prev) => ({
                          ...prev,
                          [req.id]: e.target.value,
                        }))
                      }
                      placeholder="توضیح تصمیم (حداقل ۵ کاراکتر؛ مثلاً دلیل بازگشت یا رد درخواست)..."
                      className="w-full rounded-xl border border-[#087674]/20 bg-[#FFFFFF] px-3 py-2 text-xs text-[#162F48]"
                    />
                    <div className="flex flex-wrap justify-end gap-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        loading={busyKey === req.id}
                        onClick={() =>
                          void decideChangeRequest(req, "REJECTED")
                        }
                      >
                        رد درخواست
                      </Button>
                      <Button
                        variant="primary"
                        size="sm"
                        loading={busyKey === req.id}
                        onClick={() =>
                          void decideChangeRequest(req, "APPROVED")
                        }
                      >
                        تأیید و بازگشایی مرحله
                      </Button>
                    </div>
                  </div>
                )}
              </Card>
            );
          })}
        </section>
      )}

      {/* 3. Authorized Research Cases */}
      <section className="space-y-3" aria-label="مسئله‌پژوهی">
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-base font-bold text-[#162F48]">
            <FolderGit2 className="h-5 w-5 text-[#087674]" />
            مسئله‌پژوهی ({profile.cases.length})
          </h2>
          {!provincial && profile.canCreateResearch && profile.stage === "INTERN" && (
            <Link
              to={`/projects/new?researcherId=${encodeURIComponent(profile.id)}`}
              aria-label="ایجاد پرونده پژوهش جدید"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#087674] text-white transition hover:bg-[#07595E] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#087674]"
            >
              <Plus className="h-5 w-5" aria-hidden="true" />
            </Link>
          )}
        </div>

        {profile.cases.length === 0 ? (
          <EmptyState
            title="پرونده پژوهشی ثبت نشده است"
            description={
              profile.stage === "APPRENTICE"
                ? "پژوهش‌ها پس از ارتقای کارآموز به سطح کارورز ایجاد می‌شوند."
                : undefined
            }
          />
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {casePageData.items.map((c) => (
              <Link
                key={c.id}
                to={`/projects/${encodeURIComponent(c.id)}?${provincial ? "applicantId" : "researcherId"}=${encodeURIComponent(profile.id)}`}
                className="block rounded-2xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--forest)]"
              >
                <Card variant="default" className="h-full transition hover:border-[var(--forest)]">
                  <div className="flex items-center justify-between gap-2">
                    <ResearchStageProgress stages={c.stages} className="w-20" />
                    {!provincial && <span className="text-xs text-[#496479]">{c.canReview ? "اختیار بررسی" : "فقط مشاهده"}</span>}
                  </div>
                  <h3 className="mt-2 break-words text-base font-bold text-[#162F48]">{c.title}</h3>
                  <p className="mt-1 break-words text-xs text-[#496479]">موضوع: {c.subject}</p>
                </Card>
              </Link>
            ))}
          </div>
        )}
        <ProfilePagination
          page={casePageData.page}
          totalPages={casePageData.totalPages}
          onChange={(page) => changePage("casesPage", page)}
        />
      </section>

      {/* 4. Combined Chronological History */}
      <section className="space-y-3" aria-label="تاریخچه مرتبط">
        <h2 className="flex items-center gap-2 text-base font-bold text-[#162F48]">
          <History className="h-5 w-5 text-[#087674]" />
          تاریخچه رخدادهای مرتبط ({profile.history?.length ?? 0})
        </h2>

        {!profile.history || profile.history.length === 0 ? (
          <Card
            variant="outlined"
            className="p-6 text-center text-xs text-[#496479]"
          >
            هنوز رخداد ممیزی برای نمایش ثبت نشده است.
          </Card>
        ) : (
          <Card variant="default" padding="none">
            <ul className="divide-y divide-[#087674]/10">
              {historyPageData.items.map((event) => (
                <li
                  key={event.id}
                  className="flex flex-col gap-1 px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-0.5">
                    <div className="font-semibold text-[#162F48]">
                      {ACTION_LABELS[event.action] ??
                        auditActionLabelFa(event.action)}
                    </div>
                    <div className="text-[#496479]">
                      {!provincial && <>اقدام‌کننده: {event.actorName || "سامانه"} · </>}
                      موجودیت:{" "}
                      {auditEntityLabelFa(event.aggregateType)}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 text-[11px] text-[#496479]">
                    <Clock className="h-3 w-3" />
                    <span>
                      {new Date(event.createdAt).toLocaleString("fa-IR")}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        )}
        <ProfilePagination
          page={historyPageData.page}
          totalPages={historyPageData.totalPages}
          onChange={(page) => changePage("historyPage", page)}
        />
      </section>
    </div>
  );
};
