import { renderToStaticMarkup } from "react-dom/server";
import { StaticRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { SupervisorPeopleView } from "./SupervisorPeopleView.js";

vi.mock("../applicants/ApplicantsView.js", () => ({
  ApplicantsView: () => <div data-panel="admissions" />,
}));
vi.mock("./SupervisorWorkspaceView.js", () => ({
  SupervisorWorkspaceView: ({ stageFilter }: { stageFilter: string }) => <div data-panel={stageFilter} />,
}));

describe("People groups (FR-001, FR-027, AT-01, AT-24)", () => {
  it.each([
    ["/admissions", { provincial: true }],
    ["/tracking/users", { tracking: true }],
  ] as const)("shows admission, apprentice and researcher tabs in order on %s", (path, panel) => {
    const markup = renderToStaticMarkup(
      <StaticRouter location={path}>
        <SupervisorPeopleView {...panel} onNotify={vi.fn()} />
      </StaticRouter>,
    );
    expect([...markup.matchAll(/\?tab=(\w+)/g)].map(([, tab]) => tab)).toEqual([
      "admissions", "apprentices", "researchers",
    ]);
    expect(markup).toContain(">کارآموز</a>");
  });

  it("omits admissions for a scientific supervisor even with a direct tab link", () => {
    const markup = renderToStaticMarkup(
      <StaticRouter location="/supervision/people?tab=admissions">
        <SupervisorPeopleView onNotify={vi.fn()} />
      </StaticRouter>,
    );
    expect([...markup.matchAll(/\?tab=(\w+)/g)].map(([, tab]) => tab)).toEqual([
      "apprentices", "researchers",
    ]);
    expect(markup).toContain('data-panel="INTERN"');
    expect(markup).not.toContain('data-panel="admissions"');
  });
});
