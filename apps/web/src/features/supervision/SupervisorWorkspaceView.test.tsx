import { renderToStaticMarkup } from "react-dom/server";
import { StaticRouter } from "react-router-dom";
import type { SupervisorWorkspaceUser } from "@tstaff/contracts";
import { describe, expect, it } from "vitest";
import { WorkspaceUserCards, WorkspaceUsersTable } from "./SupervisorWorkspaceView.js";
import { resolveWorkspaceProfileId, workspaceProfilePath } from "./profile-address.js";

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

    expect(markup).toContain(`href="/supervision/users/~${encodeURIComponent("کارآموز-نمونه")}"`);
    expect(markup).toContain("کارآموز نمونه");
    expect(markup).not.toContain("09120000000");
    expect(markup).not.toContain("در انتظار ارزیابی مطالعه");
    expect(markup).toContain("نیازمند اقدام");
  });

  it("omits the action indicator when no action is pending", () => {
    const markup = renderCards([
      { ...apprentice, stage: "INTERN", pendingCount: 0 },
    ]);

    expect(markup).not.toContain("نیازمند اقدام");
    expect(markup).not.toContain("به‌روز");
  });
});

it("links profiles and active research separately in the workspace table (FR-027, AT-24)", () => {
  const project = { id: "case/one", code: "101", title: "پژوهش جاری", subject: "", status: "SOURCES_STAGE", version: 1, stages: [] };
  const markup = renderToStaticMarkup(
    <StaticRouter location="/supervision/users">
      <WorkspaceUsersTable users={[{ ...apprentice, stage: "INTERN", scientificSupervisorName: "مدیر نمونه", cases: [
        project,
        { ...project, id: "archive", title: "پژوهش آرشیوشده", status: "ARCHIVED" },
      ] }]} />
    </StaticRouter>,
  );
  expect(markup).toContain("مسئله‌پژوهی");
  expect(markup).toContain('scope="col" class="p-3 text-start">مدیر علمی منتسب');
  expect(markup.match(/مدیر نمونه/g)).toHaveLength(2);
  expect(markup).toContain("نیازمند اقدام");
  expect(markup).toContain(`href="/supervision/users/~${encodeURIComponent("کارآموز-نمونه")}"`);
  expect(markup).toContain('href="/projects/case%2Fone?researcherId=assigned%2Fuser"');
  expect(markup).not.toContain("پژوهش آرشیوشده");
  expect(markup).not.toContain("قدیمی‌ترین اقدام باز");
});

it("resolves named links only within the permitted directory and disambiguates duplicate names (FR-027, AT-24)", () => {
  const people = [apprentice, { ...apprentice, id: "another" }];
  const path = workspaceProfilePath(apprentice.id, apprentice.fullName, people);
  const segment = decodeURIComponent(path.slice(path.lastIndexOf("/") + 1));
  expect(resolveWorkspaceProfileId(segment, people)).toBe(apprentice.id);
  expect(resolveWorkspaceProfileId(segment, people.slice(1))).toBeUndefined();
  expect(resolveWorkspaceProfileId("~کارآموز-نمونه", people)).toBeUndefined();
});

it("shows start date, score and photo for apprentices without listing phone numbers (FR-026, FR-027, AT-15, AT-24)", () => {
  const markup = renderToStaticMarkup(
    <StaticRouter location="/admissions?tab=apprentices">
      <WorkspaceUsersTable stageFilter="APPRENTICE" users={[
        { ...apprentice, city: "اراک", apprenticeshipStartedAt: "2026-11-02T00:00:00Z", apprenticeshipScore: 0, avatarUrl: "data:image/jpeg;base64,AAAA" },
        { ...apprentice, id: "another" },
      ]} />
    </StaticRouter>,
  );
  expect(markup).toContain("تاریخ شروع کارآموزی");
  expect(markup).toContain("نمره کارآموزی");
  expect(markup).toContain("تعیین نشده");
  expect(markup).toContain("اراک");
  expect(markup).toContain('src="data:image/jpeg;base64,AAAA"');
  expect(markup).toContain(">۰</td>");
  expect(markup).not.toContain("09120000000");
  expect(markup).not.toContain("مسئله‌پژوهی");
});
