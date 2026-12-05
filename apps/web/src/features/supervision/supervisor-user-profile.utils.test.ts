import { describe, expect, it } from "vitest";
import type { ResearchCaseSnapshot } from "@tstaff/contracts";
import { orderSupervisorCases } from "./supervisor-user-profile.utils";

const researchCase = (
  id: string,
  status: string,
  stageStatuses: ResearchCaseSnapshot["stages"][number]["status"][],
): ResearchCaseSnapshot => ({
  id,
  code: id,
  title: id,
  subject: "موضوع",
  status,
  version: 1,
  stages: stageStatuses.map((stageStatus, index) => ({
    id: `${id}-${index}`,
    stageType: (["SOURCES", "EXPLANATION", "PRESCRIPTION", "SCENARIO"] as const)[index],
    status: stageStatus,
    version: 1,
  })),
});

describe("orderSupervisorCases", () => {
  it("prioritizes review and incomplete cases before completed cases (FR-027, AT-24)", () => {
    const cases = [
      researchCase("completed", "ARCHIVED", ["APPROVED", "APPROVED"]),
      researchCase("incomplete", "COMPLETED", ["APPROVED", "IN_PROGRESS"]),
      researchCase("review", "ACTIVE", ["APPROVED", "SUBMITTED"]),
    ];

    expect(orderSupervisorCases(cases).map(({ id }) => id)).toEqual([
      "review",
      "incomplete",
      "completed",
    ]);
  });
});
