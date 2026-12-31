import { ChevronLeft } from "lucide-react";
import { Link } from "react-router-dom";
import { researchStageLabels } from "../../shared/research-stage-labels.js";
import { ProfileAvatar } from "../auth/ProfileAvatar.js";
import {
  dashboardNumber,
  formatDashboardFollowUp,
  type ScientificDashboardData,
} from "./scientific-dashboard.js";

export function ScientificReviewRows({
  rows,
  returnTo,
}: {
  rows: ScientificDashboardData["rows"];
  returnTo: string;
}) {
  return (
    <ul className="maktab-review-list" role="list">
      {rows.map((row) => {
        const date = formatDashboardFollowUp(row.date);
        const stageLabel =
          row.reviewStage && researchStageLabels[row.reviewStage];
        const action = row.reviewStage ? "بررسی مرحله" : "مشاهدهٔ پرونده";

        return (
          <li key={row.to} className="maktab-review-row">
            <div className="maktab-review-row__name">
              <ProfileAvatar initials={row.name.trim().slice(0, 1)} />
              <strong>{row.name}</strong>
            </div>
            <div className="maktab-review-row__context">
              <span>{stageLabel ? `مرحلهٔ ${stageLabel}` : row.group}</span>
              {date && row.date && (
                <span>
                  پیگیری از <time dateTime={row.date} dir="ltr">{date}</time>
                </span>
              )}
            </div>
            <span className="maktab-review-row__status">
              {dashboardNumber.format(row.count)} اقدام لازم
            </span>
            <Link
              to={row.to}
              state={{ returnTo }}
              className="maktab-review-row__action"
            >
              {action}
              <span className="sr-only"> برای {row.name}</span>
              <ChevronLeft size={17} aria-hidden="true" />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
