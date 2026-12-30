import { Inject, Injectable } from "@nestjs/common";
import { ModuleRef } from "@nestjs/core";
import { ResearchService } from "../../research/application/research.service.js";
import { ResourcesService } from "../../resources/application/resources.service.js";
import { ReviewsService } from "../../reviews/application/reviews.service.js";
import { ScenariosService } from "../../scenarios/application/scenarios.service.js";
import { ScenarioExecutionsService } from "../../scenarios/application/scenario-executions.service.js";
import { MagazineService } from "../../magazine/application/magazine.service.js";
import type { FileAccessPort } from "../application/ports/files.ports.js";

/** Resolve public feature services lazily because those features also use FilesService. */
@Injectable()
export class AttachedFileAccessPolicy implements FileAccessPort {
  constructor(@Inject(ModuleRef) private readonly modules: ModuleRef) {}

  async canDownload(fileId: string, userId: string, roles: string[]): Promise<boolean> {
    const resources = this.modules.get(ResourcesService, { strict: false });
    const reviews = this.modules.get(ReviewsService, { strict: false });
    const research = this.modules.get(ResearchService, { strict: false });
    const scenarios = this.modules.get(ScenariosService, { strict: false });
    const executions = this.modules.get(ScenarioExecutionsService, { strict: false });
    const magazine = this.modules.get(MagazineService, { strict: false });
    const [resourceCases, submissionCases, scenarioCases, executionAllowed, bannerAllowed] = await Promise.all([
      resources.getFileCaseIds(fileId),
      reviews.getFileCaseIds(fileId),
      scenarios.getFileCaseIds(fileId),
      executions.canUserDownloadFile(fileId, userId, roles),
      magazine.canUserDownloadBanner(fileId, userId, roles),
    ]);
    if (executionAllowed || bannerAllowed) return true;
    for (const caseId of new Set([...resourceCases, ...submissionCases, ...scenarioCases])) {
      if (await research.canUserAccessCase(caseId, userId, roles)) return true;
    }
    return false;
  }
}
