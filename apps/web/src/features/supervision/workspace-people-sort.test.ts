import { describe, expect, it } from "vitest";
import { sortWorkspacePeople } from "./workspace-people-sort.js";

const people = [
  { fullName: "نوید", researcherScore: null },
  { fullName: "بهرام", researcherScore: 0 },
  { fullName: "آرمان", researcherScore: 18 },
].map((person) => ({ ...person, cases: [], pendingCount: 0 }));

describe("sorting people in the scoped workspace (FR-027, AT-24)", () => {
  it("orders Persian names and leaves the input order intact", () => {
    expect(sortWorkspacePeople(people, "name", false).map(({ fullName }) => fullName))
      .toEqual(["آرمان", "بهرام", "نوید"]);
    expect(people[0]?.fullName).toBe("نوید");
  });

  it("places missing scores last in both directions and keeps zero", () => {
    expect(sortWorkspacePeople(people, "researcherScore", true).map(({ researcherScore }) => researcherScore))
      .toEqual([18, 0, null]);
    expect(sortWorkspacePeople(people, "researcherScore", false).map(({ researcherScore }) => researcherScore))
      .toEqual([0, 18, null]);
  });
});
