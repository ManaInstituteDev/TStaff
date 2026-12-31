import { describe, expect, it, vi } from "vitest";
import type { ModuleRef } from "@nestjs/core";
import { ResearchService } from "../../research/application/research.service.js";
import { ResourcesService } from "../../resources/application/resources.service.js";
import { ReviewsService } from "../../reviews/application/reviews.service.js";
import { AttachedFileAccessPolicy } from "./attached-file-access.policy.js";
import { ScenariosService } from "../../scenarios/application/scenarios.service.js";
import { ScenarioExecutionsService } from "../../scenarios/application/scenario-executions.service.js";
import { MagazineService } from "../../magazine/application/magazine.service.js";

vi.mock("../../scenarios/application/scenarios.service.js", () => ({
  ScenariosService: class ScenariosService {},
}));

vi.mock("../../research/application/research.service.js", () => ({
  ResearchService: class ResearchService {},
}));
vi.mock("../../resources/application/resources.service.js", () => ({
  ResourcesService: class ResourcesService {},
}));
vi.mock("../../reviews/application/reviews.service.js", () => ({
  ReviewsService: class ReviewsService {},
}));

describe("CHG-FILES actual attached-parent permission (FR-014 / AT-18)", () => {
  const setup = (parents: string[], permitted: string[], scenarioCases: string[] = []) => {
    const canUserAccessCase = vi.fn(async (caseId: string) =>
      permitted.includes(caseId),
    );
    const services = new Map<unknown, unknown>([
      [ResourcesService, { getFileCaseIds: vi.fn(async () => parents) }],
      [ReviewsService, { getFileCaseIds: vi.fn(async () => []) }],
      [ScenariosService, { getFileCaseIds: vi.fn(async () => scenarioCases) }],
      [ScenarioExecutionsService, { canUserDownloadFile: vi.fn(async () => false) }],
      [MagazineService, { canUserDownloadBanner: vi.fn(async () => false) }],
      [ResearchService, { canUserAccessCase }],
    ]);
    const policy = new AttachedFileAccessPolicy({
      get: (token: unknown) => services.get(token),
    } as ModuleRef);
    return { policy, canUserAccessCase };
  };

  it("denies a bank-only provincial manager and a revoked supervisor", async () => {
    const { policy } = setup(["case-a"], []);
    expect(
      await policy.canDownload("file-a", "provincial", ["PROVINCIAL_DIRECTOR"]),
    ).toBe(false);
    expect(
      await policy.canDownload("file-a", "revoked", ["SCIENTIFIC_SUPERVISOR"]),
    ).toBe(false);
  });

  it("denies a legacy case collaborator access to an attached file", async () => {
    const { policy, canUserAccessCase } = setup(["case-a"], []);
    expect(
      await policy.canDownload("file-a", "collaborator", [
        "SCIENTIFIC_SUPERVISOR",
      ]),
    ).toBe(false);
    expect(canUserAccessCase).toHaveBeenCalledWith("case-a", "collaborator", [
      "SCIENTIFIC_SUPERVISOR",
    ]);
  });

  it("checks case access for scenario feedback (FR-040 / AT-16)", async () => {
    const { policy } = setup([], ["case-a"], ["case-a"]);
    expect(await policy.canDownload("feedback", "owner", ["INTERN"])).toBe(true);
    const unrelated = setup([], [], ["case-a"]);
    expect(await unrelated.policy.canDownload("feedback", "other", ["INTERN"])).toBe(false);
  });

  it("does not grant access to an unattached upload even to a manager", async () => {
    const { policy, canUserAccessCase } = setup([], ["case-a"]);
    expect(
      await policy.canDownload("orphan", "manager", ["TRACKING_DIRECTOR"]),
    ).toBe(false);
    expect(canUserAccessCase).not.toHaveBeenCalled();
  });
});
