import type { ReactNode } from "react";
import { apiClient } from "../../shared/api-client.js";
import type { ResourceItem } from "../../shared/types.js";
import { Button } from "../../shared/ui/Button.js";
import { RecordedAt } from "../../shared/ui/RecordedAt.js";

export function ResourceReadOnlyStep({ resource, step, onDownloadError }: {
  resource: ResourceItem;
  step: 1 | 2 | 3 | 4;
  onDownloadError: () => void;
}) {
  const { organization, interview } = resource;
  const report = interview?.hasReport ? interview.latestReport : null;
  let fields: [string, ReactNode][];
  if (step === 1) {
    fields = [
      ["نام و نام خانوادگی", resource.title], ["سن", resource.personAge],
      ["سمت / شغل", resource.position], ["استان", resource.province],
      ["شهرستان", resource.county], ["شماره تلفن", resource.contactInfo],
      ["توضیحات فرد", resource.description],
    ];
  } else if (step === 2) {
    fields = organization ? [
      ["نام مجموعه", organization.name], ["مقطع / دوره", organization.educationLevel],
      ["نوع مجموعه", organization.organizationType], ["توضیحات مجموعه", organization.description],
    ] : [];
  } else if (step === 3) {
    fields = interview ? [
      ["نام مصاحبه‌شونده", interview.intervieweeName], ["سن", interview.intervieweeAge],
      ["تاریخ و ساعت", interview.conductedAt && <RecordedAt value={interview.conductedAt} />],
      ["مدت (دقیقه)", interview.durationMinutes], ["شیوه", interview.mode],
      ["محل", interview.location], ["یادداشت", interview.notes],
    ] : [];
  } else {
    fields = report ? [
      ["عنوان گزارش", report.title],
      ["تاریخ و ساعت ثبت", report.createdAt && <RecordedAt value={report.createdAt} />],
    ] : [];
  }
  if (!fields.length) return <p className="text-sm text-[var(--muted)]">اطلاعاتی برای این بخش ثبت نشده است.</p>;
  return (
    <div className="space-y-3 rounded-2xl bg-[#EAF3FA]/60 p-4">
      <dl className="grid gap-3 text-sm sm:grid-cols-2">
        {fields.map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs text-[#496479]">{label}</dt>
            <dd className="break-words whitespace-pre-wrap font-semibold text-[#162F48]">{value === "" || value == null ? "ثبت نشده" : value}</dd>
          </div>
        ))}
      </dl>
      {step === 4 && report?.storedObjectId && (
        <Button type="button" variant="secondary" size="sm" onClick={() => {
          void apiClient.download(`/files/${report.storedObjectId}/download`, report.title).catch(onDownloadError);
        }}>دریافت گزارش مکتوب</Button>
      )}
    </div>
  );
}
