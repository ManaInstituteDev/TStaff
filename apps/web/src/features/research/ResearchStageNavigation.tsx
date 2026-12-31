import type { StageType } from "@tstaff/contracts";
import { Check } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import type { StageInstanceItem } from "../../shared/types.js";
import { ResearchStageProgress } from "./ResearchStageProgress.js";
import {
  orderedResearchStages,
  researchStages,
  researchStageStatus,
} from "./research-presentation.js";
import "./maktab-research-detail.css";

export function ResearchStageNavigation({
  stages,
  active,
  stagePath,
}: {
  stages: readonly StageInstanceItem[];
  active?: StageType | undefined;
  stagePath: (type: StageType) => string;
}) {
  const navigate = useNavigate();
  const steps = orderedResearchStages(stages);
  const position = researchStages.findIndex(({ type }) => type === active);
  if (steps.length === 0) return null;
  return (
    <nav className="maktab-stage-nav" aria-label="مراحل پژوهش">
      <label className="maktab-stage-nav__picker">
        <span>مرحلهٔ پژوهش</span>
        <select
          value={active ?? ""}
          onChange={(event) => {
            const target = steps.find(
              ({ type }) => type === event.target.value,
            );
            if (target) void navigate(stagePath(target.type));
          }}
        >
          {!active && (
            <option value="" disabled>
              انتخاب مرحله
            </option>
          )}
          {steps.map(({ type, shortLabel, stage }) => (
            <option key={stage.id} value={type}>
              {shortLabel} · {researchStageStatus[stage.status].label}
            </option>
          ))}
        </select>
      </label>
      <ol className="maktab-stage-nav__steps">
        {steps.map(({ type, shortLabel, stage }) => (
          <li key={stage.id} data-status={stage.status}>
            <Link
              to={stagePath(type)}
              aria-current={active === type ? "page" : undefined}
            >
              <span className="maktab-stage-nav__marker" aria-hidden="true">
                {stage.status === "APPROVED" && <Check size={15} />}
              </span>
              <span>
                <strong>{shortLabel}</strong>
                <small>{researchStageStatus[stage.status].label}</small>
              </span>
            </Link>
          </li>
        ))}
      </ol>
      <div className="maktab-stage-nav__progress">
        {position >= 0 && (
          <p>
            مرحلهٔ {(position + 1).toLocaleString("fa-IR")} از{" "}
            {researchStages.length.toLocaleString("fa-IR")}
          </p>
        )}
        <ResearchStageProgress stages={stages} className="w-full" />
      </div>
    </nav>
  );
}
