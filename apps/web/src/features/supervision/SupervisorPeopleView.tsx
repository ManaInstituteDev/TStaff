import { Link, useSearchParams } from "react-router-dom";
import { ApplicantsView } from "../applicants/ApplicantsView.js";
import { StudyEvaluationsView } from "./StudyEvaluationsView.js";
import { SupervisorWorkspaceView } from "./SupervisorWorkspaceView.js";
import { loadProvincialPeople, provincialProfilePath } from "./provincial-workspace.js";

type Notice = (
  type: "success" | "error" | "info" | "warning",
  title: string,
  message?: string,
) => void;
const tabs = [
  { id: "researchers", label: "پژوهشگران" },
  { id: "apprentices", label: "کارآموزان" },
  { id: "admissions", label: "پذیرش علمی" },
] as const;

export function SupervisorPeopleView({ onNotify, provincial = false }: { onNotify: Notice; provincial?: boolean }) {
  const [params] = useSearchParams();
  const tab = params.get("tab") ?? (provincial ? "admissions" : "researchers");
  const content =
    tab === "apprentices" ? (
      !provincial && params.get("view") === "evaluations" ? (
        <StudyEvaluationsView onNotify={onNotify} />
      ) : (
        <SupervisorWorkspaceView onNotify={onNotify} stageFilter="APPRENTICE"
          readOnly={provincial} loadPeople={provincial ? loadProvincialPeople : undefined}
          profilePath={provincial ? provincialProfilePath : undefined} />
      )
    ) : tab === "admissions" ? (
      <ApplicantsView onNotify={onNotify} compact />
    ) : (
      <SupervisorWorkspaceView onNotify={onNotify} stageFilter="INTERN"
        readOnly={provincial} loadPeople={provincial ? loadProvincialPeople : undefined}
        profilePath={provincial ? provincialProfilePath : undefined} />
    );

  return (
    <div className="space-y-3">
      <nav aria-label="گروه افراد" className="flex flex-wrap gap-2">
        {tabs.map(({ id, label }) => (
          <Link
            key={id}
            to={`${provincial ? "/admissions" : "/supervision/people"}?tab=${id}`}
            aria-current={tab === id ? "page" : undefined}
            className={`rounded-full px-4 py-2 text-sm font-semibold ${tab === id ? "bg-[var(--forest)] text-white" : "bg-[var(--surface)] text-[var(--ink)]"}`}
          >
            {label}
          </Link>
        ))}
      </nav>
      {content}
    </div>
  );
}
