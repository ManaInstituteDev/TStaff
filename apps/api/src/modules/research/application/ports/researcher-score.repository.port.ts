import type { ResearcherScore } from "../../domain/researcher-score.entity.js";

export const RESEARCHER_SCORE_REPOSITORY = Symbol("RESEARCHER_SCORE_REPOSITORY");

export interface ResearcherScoreRepositoryPort {
  findByUserId(userId: string): Promise<ResearcherScore | null>;
  findByUserIds(userIds: string[]): Promise<ResearcherScore[]>;
  save(score: ResearcherScore): Promise<void>;
}
