import { describe, expect, it } from "vitest";
import { canViewUserCredentials, citiesForProvince, IRAN_PROVINCES } from "@tstaff/contracts";

describe("canViewUserCredentials hierarchy", () => {
  it("allows SYSTEM_ADMIN to view all users and all managers", () => {
    for (const target of [
      "APPRENTICE",
      "INTERN",
      "SCIENTIFIC_SUPERVISOR",
      "PROVINCIAL_DIRECTOR",
      "SUPPORT_DIRECTOR",
      "TRACKING_DIRECTOR",
      "EXECUTIVE_DIRECTOR",
      "SYSTEM_ADMIN",
    ]) {
      expect(canViewUserCredentials(["SYSTEM_ADMIN"], [target])).toBe(true);
    }
  });

  it("allows EXECUTIVE_DIRECTOR to view lower managers and users, but not SYSTEM_ADMIN or EXECUTIVE_DIRECTOR", () => {
    for (const target of [
      "APPRENTICE",
      "INTERN",
      "SCIENTIFIC_SUPERVISOR",
      "PROVINCIAL_DIRECTOR",
      "SUPPORT_DIRECTOR",
      "TRACKING_DIRECTOR",
    ]) {
      expect(canViewUserCredentials(["EXECUTIVE_DIRECTOR"], [target])).toBe(true);
    }
    expect(canViewUserCredentials(["EXECUTIVE_DIRECTOR"], ["SYSTEM_ADMIN"])).toBe(false);
    expect(canViewUserCredentials(["EXECUTIVE_DIRECTOR"], ["EXECUTIVE_DIRECTOR"])).toBe(false);
  });

  it("allows TRACKING_DIRECTOR to view provincial/scientific managers and users only", () => {
    for (const target of [
      "APPRENTICE",
      "INTERN",
      "SCIENTIFIC_SUPERVISOR",
      "PROVINCIAL_DIRECTOR",
    ]) {
      expect(canViewUserCredentials(["TRACKING_DIRECTOR"], [target])).toBe(true);
    }
    for (const target of ["SUPPORT_DIRECTOR", "TRACKING_DIRECTOR", "EXECUTIVE_DIRECTOR", "SYSTEM_ADMIN"]) {
      expect(canViewUserCredentials(["TRACKING_DIRECTOR"], [target])).toBe(false);
    }
  });

  it("allows PROVINCIAL_DIRECTOR to view regular users only", () => {
    expect(canViewUserCredentials(["PROVINCIAL_DIRECTOR"], ["APPRENTICE"])).toBe(true);
    expect(canViewUserCredentials(["PROVINCIAL_DIRECTOR"], ["INTERN"])).toBe(true);
    expect(canViewUserCredentials(["PROVINCIAL_DIRECTOR"], ["SCIENTIFIC_SUPERVISOR"])).toBe(false);
    expect(canViewUserCredentials(["PROVINCIAL_DIRECTOR"], ["PROVINCIAL_DIRECTOR"])).toBe(false);
  });

  it("blocks SCIENTIFIC_SUPERVISOR, SUPPORT_DIRECTOR, INTERN, and APPRENTICE", () => {
    for (const viewer of ["SCIENTIFIC_SUPERVISOR", "SUPPORT_DIRECTOR", "INTERN", "APPRENTICE"]) {
      expect(canViewUserCredentials([viewer], ["APPRENTICE"])).toBe(false);
      expect(canViewUserCredentials([viewer], ["INTERN"])).toBe(false);
    }
  });

  it("provides non-empty city lists for every Iran province", () => {
    for (const province of IRAN_PROVINCES) {
      expect(citiesForProvince(province.id).length).toBeGreaterThan(0);
    }
    expect(citiesForProvince("تهران")).toContain("تهران");
  });
});
