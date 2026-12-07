import { Link, useSearchParams } from "react-router-dom";
import { useState } from "react";
import { useAuth } from "../auth/AuthContext.js";
import { ApplicantsView } from "../applicants/ApplicantsView.js";
import { ApplicantAllocationQueue } from "../applicants/ApplicantAllocationQueue.js";
import { StudyEvaluationsView } from "./StudyEvaluationsView.js";
import { SupervisorWorkspaceView } from "./SupervisorWorkspaceView.js";
import { PendingActionDot } from "./PendingActionDot.js";
import { loadProvincialPeople, provincialProfilePath } from "./provincial-workspace.js";
import type { TrackingWorklistPerson } from "@tstaff/contracts";
import { apiClient } from "../../shared/api-client.js";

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

async function loadTrackingPeople() {
  const rows = await apiClient.get<TrackingWorklistPerson[]>("/reporting/tracking-worklist");
  return rows.flatMap(({ id, fullName, phoneNumber, role, pendingCount, oldestPendingAt, cases }) => {
    if (role !== "APPRENTICE" && role !== "INTERN") return [];
    return [{ id, fullName: fullName || phoneNumber, phoneNumber, stage: role, pendingCount, oldestPendingAt, cases: cases ?? [] }];
  });
}

function trackingProfilePath(id: string) {
  return `/projects?researcherId=${encodeURIComponent(id)}`;
}

export function SupervisorPeopleView({ onNotify, provincial = false, tracking = false }: {
  onNotify: Notice; provincial?: boolean; tracking?: boolean;
}) {
  const [params] = useSearchParams();
  const { currentUser } = useAuth();
  const showAllocationQueue = tracking && currentUser?.role !== "EXECUTIVE_DIRECTOR";
  const [hasPendingAllocation, setHasPendingAllocation] = useState(false);
  const requestedTab = params.get("tab");
  const tab = requestedTab === "admissions" && !provincial && !tracking ? "researchers"
    : requestedTab ?? (provincial ? "admissions" : "researchers");
  const loadPeople = tracking ? loadTrackingPeople : provincial ? loadProvincialPeople : undefined;
  const profilePath = tracking ? trackingProfilePath : provincial ? provincialProfilePath : undefined;
  const content =
    tab === "apprentices" ? (
      !provincial && !tracking && params.get("view") === "evaluations" ? (
        <StudyEvaluationsView onNotify={onNotify} />
      ) : (
        <SupervisorWorkspaceView onNotify={onNotify} stageFilter="APPRENTICE"
          readOnly={provincial || tracking} loadPeople={loadPeople} profilePath={profilePath} />
      )
    ) : tab === "admissions" ? (
      <ApplicantsView onNotify={onNotify} compact />
    ) : (
      <SupervisorWorkspaceView onNotify={onNotify} stageFilter="INTERN"
        readOnly={provincial || tracking} loadPeople={loadPeople} profilePath={profilePath} />
    );

  return (
    <div className="space-y-3">
      <nav aria-label="گروه افراد" className="flex flex-wrap gap-2">
        {tabs.filter(({ id }) => id !== "admissions" || provincial || tracking).map(({ id, label }) => (
          <Link
            key={id}
            to={`${tracking ? "/tracking/users" : provincial ? "/admissions" : "/supervision/people"}?tab=${id}`}
            aria-current={tab === id ? "page" : undefined}
            className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold ${tab === id ? "bg-[var(--forest)] text-white" : "bg-[var(--surface)] text-[var(--ink)]"}`}
          >
            {label}
            {showAllocationQueue && id === "admissions" && hasPendingAllocation && <PendingActionDot />}
          </Link>
        ))}
      </nav>
      {showAllocationQueue && (
        <div hidden={tab !== "admissions"}>
          <ApplicantAllocationQueue onNotify={onNotify} onPendingChange={setHasPendingAllocation} />
        </div>
      )}
      {content}
    </div>
  );
}
