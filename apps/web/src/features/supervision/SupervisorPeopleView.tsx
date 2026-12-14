import { Link, useSearchParams } from "react-router-dom";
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
const directoryLinkClass =
  "flex min-h-11 min-w-0 flex-1 items-center justify-center gap-2 rounded-lg px-2 py-2 text-center text-[var(--ink)] hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--forest)] aria-[current=page]:grow-[1.4] aria-[current=page]:bg-[var(--forest)] aria-[current=page]:text-white sm:px-4";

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
  const [params, setParams] = useSearchParams();
  const byProvince = params.get("directory") === "province";
  const requestedProvince = params.get("province");
  const provinceId =
    byProvince && provinceNameFromId(requestedProvince)
      ? (requestedProvince ?? "")
      : "";
  const path = tracking
    ? "/tracking/users"
    : provincial
      ? "/admissions"
      : "/supervision/people";
  const tabPath = (id: string) => {
    const query = new URLSearchParams({ tab: id });
    if (byProvince) query.set("directory", "province");
    if (provinceId) query.set("province", provinceId);
    return `${path}?${query}`;
  };
  const visibleTabs = tabs.filter(
    ({ id }) => id !== "admissions" || provincial || tracking,
  );
  const requestedTab = params.get("tab");
  const tab =
    visibleTabs.find(({ id }) => id === requestedTab)?.id ??
    (provincial ? "admissions" : "researchers");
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
        <nav
          aria-label="نمای کاربران"
          className="flex gap-1 rounded-xl bg-[var(--surface-muted)] p-1 text-sm font-semibold"
        >
          <Link
            to={`${path}?tab=${tab}`}
            aria-current={!byProvince ? "page" : undefined}
            className={directoryLinkClass}
          >
            <Users size={20} />
            فهرست کاربران
          </Link>
          <Link
            to={`${path}?tab=${tab}&directory=province`}
            aria-current={byProvince ? "page" : undefined}
            className={directoryLinkClass}
          >
            <MapPin size={20} />
            به تفکیک استان
          </Link>
        </nav>
        {byProvince && (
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
        )}
        {(!byProvince || provinceId) && (
          <nav
            aria-label="گروه کاربران"
            className="flex flex-wrap gap-2 border-t border-[var(--line)] pt-3"
          >
            {visibleTabs.map(({ id, label }) => (
              <Link
                key={id}
                to={tabPath(id)}
                aria-current={tab === id ? "page" : undefined}
                className="inline-flex min-h-11 max-w-full items-center rounded-full border border-[var(--line)] px-4 py-2 text-sm font-semibold text-[var(--ink)] hover:bg-[var(--surface-muted)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--forest)] aria-[current=page]:border-[var(--forest)] aria-[current=page]:bg-[var(--surface-muted)] aria-[current=page]:text-[var(--forest-deep)] sm:min-h-9"
              >
                {label}
              </Link>
            ))}
          </nav>
        )}
      </section>
      {(!byProvince || provinceId) && content}
    </div>
  );
}
