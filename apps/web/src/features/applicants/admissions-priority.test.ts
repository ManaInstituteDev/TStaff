import { describe, expect, it } from "vitest";
import { needsScientificAdmissionAction } from "./admissions-priority.js";

describe("اولویت کارتابل پذیرش (FR-027, FR-048, AT-24, AT-40)", () => {
  it("prioritizes only actionable cases assigned to the signed-in supervisor", () => {
    for (const status of ["PENDING", "REOPEN_REQUESTED", "IN_REVIEW"] as const) {
      expect(needsScientificAdmissionAction({ status, initialSupervisorId: "mine" }, "mine")).toBe(true);
      expect(needsScientificAdmissionAction({ status, initialSupervisorId: "other" }, "mine")).toBe(false);
    }
    expect(needsScientificAdmissionAction({ status: "APPROVED", initialSupervisorId: "mine" }, "mine")).toBe(false);
    expect(needsScientificAdmissionAction({ status: "PENDING" }, undefined)).toBe(false);
  });
});
