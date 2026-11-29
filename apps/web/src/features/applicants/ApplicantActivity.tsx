import type { ProvincialPersonActivity } from "@tstaff/contracts";
import { Card } from "../../shared/ui/Card.js";

const admissionLabels: Record<string, string> = {
  APPLICANT_SUPERVISOR_ALLOCATED: "مدیر علمی تخصیص یافت",
  APPLICANT_SUBMITTED_FOR_REVIEW: "پرونده وارد بررسی علمی شد",
  APPLICANT_APPROVED_AND_ACCOUNT_CREATED: "پرونده تأیید و حساب ایجاد شد",
  APPLICANT_REJECTED_AND_ARCHIVED: "پرونده رد و بایگانی شد",
  APPLICANT_REOPEN_REQUESTED: "درخواست بازگشایی ثبت شد",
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
                {activity.research.map(({ id, title, updatedAt }) => (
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
