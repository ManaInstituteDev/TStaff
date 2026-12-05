import type { ProvincialPersonActivity } from "@tstaff/contracts";
import { Card } from "../../shared/ui/Card.js";

const admissionLabels: Record<string, string> = {
  APPLICANT_SUPERVISOR_ALLOCATED: "مدیر علمی تخصیص یافت",
  APPLICANT_SUBMITTED_FOR_REVIEW: "پرونده وارد بررسی علمی شد",
  APPLICANT_APPROVED_AND_ACCOUNT_CREATED: "پرونده تأیید و حساب ایجاد شد",
  APPLICANT_REJECTED_AND_ARCHIVED: "پرونده رد و بایگانی شد",
  APPLICANT_REOPEN_REQUESTED: "درخواست بازگشایی ثبت شد",
};

export const provincialFollowUpStatus: Record<string, string> = {
  PENDING: "در انتظار رسیدگی",
  APPROVED: "تأییدشده",
  REJECTED: "ردشده",
  SUBMITTED: "در انتظار بررسی مدیر علمی",
  REVISION_REQUESTED: "در انتظار اصلاح کارورز",
  REVIEW_REQUIRED: "نیازمند بازبینی",
};

const stageLabels: Record<string, string> = {
  SOURCES: "منابع", EXPLANATION: "تبیین", PRESCRIPTION: "تجویز", SCENARIO: "سناریو",
};

const stageStatus: Record<string, string> = {
  PENDING: "در انتظار شروع", IN_PROGRESS: "در حال انجام", SUBMITTED: "ارسال‌شده",
  REVIEW_REQUIRED: "نیازمند بازبینی", APPROVED: "تأییدشده", REVISION_REQUESTED: "نیازمند اصلاح",
};

const researchEvents: Record<string, string> = {
  RESEARCH_CASE_CREATED: "پرونده پژوهش ایجاد شد",
  STAGE_SUBMITTED: "مرحله برای بررسی ارسال شد",
  SOURCES_SUBMITTED: "منابع برای بررسی ارسال شد",
  STAGE_REVIEW_DECIDED: "نتیجهٔ بررسی مرحله ثبت شد",
  STAGE_ROLLED_BACK: "مرحله بازگشایی شد",
  CHANGE_REQUESTED: "درخواست بازگشایی ثبت شد",
  CHANGE_REQUEST_DECIDED: "نتیجهٔ درخواست بازگشایی ثبت شد",
  SCENARIO_REVIEWED: "نتیجهٔ بررسی سناریو ثبت شد",
};

function formatDate(value: string) {
  return new Date(value).toLocaleString("fa-IR");
}

export function ApplicantActivity({
  activity,
}: {
  activity: ProvincialPersonActivity;
}) {
  const events = activity.admission.filter(
    ({ action }) => admissionLabels[action],
  );
  const activeCases = activity.research.filter(
    ({ status }) => status !== "COMPLETED" && status !== "ARCHIVED",
  );
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Card variant="default" title="مدیر علمی منتسب">
        <p className="text-sm">{activity.supervisorName ?? "تعیین نشده"}</p>
      </Card>
      <Card variant="default" title="موارد پیگیری و درخواست‌ها">
        {activity.requests?.length ? (
          <ul className="divide-y divide-[var(--line)]">
            {activity.requests.map(({ id, title, status, createdAt }) => (
              <li key={id} className="space-y-1 py-2 text-sm">
                <p>{title}</p>
                <p className="text-xs text-[var(--muted)]">{provincialFollowUpStatus[status] ?? status} · {formatDate(createdAt)}</p>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-[var(--muted)]">درخواستی ثبت نشده است.</p>}
      </Card>
      <Card variant="default" title="فعالیت پذیرش">
        {events.length ? (
          <ul className="divide-y divide-[var(--line)]">
            {events.map(({ action, occurredAt }, index) => (
              <li
                key={`${action}-${occurredAt}-${index}`}
                className="flex flex-wrap justify-between gap-2 py-2 text-sm text-[var(--ink)]"
              >
                <span>{admissionLabels[action]}</span>
                <time
                  className="text-xs text-[var(--muted)]"
                  dateTime={occurredAt}
                >
                  {formatDate(occurredAt)}
                </time>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-[var(--muted)]">
            پس از ثبت پرونده، فعالیتی ثبت نشده است.
          </p>
        )}
      </Card>
      <Card variant="default" title="حساب و پژوهش">
        {activity.account ? (
          <div className="space-y-3 text-sm text-[var(--ink)]">
            <p>
              {activity.account.stage === "INTERN" ? "کارورز" : "کارآموز"} ·{" "}
              {activity.account.isActive ? "فعال" : "غیرفعال"}
            </p>
            <p>
              <strong>{activeCases.length.toLocaleString("fa-IR")}</strong>{" "}
              پژوهش فعال از{" "}
              <strong>
                {activity.research.length.toLocaleString("fa-IR")}
              </strong>{" "}
              پژوهش
            </p>
            {activity.research.length > 0 && (
              <ul className="divide-y divide-[var(--line)]">
                {activity.research.map(({ id, title, stages, history, updatedAt }) => (
                  <li
                    key={id}
                    className="flex flex-wrap justify-between gap-2 py-2"
                  >
                    <span>{title}</span>
                    <time
                      className="text-xs text-[var(--muted)]"
                      dateTime={updatedAt}
                    >
                      {formatDate(updatedAt)}
                    </time>
                    {stages?.length ? (
                      <ul className="w-full space-y-1 text-xs text-[var(--muted)]">
                        {stages.map(({ stageType, status }) => (
                          <li key={stageType}>{stageLabels[stageType] ?? stageType} · {stageStatus[status] ?? status}</li>
                        ))}
                      </ul>
                    ) : null}
                    {history?.some(({ action }) => researchEvents[action]) && (
                      <details className="w-full text-xs">
                        <summary className="cursor-pointer">تاریخچهٔ پژوهش</summary>
                        <ul className="mt-2 space-y-1">
                          {history.filter(({ action }) => researchEvents[action]).map(({ action, occurredAt }, index) => (
                            <li key={`${action}-${occurredAt}-${index}`}>{researchEvents[action]} · {formatDate(occurredAt)}</li>
                          ))}
                        </ul>
                      </details>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : (
          <p className="text-sm text-[var(--muted)]">
            حساب کاربری پس از تأیید علمی ایجاد می‌شود.
          </p>
        )}
      </Card>
    </div>
  );
}
