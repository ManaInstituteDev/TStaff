import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { provinceNameFromId } from "@tstaff/contracts";
import { apiClient } from "../../shared/api-client.js";
import { ApplicantsView } from "../applicants/ApplicantsView.js";
import { StudyEvaluationsView } from "./StudyEvaluationsView.js";
import { SupervisorWorkspaceView } from "./SupervisorWorkspaceView.js";
import { loadProvincialPeople, provincialProfilePath } from "./provincial-workspace.js";
import { ProvincePeopleMap } from "./ProvincePeopleMap.js";
import { ProvincialScopeNotice } from "./ProvincialScopeNotice.js";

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
  const [params, setParams] = useSearchParams();
  const [scopeUnassigned, setScopeUnassigned] = useState(false);

  useEffect(() => {
    if (!provincial) {
      setScopeUnassigned(false);
      return;
    }
    let cancelled = false;
    void apiClient
      .get<Array<{ provinceId: string; revokedAt?: string | null }>>("/organization/scopes")
      .then((scopes) => {
        if (!cancelled) {
          setScopeUnassigned(scopes.filter(({ revokedAt }) => !revokedAt).length === 0);
        }
      })
      .catch(() => {
        if (!cancelled) setScopeUnassigned(false);
      });
    return () => {
      cancelled = true;
    };
  }, [provincial]);

  const byProvince = !provincial && params.get("directory") === "province";
  const requestedProvince = params.get("province");
  const provinceId = byProvince && provinceNameFromId(requestedProvince) ? requestedProvince ?? "" : "";
  const path = tracking ? "/tracking/users" : provincial ? "/admissions" : "/supervision/people";
  const tabPath = (id: string) => {
    const query = new URLSearchParams({ tab: id });
    if (byProvince) query.set("directory", "province");
    if (provinceId) query.set("province", provinceId);
    return `${path}?${query}`;
  };
  const visibleTabs = tabs.filter(({ id }) => id !== "admissions" || provincial || tracking);
  const requestedTab = params.get("tab");
  const tab = visibleTabs.find(({ id }) => id === requestedTab)?.id
    ?? (provincial ? "admissions" : "researchers");
  const loadPeople = provincial ? loadProvincialPeople : undefined;
  const profilePath = provincial ? provincialProfilePath : undefined;
  const content =
    tab === "apprentices" ? (
      !byProvince && !provincial && params.get("view") === "evaluations" ? (
        <StudyEvaluationsView onNotify={onNotify} />
      ) : (
        <SupervisorWorkspaceView onNotify={onNotify} stageFilter="APPRENTICE"
          readOnly={provincial} loadPeople={loadPeople} profilePath={profilePath} provinceId={provinceId} />
      )
    ) : tab === "admissions" ? (
      <ApplicantsView onNotify={onNotify} compact provinceId={provinceId} />
    ) : (
      <SupervisorWorkspaceView onNotify={onNotify} stageFilter="INTERN"
        readOnly={provincial} loadPeople={loadPeople} profilePath={profilePath} provinceId={provinceId} />
    );

  return (
    <div className="space-y-3">
      {provincial && scopeUnassigned && <ProvincialScopeNotice compact />}
      {!provincial && (
        <nav aria-label="نمای کاربران" className="flex flex-wrap gap-2 text-sm font-semibold">
          <Link to={`${path}?tab=${tab}`} aria-current={!byProvince ? "page" : undefined}
            className="rounded-full border border-[var(--line)] px-4 py-2 aria-[current=page]:bg-[var(--forest)] aria-[current=page]:text-white">فهرست کاربران</Link>
          <Link to={`${path}?tab=${tab}&directory=province`} aria-current={byProvince ? "page" : undefined}
            className="rounded-full border border-[var(--line)] px-4 py-2 aria-[current=page]:bg-[var(--forest)] aria-[current=page]:text-white">به تفکیک استان</Link>
        </nav>
      )}
      {byProvince && <ProvincePeopleMap provincial={provincial} selected={provinceId} onSelect={(id) => {
        const next = new URLSearchParams(params);
        next.delete("page");
        if (id) next.set("province", id);
        else next.delete("province");
        setParams(next);
      }} />}
      {(!byProvince || provinceId) && <>
      <nav aria-label="گروه کاربران" className="flex flex-wrap gap-2">
        {visibleTabs.map(({ id, label }) => (
          <Link
            key={id}
            to={tabPath(id)}
            aria-current={tab === id ? "page" : undefined}
            className={`inline-flex min-h-11 max-w-full items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold sm:min-h-9 ${tab === id ? "bg-[var(--forest)] text-white" : "bg-[var(--surface)] text-[var(--ink)]"}`}
          >
            {label}
          </Link>
        ))}
      </nav>
      {content}
      </>}
    </div>
  );
}
