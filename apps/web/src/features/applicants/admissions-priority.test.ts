import { describe, expect, it } from "vitest";
import { needsAdmissionAction } from "./admissions-priority.js";

describe("Admission worklist (D-11, FR-028, AT-01)", () => {
  it("includes files requiring a scientific decision or initial assignment", () => {
    for (const status of ["PENDING", "IN_REVIEW", "REOPEN_REQUESTED", "APPROVED_PENDING_ASSIGNMENT"] as const) {
      expect(needsAdmissionAction(status)).toBe(true);
    }
    for (const status of ["APPROVED", "REJECTED", "ARCHIVED"] as const) {
      expect(needsAdmissionAction(status)).toBe(false);
    }
  });
});
