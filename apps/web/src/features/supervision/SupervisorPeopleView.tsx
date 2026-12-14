import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { DirectoryParamsContext } from "../../shared/useDirectoryParams.js";
import "./people-directory.css";
import { provinceNameFromId } from "@tstaff/contracts";
import { MapPin, Users } from "../../shared/icons/index.js";
import { ApplicantsView } from "../applicants/ApplicantsView.js";
import { StudyEvaluationsView } from "./StudyEvaluationsView.js";
import { SupervisorWorkspaceView } from "./SupervisorWorkspaceView.js";
import {
  loadProvincialPeople,
  provincialProfilePath,
} from "./provincial-workspace.js";
import { ProvincePeopleMap } from "./ProvincePeopleMap.js";

type Notice = (
  type: "success" | "error" | "info" | "warning",
  title: string,
  message?: string,
) => void;
const directoryButtonClass =
  "flex min-h-11 min-w-0 items-center justify-center gap-2 rounded-lg px-2 py-2 text-center focus-visible:z-10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--forest)] sm:px-4";

const tabs = [
  { id: "admissions", label: "پذیرش علمی" },
  { id: "apprentices", label: "کارآموز" },
  { id: "researchers", label: "پژوهشگران" },
] as const;

export function SupervisorPeopleView({
  onNotify,
  provincial = false,
  tracking = false,
}: {
  onNotify: Notice;
  provincial?: boolean;
  tracking?: boolean;
}) {
  const [initialParams] = useSearchParams();
  const [params, setParams] = useState(initialParams);
  const byProvince = params.get("directory") === "province";
  const requestedProvince = params.get("province");
  const provinceId =
    byProvince && provinceNameFromId(requestedProvince)
      ? (requestedProvince ?? "")
      : "";
  const visibleTabs = tabs.filter(
    ({ id }) => id !== "admissions" || provincial || tracking,
  );
  const requestedTab = params.get("tab");
  const tab =
    visibleTabs.find(({ id }) => id === requestedTab)?.id ??
    (provincial ? "admissions" : "researchers");
  function changeDirectory(showProvinces: boolean) {
    if (showProvinces === byProvince) return;

    const next = new URLSearchParams(params);
    next.delete("page");
    next.delete("view");
    if (showProvinces) next.set("directory", "province");
    else next.delete("directory");
    setParams(next);
  }

  function changeTab(id: (typeof tabs)[number]["id"]) {
    if (tab === id && !params.has("view")) return;

    const next = new URLSearchParams(params);
    for (const filter of [
      "page",
      "view",
      "sort",
      "order",
      "pending",
      "status",
      "q",
    ]) {
      next.delete(filter);
    }
    next.set("tab", id);
    setParams(next);
  }

  const loadPeople = provincial ? loadProvincialPeople : undefined;
  const profilePath = provincial ? provincialProfilePath : undefined;
  const content =
    tab === "apprentices" ? (
      !byProvince && !provincial && params.get("view") === "evaluations" ? (
        <StudyEvaluationsView onNotify={onNotify} />
      ) : (
        <SupervisorWorkspaceView
          onNotify={onNotify}
          stageFilter="APPRENTICE"
          readOnly={provincial}
          loadPeople={loadPeople}
          profilePath={profilePath}
          provinceId={provinceId}
        />
      )
    ) : tab === "admissions" ? (
      <ApplicantsView onNotify={onNotify} compact provinceId={provinceId} />
    ) : (
      <SupervisorWorkspaceView
        onNotify={onNotify}
        stageFilter="INTERN"
        readOnly={provincial}
        loadPeople={loadPeople}
        profilePath={profilePath}
        provinceId={provinceId}
      />
    );

  return (
    <div className="space-y-3">
      <section
        aria-label="نمایش و دسته‌بندی کاربران"
        className="space-y-3 rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-3 sm:p-4"
      >
        <div className="rounded-xl bg-[var(--surface-muted)] p-1 text-sm font-semibold">
          <div
            className="people-directory-switch"
            role="group"
            aria-label="نمای کاربران"
            data-province={byProvince}
          >
            <button
              type="button"
              aria-pressed={!byProvince}
              className={directoryButtonClass}
              onClick={() => changeDirectory(false)}
            >
              <Users size={20} />
              فهرست کاربران
            </button>
            <button
              type="button"
              aria-pressed={byProvince}
              className={directoryButtonClass}
              onClick={() => changeDirectory(true)}
            >
              <MapPin size={20} />
              به تفکیک استان
            </button>
          </div>
        </div>
        {byProvince && (
          <div className="motion-pop">
            <ProvincePeopleMap
              provincial={provincial}
              selected={provinceId}
              onSelect={(id) => {
                const next = new URLSearchParams(params);
                next.delete("page");
                if (id) next.set("province", id);
                else next.delete("province");
                setParams(next);
              }}
            />
          </div>
        )}
        {(!byProvince || provinceId) && (
          <nav
            aria-label="گروه کاربران"
            className="motion-pop flex flex-wrap gap-2 border-t border-[var(--line)] pt-3"
          >
            {visibleTabs.map(({ id, label }) => (
              <button
                type="button"
                key={id}
                onClick={() => changeTab(id)}
                aria-pressed={tab === id}
                className="inline-flex min-h-11 max-w-full items-center rounded-full border border-[var(--line)] px-4 py-2 text-sm font-semibold text-[var(--ink)] hover:bg-[var(--surface-muted)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--forest)] aria-pressed:border-[var(--forest)] aria-pressed:bg-[var(--surface-muted)] aria-pressed:text-[var(--forest-deep)] sm:min-h-9"
              >
                {label}
              </button>
            ))}
          </nav>
        )}
      </section>
      {(!byProvince || provinceId) && (
        <DirectoryParamsContext.Provider value={[params, setParams]}>
          <div className="motion-pop" key={tab}>
            {content}
          </div>
        </DirectoryParamsContext.Provider>
      )}
    </div>
  );
}
