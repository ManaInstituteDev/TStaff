import { ResearchCase } from "../../domain/research-case.entity.js";
import type { StageType, StageStatus } from "@tstaff/contracts";

export interface StageInstanceDto {
  id: string;
  researchCaseId: string;
  stageType: StageType;
  status: StageStatus;
  version: number;
}

export interface ResearchRepositoryPort {
  findById(id: string): Promise<ResearchCase | null>;
  findByCode(code: string): Promise<ResearchCase | null>;
  lockProjectNumbering?(researcherId: string): Promise<void>;
  lockCase?(id: string): Promise<void>;
  create(researchCase: ResearchCase): Promise<void>;
  saveWithVersionCheck(
    researchCase: ResearchCase,
    expectedVersion: number,
  ): Promise<void>;
  findAll(researcherIds?: string[]): Promise<ResearchCase[]>;
  findStageInstanceById(stageId: string): Promise<StageInstanceDto | null>;
}
