import { Inject, Injectable } from "@nestjs/common";
import { PrismaService } from "@tstaff/database";
import { ResearcherScore } from "../domain/researcher-score.entity.js";
import type { ResearcherScoreRepositoryPort } from "../application/ports/researcher-score.repository.port.js";

@Injectable()
export class PrismaResearcherScoreRepository implements ResearcherScoreRepositoryPort {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async findByUserId(userId: string): Promise<ResearcherScore | null> {
    const row = await this.prisma.researcherScore.findUnique({ where: { userId } });
    return row ? ResearcherScore.create(row.userId, row.supervisorId, row.score, row.updatedAt) : null;
  }

  async findByUserIds(userIds: string[]): Promise<ResearcherScore[]> {
    if (!userIds.length) return [];
    const rows = await this.prisma.researcherScore.findMany({ where: { userId: { in: userIds } } });
    return rows.map((row) => ResearcherScore.create(row.userId, row.supervisorId, row.score, row.updatedAt));
  }

  async save(score: ResearcherScore): Promise<void> {
    await this.prisma.researcherScore.upsert({
      where: { userId: score.userId },
      create: { userId: score.userId, supervisorId: score.supervisorId, score: score.score },
      update: { score: score.score },
    });
  }
}
