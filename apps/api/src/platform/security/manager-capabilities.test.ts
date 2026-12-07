import { describe, expect, it } from "vitest";
import { hasEffectiveRole } from "@tstaff/contracts";

describe("D-11 manager capabilities (FR-028, FR-040, AT-11, AT-16)", () => {
  it("gives tracking scientific and provincial capabilities without executive approval", () => {
    expect(hasEffectiveRole(["TRACKING_DIRECTOR"], "SCIENTIFIC_SUPERVISOR")).toBe(true);
    expect(hasEffectiveRole(["TRACKING_DIRECTOR"], "PROVINCIAL_DIRECTOR")).toBe(true);
    expect(hasEffectiveRole(["TRACKING_DIRECTOR"], "EXECUTIVE_DIRECTOR")).toBe(false);
  });

  it("keeps executive approval exclusive to the executive role", () => {
    expect(hasEffectiveRole(["SYSTEM_ADMIN"], "EXECUTIVE_DIRECTOR")).toBe(false);
    expect(hasEffectiveRole(["EXECUTIVE_DIRECTOR"], "SYSTEM_ADMIN")).toBe(true);
    expect(hasEffectiveRole(["EXECUTIVE_DIRECTOR"], "SUPPORT_DIRECTOR")).toBe(true);
    expect(hasEffectiveRole(["EXECUTIVE_DIRECTOR"], "TRACKING_DIRECTOR")).toBe(true);
    expect(hasEffectiveRole(["EXECUTIVE_DIRECTOR"], "INTERN")).toBe(false);
  });
});
