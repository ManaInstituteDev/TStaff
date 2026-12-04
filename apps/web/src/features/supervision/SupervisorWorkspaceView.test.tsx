import { renderToStaticMarkup } from "react-dom/server";
import { StaticRouter } from "react-router-dom";
import type { SupervisorWorkspaceUser } from "@tstaff/contracts";
import { describe, expect, it } from "vitest";
import { WorkspaceUserCards, WorkspaceUsersTable } from "./SupervisorWorkspaceView.js";

const apprentice: SupervisorWorkspaceUser = {
  id: "assigned/user",
  fullName: "کارآموز نمونه",
  phoneNumber: "09120000000",
  stage: "APPRENTICE",
  cases: [],
  pendingCount: 1,
  oldestPendingAt: null,
  pendingStudyEvaluationId: "evaluation",
  changeRequests: [],
  canCreateResearch: false,
};

function renderCards(users: SupervisorWorkspaceUser[]) {
  return renderToStaticMarkup(
    <StaticRouter location="/supervision/people">
      <WorkspaceUserCards users={users} />
    </StaticRouter>,
  );
}

describe("mobile scientific workspace (FR-027, AT-24)", () => {
  it("shows apprentice details and links to the existing profile", () => {
    const markup = renderCards([apprentice]);

    expect(markup).toContain('href="/supervision/users/assigned%2Fuser"');
    expect(markup).toContain("کارآموز نمونه");
    expect(markup).toContain("09120000000");
    expect(markup).toContain("در انتظار ارزیابی مطالعه");
    expect(markup).toContain("نیازمند اقدام (۱)");
  });

  it("shows the current stage and status for an intern without an active case", () => {
    const markup = renderCards([
      { ...apprentice, stage: "INTERN", pendingCount: 0 },
    ]);

    expect(markup).toContain("کارورز · بدون پرونده فعال");
    expect(markup).toContain("به‌روز");
  });
});

it("links profiles and active research separately in the workspace table (FR-027, AT-24)", () => {
  const project = { id: "case/one", code: "101", title: "پژوهش جاری", subject: "", status: "SOURCES_STAGE", version: 1, stages: [] };
  const markup = renderToStaticMarkup(
    <StaticRouter location="/supervision/users">
      <WorkspaceUsersTable users={[{ ...apprentice, stage: "INTERN", cases: [
        project,
        { ...project, id: "archive", title: "پژوهش آرشیوشده", status: "ARCHIVED" },
      ] }]} />
    </StaticRouter>,
  );
  expect(markup).toContain("مسئله‌پژوهی");
  expect(markup).toContain("نیازمند اقدام");
  expect(markup).toContain('href="/supervision/users/assigned%2Fuser"');
  expect(markup).toContain('href="/projects/case%2Fone?researcherId=assigned%2Fuser"');
  expect(markup).not.toContain("پژوهش آرشیوشده");
  expect(markup).not.toContain("قدیمی‌ترین اقدام باز");
});
