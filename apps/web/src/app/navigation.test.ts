import { describe, expect, it } from "vitest";
import {
  getNavigation,
  getHomePath,
  getRoleLabel,
  ROLE_LABELS,
  isNavigationItemActive,
  routeAccess,
  safeReturnTo,
} from "./navigation.js";

describe("CHG-NAV-01 / FR-048 URL navigation and negative authorization", () => {
  it("uses the same icons for workspace home pages and shared destinations", () => {
    const menus = (Object.keys(ROLE_LABELS) as Array<keyof typeof ROLE_LABELS>)
      .map(getNavigation);

    expect(new Set(menus.map(([home]) => home.icon))).toEqual(new Set(["dashboard"]));

    const sharedDestinations = {
      "کاربران": "users",
      "مدیران": "managers",
      "مسئله‌پژوهی‌ها": "research",
      "بانک منابع": "resources",
      "کتابخانه": "library",
      "گپ": "messages",
    };
    for (const [label, icon] of Object.entries(sharedDestinations)) {
      const entries = menus.flat().filter((item) => item.label === label);
      expect(entries.length).toBeGreaterThan(1);
      expect(new Set(entries.map((item) => item.icon))).toEqual(new Set([icon]));
    }
  });

  it("orders the provincial workspace and lets tracking and support reply (FR-026, AT-09, FR-024, AT-10)", () => {
    expect(
      getNavigation("PROVINCIAL_DIRECTOR").map((item) => item.label),
    ).toEqual(["کارنما", "کاربران", "مجله", "گپ", "بانک منابع"]);
    for (const role of [
      "PROVINCIAL_DIRECTOR",
      "TRACKING_DIRECTOR",
      "SUPPORT_DIRECTOR",
    ] as const) {
      expect(routeAccess(role, "/messages/conversation-1")).toBe("allowed");
    }
    expect(routeAccess("SYSTEM_ADMIN", "/messages/conversation-1")).toBe(
      "forbidden",
    );
  });
  it("keeps apprentice research and bank routes inaccessible", () => {
    expect(getHomePath("APPRENTICE")).toBe("/apprentice/dashboard");
    expect(getNavigation("APPRENTICE").map(({ label }) => label)).toEqual([
      "کارنما",
      "مجله",
      "گپ",
    ]);
    expect(routeAccess("INTERN", "/apprentice/dashboard")).toBe("forbidden");
    expect(routeAccess("APPRENTICE", "/apprentice/study")).toBe("not-found");
    expect(routeAccess("APPRENTICE", "/library")).toBe("forbidden");
    expect(routeAccess("APPRENTICE", "/projects/123")).toBe("forbidden");
    expect(routeAccess("INTERN", "/resource-bank/123")).toBe("forbidden");
  });
  it("restricts creation routes before parameterized detail routes", () => {
    expect(routeAccess("INTERN", "/projects/new")).toBe("forbidden");
    expect(routeAccess("SCIENTIFIC_SUPERVISOR", "/projects/new")).toBe(
      "allowed",
    );
    expect(routeAccess("SCIENTIFIC_SUPERVISOR", "/admissions/new")).toBe(
      "forbidden",
    );
    expect(routeAccess("PROVINCIAL_DIRECTOR", "/admissions/new")).toBe(
      "allowed",
    );
    expect(routeAccess("TRACKING_DIRECTOR", "/admissions/applicant-1")).toBe(
      "allowed",
    );
    expect(routeAccess("TRACKING_DIRECTOR", "/admissions/new")).toBe("allowed");
    expect(routeAccess("APPRENTICE", "/admissions/new")).toBe("forbidden");
  });
  it("supports scientific user, library, messaging, support and stage deep links", () => {
    expect(
      routeAccess("SCIENTIFIC_SUPERVISOR", "/supervision/users/user-1"),
    ).toBe("allowed");
    expect(
      routeAccess("SCIENTIFIC_SUPERVISOR", "/projects/case-1/stages/SOURCES"),
    ).toBe("allowed");
    expect(routeAccess("APPRENTICE", "/library/doc-1")).toBe("forbidden");
    expect(routeAccess("INTERN", "/library/doc-1")).toBe("allowed");
    expect(routeAccess("INTERN", "/messages/conv-1")).toBe("allowed");
    expect(routeAccess("SUPPORT_DIRECTOR", "/support/users/user-1")).toBe(
      "allowed",
    );
    expect(routeAccess("INTERN", "/projects/case-1/stages/INVALID")).toBe(
      "not-found",
    );
    expect(routeAccess("INTERN", "/missing")).toBe("not-found");
  });
  it("groups scientific people and keeps apprentice evaluations within their tab", () => {
    expect(
      getNavigation("SCIENTIFIC_SUPERVISOR").map(({ label }) => label),
    ).toEqual(["کارنما", "مسئله‌پژوهی‌ها", "تخصیص سناریو", "کاربران", "کتابخانه", "مجله", "گپ"]);
    expect(routeAccess("SCIENTIFIC_SUPERVISOR", "/supervision/research")).toBe("allowed");
    expect(routeAccess("SCIENTIFIC_SUPERVISOR", "/supervision/dashboard")).toBe(
      "allowed",
    );
    expect(routeAccess("SCIENTIFIC_SUPERVISOR", "/supervision/users")).toBe(
      "allowed",
    );
    expect(routeAccess("INTERN", "/supervision/dashboard")).toBe("forbidden");
  });
  it("keeps the active sidebar section on scientific detail links (FR-027, FR-048, AT-24, AT-40)", () => {
    const people = getNavigation("SCIENTIFIC_SUPERVISOR").find(({ to }) => to === "/supervision/people");
    expect(people).toBeDefined();
    expect(isNavigationItemActive("/supervision/users/user-1", people!)).toBe(
      true,
    );
    expect(isNavigationItemActive("/admissions/applicant-1", people!)).toBe(
      false,
    );
    expect(isNavigationItemActive("/supervision/dashboard", people!)).toBe(
      false,
    );
    for (const role of [
      "APPRENTICE",
      "INTERN",
      "PROVINCIAL_DIRECTOR",
      "SUPPORT_DIRECTOR",
      "SYSTEM_ADMIN",
    ] as const) {
      expect(routeAccess(role, "/supervision/dashboard")).toBe("forbidden");
      expect(routeAccess(role, "/supervision/research")).toBe("forbidden");
    }
  });

  it("keeps the tracking menu focused on users and research (FR-028, AT-11)", () => {
    expect(getNavigation("TRACKING_DIRECTOR").map(({ to }) => to)).not.toContain("/tracking/assignments");
    expect(getNavigation("TRACKING_DIRECTOR").map(({ to }) => to)).not.toContain("/tracking/audit");
    expect(getNavigation("TRACKING_DIRECTOR").map(({ to }) => to)).not.toContain("/supervision/reviews");
  });

  it("shows a single users workspace and opens the executive dashboard first (FR-048, AT-40)", () => {
    expect(getNavigation("EXECUTIVE_DIRECTOR").map(({ label }) => label)).toEqual([
      "کارنما", "بانک سناریو", "تخصیص سناریو", "مدیران", "مسئله‌پژوهی‌ها", "کاربران",
      "کتابخانه", "بانک منابع", "مجله", "گپ",
    ]);
  });

  it("reserves executive approval for the executive role (D-11, FR-040, AT-16)", () => {
    expect(routeAccess("TRACKING_DIRECTOR", "/supervision/reviews")).toBe("allowed");
    expect(routeAccess("EXECUTIVE_DIRECTOR", "/supervision/reviews")).toBe("allowed");
    expect(routeAccess("EXECUTIVE_DIRECTOR", "/executive/scenarios")).toBe("allowed");
    expect(routeAccess("TRACKING_DIRECTOR", "/executive/scenarios")).toBe("forbidden");
    expect(routeAccess("SYSTEM_ADMIN", "/executive/scenarios")).toBe("forbidden");
    expect(routeAccess("SCIENTIFIC_SUPERVISOR", "/admissions")).toBe("forbidden");
  });
  it("restricts management routes to their role and has no scenario bank", () => {
    expect(routeAccess("PROVINCIAL_DIRECTOR", "/management/settings")).toBe(
      "forbidden",
    );
    expect(routeAccess("TRACKING_DIRECTOR", "/resource-bank")).toBe("allowed");
    expect(routeAccess("SYSTEM_ADMIN", "/tracking/assignments")).toBe(
      "allowed",
    );
    expect(routeAccess("SYSTEM_ADMIN", "/tracking/pipeline")).toBe("forbidden");
    expect(routeAccess("TRACKING_DIRECTOR", "/tracking/users")).toBe("allowed");
    expect(routeAccess("PROVINCIAL_DIRECTOR", "/tracking/users")).toBe("forbidden");
    expect(
      getNavigation("SCIENTIFIC_SUPERVISOR").map((item) => item.to),
    ).not.toContain("/scenarios/bank");
    expect(getRoleLabel("SCIENTIFIC_SUPERVISOR")).toBe("مدیر علمی");
  });
  it("preserves safe direct links and rejects external redirect targets", () => {
    expect(safeReturnTo("/projects/a?tab=history")).toBe(
      "/projects/a?tab=history",
    );
    for (const target of [
      "//evil.test",
      "/\\evil.test",
      "https://evil.test",
      "/login",
    ])
      expect(safeReturnTo(target)).toBeNull();
  });
});
