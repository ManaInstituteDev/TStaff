import { describe, expect, it } from "vitest";
import {
  currentResearchStage,
  orderedResearchStages,
  researchDisplayStatus,
} from "./research-presentation.js";

describe("research stage and status presentation (FR-009, FR-017, FR-061, AT-04, AT-05, AT-33)", () => {
  const stages = [
    { stageType: "SCENARIO", status: "PENDING" },
    { stageType: "PRESCRIPTION", status: "REVIEW_REQUIRED" },
    { stageType: "SOURCES", status: "APPROVED" },
    { stageType: "EXPLANATION", status: "REVISION_REQUESTED" },
  ] as const;

  it("orders existing stages and identifies the first stage that needs work", () => {
    expect(orderedResearchStages(stages).map(({ type }) => type)).toEqual([
      "SOURCES",
      "EXPLANATION",
      "PRESCRIPTION",
      "SCENARIO",
    ]);
    expect(currentResearchStage(stages)?.type).toBe("EXPLANATION");
    expect(currentResearchStage([])).toBeUndefined();
  });

  it("distinguishes an author revision from dependent work needing review", () => {
    const active = { status: "EXPLANATION_STAGE", stages };
    expect(researchDisplayStatus(active, stages[3]).label).toBe(
      "نیازمند اصلاح",
    );
    expect(researchDisplayStatus(active, stages[1]).label).toBe(
      "نیازمند بازبینی",
    );
    expect(
      researchDisplayStatus({ ...active, status: "ARCHIVED" }, stages[3]).label,
    ).toBe("بایگانی‌شده");
    expect(
      researchDisplayStatus({ ...active, status: "SUSPENDED" }, stages[3])
        .label,
    ).toBe("تعلیق‌شده");
  });
});
