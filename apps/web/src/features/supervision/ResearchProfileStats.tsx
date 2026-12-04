import type { ResearchCaseSnapshot } from "@tstaff/contracts";
import { Card } from "../../shared/ui/Card.js";

export function ResearchProfileStats({ cases }: { cases: ResearchCaseSnapshot[] }) {
  const stages = cases.flatMap((item) => item.stages);
  const archived = cases.filter(({ status }) => status === "ARCHIVED").length;
  const groups = [
    { title: "وضعیت پرونده‌ها", total: cases.length, rows: [
      { label: "جاری", count: cases.length - archived },
      { label: "آرشیوشده", count: archived },
    ] },
    { title: "پیشرفت مراحل", total: stages.length, rows: [
      { label: "تأییدشده", count: stages.filter(({ status }) => status === "APPROVED").length },
      { label: "در انتظار بررسی", count: stages.filter(({ status }) => status === "SUBMITTED").length },
      { label: "سایر مراحل", count: stages.filter(({ status }) => status !== "APPROVED" && status !== "SUBMITTED").length },
    ] },
  ];
  return (
    <Card variant="default" className="grid gap-5 sm:grid-cols-2">
      {groups.map(({ title, rows, total }) => (
        <section key={title} aria-label={title} className="space-y-2">
          <h2 className="font-bold">{title}</h2>
          {rows.map(({ label, count }) => (
            <div key={label} className="space-y-1">
              <div className="flex justify-between gap-2 text-sm"><span>{label}</span><b>{count.toLocaleString("fa-IR")}</b></div>
              <div aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-[var(--line)]">
                <div className="h-full rounded-full bg-[#087674]" style={{ width: `${total ? (100 * count) / total : 0}%` }} />
              </div>
            </div>
          ))}
        </section>
      ))}
    </Card>
  );
}
