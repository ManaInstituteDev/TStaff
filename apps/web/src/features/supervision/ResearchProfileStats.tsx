import { Archive, FolderOpen } from "../../shared/icons/index.js";
import type { ResearchCaseSnapshot } from "@tstaff/contracts";
import { Card } from "../../shared/ui/Card.js";

const number = new Intl.NumberFormat("fa-IR");

export function ResearchProfileStats({ cases }: { cases: ResearchCaseSnapshot[] }) {
  const currentCases = cases.filter(({ status }) => status !== "ARCHIVED");
  const stages = currentCases.flatMap((item) => item.stages);
  const approved = stages.filter(({ status }) => status === "APPROVED").length;
  const submitted = stages.filter(({ status }) => status === "SUBMITTED").length;
  const approvedEnd = stages.length ? (approved / stages.length) * 100 : 0;
  const submittedEnd = stages.length ? ((approved + submitted) / stages.length) * 100 : 0;
  const ring = `conic-gradient(#30785a 0 ${approvedEnd}%, #ac6e14 ${approvedEnd}% ${submittedEnd}%, var(--line) ${submittedEnd}% 100%)`;
  const stageCounts = [
    { label: "تأییدشده", count: approved, dot: "bg-[#30785a]" },
    { label: "در انتظار بررسی", count: submitted, dot: "bg-[#ac6e14]" },
    { label: "سایر مراحل", count: stages.length - approved - submitted, dot: "bg-[var(--line)]" },
  ];

  return (
    <Card variant="default" className="grid gap-5 md:grid-cols-2">
      <section aria-label="وضعیت پرونده‌ها">
        <h2 className="mb-3 font-bold">وضعیت پرونده‌ها</h2>
        <dl className="grid grid-cols-2 gap-2">
          {[
            { label: "جاری", count: currentCases.length, Icon: FolderOpen },
            { label: "آرشیوشده", count: cases.length - currentCases.length, Icon: Archive },
          ].map(({ label, count, Icon }) => (
            <div key={label} className="grid content-start gap-2 rounded-xl bg-[var(--surface-muted)] p-3">
              <Icon size={18} aria-hidden="true" className="text-[var(--forest)]" />
              <dt className="text-sm text-[var(--muted)]">{label}</dt>
              <dd className="text-2xl font-bold tabular-nums">{number.format(count)}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section aria-label="پیشرفت مراحل">
        <h2 className="mb-3 font-bold">پیشرفت مراحل</h2>
        <div className="flex flex-wrap items-center gap-4">
          <div className="grid size-24 shrink-0 place-items-center rounded-full p-2" style={{ background: ring }}>
            <div className="grid h-full w-full content-center rounded-full bg-white text-center">
              <strong className="text-xl tabular-nums">{number.format(stages.length)}</strong>
              <span className="text-xs text-[var(--muted)]">کل مراحل</span>
            </div>
          </div>
          <dl className="grid min-w-32 flex-1 gap-2 text-sm">
            {stageCounts.map(({ label, count, dot }) => (
              <div key={label} className="flex items-center justify-between gap-2">
                <dt className="flex items-center gap-2"><span aria-hidden="true" className={`size-2 shrink-0 rounded-full ${dot}`} />{label}</dt>
                <dd className="font-bold tabular-nums">{number.format(count)}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>
    </Card>
  );
}
