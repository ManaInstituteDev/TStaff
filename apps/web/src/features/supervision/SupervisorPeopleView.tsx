import { Link, useSearchParams } from "react-router-dom";
import { ApplicantsView } from "../applicants/ApplicantsView.js";
import { StudyEvaluationsView } from "./StudyEvaluationsView.js";
import { SupervisorWorkspaceView } from "./SupervisorWorkspaceView.js";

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

export function SupervisorPeopleView({ onNotify }: { onNotify: Notice }) {
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") ?? "researchers";
  const content =
    tab === "apprentices" ? (
      params.get("view") === "evaluations" ? (
        <StudyEvaluationsView onNotify={onNotify} />
      ) : (
        <SupervisorWorkspaceView onNotify={onNotify} stageFilter="APPRENTICE" />
      )
    ) : tab === "admissions" ? (
      <ApplicantsView onNotify={onNotify} />
    ) : (
      <SupervisorWorkspaceView onNotify={onNotify} stageFilter="INTERN" />
    );

  return (
    <div className="space-y-5">
      <nav
        aria-label="گروه افراد"
        className="flex flex-wrap gap-2 border-b border-[var(--line)] pb-3"
      >
        {tabs.map(({ id, label }) => (
          <Link
            key={id}
            to={`/supervision/people?tab=${id}`}
            onClick={() => setParams({ tab: id })}
            aria-current={tab === id ? "page" : undefined}
            className={`rounded-xl px-4 py-2 text-sm ${tab === id ? "bg-[var(--forest)] text-white" : "bg-white text-[var(--ink)]"}`}
          >
            {label}
          </Link>
        ))}
      </nav>
      {tab === "apprentices" && (
        <button
          type="button"
          className="atlas-cta"
          onClick={() => setParams({ tab: "apprentices", view: "evaluations" })}
        >
          ارزیابی کارآموزان
        </button>
      )}
      {content}
    </div>
  );
}
