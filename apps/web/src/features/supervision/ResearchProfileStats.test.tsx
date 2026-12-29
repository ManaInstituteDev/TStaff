import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import type { ResearchCaseSnapshot } from "@tstaff/contracts";
import { ResearchProfileStats } from "./ResearchProfileStats.js";

it("excludes archived stages from profile progress (FR-041, AT-20)", () => {
  const current: ResearchCaseSnapshot = {
    id: "current",
    code: "R-1",
    title: "Current case",
    subject: "Research",
    status: "IN_PROGRESS",
    version: 1,
    stages: [{ id: "review", stageType: "SOURCES", status: "SUBMITTED", version: 1 }],
  };
  const archived: ResearchCaseSnapshot = {
    ...current,
    id: "archived",
    status: "ARCHIVED",
    stages: [{ id: "approved", stageType: "SOURCES", status: "APPROVED", version: 1 }],
  };
  const progress = renderToStaticMarkup(
    <ResearchProfileStats cases={[current, archived]} />,
  ).split('aria-label="پیشرفت مراحل"')[1];

  expect(progress).toContain(">۱</strong>");
  expect(progress).not.toContain(">۲</strong>");
  expect(progress).toContain("#30785a 0 0%, #ac6e14 0% 100%");
});
