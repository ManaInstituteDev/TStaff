import { describe, expect, it } from "vitest";
import { needsAdmissionAction, needsAdmissionInterview } from "./admissions-priority.js";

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

it("only shows unresolved admission reviews in the interview queue (FR-002, AT-01)", () => {
  for (const status of ["PENDING", "IN_REVIEW", "REOPEN_REQUESTED"] as const) {
    expect(needsAdmissionInterview(status)).toBe(true);
  }
  for (const status of ["APPROVED_PENDING_ASSIGNMENT", "APPROVED", "REJECTED", "ARCHIVED"] as const) {
    expect(needsAdmissionInterview(status)).toBe(false);
  }
});
