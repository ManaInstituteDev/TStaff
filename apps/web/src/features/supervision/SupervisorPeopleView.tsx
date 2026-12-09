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
  { id: "admissions", label: "پذیرش علمی" },
  { id: "apprentices", label: "کارآموز" },
  { id: "researchers", label: "پژوهشگران" },
] as const;

export function SupervisorPeopleView({ onNotify, provincial = false, tracking = false }: {
  onNotify: Notice; provincial?: boolean; tracking?: boolean;
}) {
  const [params] = useSearchParams();
  const visibleTabs = tabs.filter(({ id }) => id !== "admissions" || provincial || tracking);
  const requestedTab = params.get("tab");
  const tab = visibleTabs.find(({ id }) => id === requestedTab)?.id
    ?? (provincial ? "admissions" : "researchers");
  const loadPeople = provincial ? loadProvincialPeople : undefined;
  const profilePath = provincial ? provincialProfilePath : undefined;
  const content =
    tab === "apprentices" ? (
      !provincial && params.get("view") === "evaluations" ? (
        <StudyEvaluationsView onNotify={onNotify} />
      ) : (
        <SupervisorWorkspaceView onNotify={onNotify} stageFilter="APPRENTICE"
          readOnly={provincial} loadPeople={loadPeople} profilePath={profilePath} />
      )
    ) : tab === "admissions" ? (
      <ApplicantsView onNotify={onNotify} compact />
    ) : (
      <SupervisorWorkspaceView onNotify={onNotify} stageFilter="INTERN"
        readOnly={provincial} loadPeople={loadPeople} profilePath={profilePath} />
    );

  return (
    <div className="space-y-3">
      <nav aria-label="گروه کاربران" className="flex flex-wrap gap-2">
        {visibleTabs.map(({ id, label }) => (
          <Link
            key={id}
            to={`${tracking ? "/tracking/users" : provincial ? "/admissions" : "/supervision/people"}?tab=${id}`}
            aria-current={tab === id ? "page" : undefined}
            className={`inline-flex min-h-11 max-w-full items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold sm:min-h-9 ${tab === id ? "bg-[var(--forest)] text-white" : "bg-[var(--surface)] text-[var(--ink)]"}`}
          >
            {label}
          </Link>
        ))}
      </nav>
      {content}
    </div>
  );
}
