import { provinceIdFromName } from "@tstaff/contracts";
import { describe, expect, it } from "vitest";
import { provincePeopleStats, type ProvincePerson } from "./province-people-stats.js";

describe("province people statistics (FR-026, FR-027, AT-09, AT-24)", () => {
  it("counts assigned people and distinct in-progress or archived research in the selected province", () => {
    const tehran = provinceIdFromName("تهران")!;
    const active = { id: "active", status: "SOURCES_STAGE" };
    const people: ProvincePerson[] = [
      { id: "researcher", provinceId: tehran, stage: "INTERN", cases: [
        active, active, { id: "archived", status: "ARCHIVED" },
        { id: "draft", status: "DRAFT" }, { id: "suspended", status: "SUSPENDED" },
        { id: "complete", status: "COMPLETED" },
      ] },
      { id: "apprentice", provinceName: "تهران", stage: "APPRENTICE" },
      { id: "outside", provinceName: "فارس", stage: "INTERN", cases: [{ id: "outside", status: "SCENARIO_STAGE" }] },
      { id: "missing", stage: "INTERN", cases: [{ id: "missing", status: "PRESCRIPTION_STAGE" }] },
    ];

    expect(provincePeopleStats(people, tehran)).toMatchObject({
      total: 2, apprentices: 1, researchers: 1, active: 1, archived: 1,
      stages: [{ count: 1 }, { count: 0 }, { count: 0 }, { count: 0 }],
    });
  });
});
