import { renderToStaticMarkup } from "react-dom/server";
import { StaticRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { IRAN_PROVINCES, provinceIdFromName } from "@tstaff/contracts";
import { SupervisorPeopleView } from "./SupervisorPeopleView.js";
import { iranProvincePaths } from "./iran-province-paths.js";

vi.mock("../applicants/ApplicantsView.js", () => ({
  ApplicantsView: () => <div data-panel="admissions" />,
}));
vi.mock("./SupervisorWorkspaceView.js", () => ({
  SupervisorWorkspaceView: ({ stageFilter, provinceId }: { stageFilter: string; provinceId?: string }) =>
    <div data-panel={stageFilter} data-province={provinceId} />,
}));

function groupTabs(markup: string) {
  const nav = markup.match(/<nav aria-label="گروه کاربران"[^>]*>(.*?)<\/nav>/)?.[1] ?? "";
  return [...nav.matchAll(/<button[^>]*>([^<]+)<\/button>/g)].map(([, label]) => label);
}

describe("People groups (FR-001, FR-027, AT-01, AT-24)", () => {
  it.each([
    ["/admissions", { provincial: true }],
    ["/tracking/users", { tracking: true }],
  ] as const)("shows the role's people tabs in order on %s", (path, panel) => {
    const markup = renderToStaticMarkup(
      <StaticRouter location={path}>
        <SupervisorPeopleView {...panel} onNotify={vi.fn()} />
      </StaticRouter>,
    );
    expect(groupTabs(markup)).toEqual([
      "پذیرش علمی", "کارآموز",
      ...("tracking" in panel ? ["ارزیابی و آزمون"] : []),
      "پژوهشگران",
    ]);
    expect(markup).toContain(">کارآموز</button>");
    expect(markup).not.toContain("href=");
  });

  it("omits admissions for a scientific supervisor even with a direct tab link", () => {
    const markup = renderToStaticMarkup(
      <StaticRouter location="/supervision/people?tab=admissions">
        <SupervisorPeopleView onNotify={vi.fn()} />
      </StaticRouter>,
    );
    expect(groupTabs(markup)).toEqual([
      "کارآموز", "ارزیابی و آزمون", "پژوهشگران",
    ]);
    expect(markup).toContain('data-panel="INTERN"');
    expect(markup).not.toContain('data-panel="admissions"');
  });

  it("shows all 31 province controls and opens groups only after selecting a valid province", () => {
    const render = (province: string) => renderToStaticMarkup(
      <StaticRouter location={`/supervision/people?directory=province&tab=admissions&province=${province}`}>
        <SupervisorPeopleView onNotify={vi.fn()} />
      </StaticRouter>,
    );
    const overview = render("invalid");
    const tehran = provinceIdFromName("تهران")!;
    const selected = render(tehran);

    expect([...overview.matchAll(/<option value="91000000-/g)]).toHaveLength(31);
    expect(Object.keys(iranProvincePaths).sort()).toEqual(IRAN_PROVINCES.map(({ id }) => id).sort());
    expect(groupTabs(overview)).toEqual([]);
    expect(groupTabs(selected)).toEqual(["کارآموز", "پژوهشگران"]);
    expect(selected).toContain(`data-panel="INTERN" data-province="${tehran}"`);
    expect(selected).not.toContain("href=");
    expect(selected).not.toContain('data-panel="admissions"');
  });
});
