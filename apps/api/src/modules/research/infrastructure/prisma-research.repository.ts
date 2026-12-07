import { Inject, Injectable } from "@nestjs/common";
import { PrismaService } from "@tstaff/database";
import { ResearchCase } from "../domain/research-case.entity.js";
import { StageInstance } from "../domain/stage-instance.entity.js";
import { StaleRevisionError } from "../domain/research-errors.js";
import type { ResearchRepositoryPort } from "../application/ports/research.repository.port.js";

@Injectable()
export class PrismaResearchRepository implements ResearchRepositoryPort {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async lockProjectNumbering(researcherId: string): Promise<void> {
    await this.prisma.$queryRaw`SELECT 1::integer FROM pg_advisory_xact_lock(hashtext('research-code:' || ${researcherId}))`;
  }

  async lockCase(id: string): Promise<void> {
    await this.prisma.$queryRaw`SELECT id FROM research_cases WHERE id = ${id} FOR UPDATE`;
  }

  async create(researchCase: ResearchCase): Promise<void> {
    await this.prisma.runInTransaction(async () => {
      await this.prisma.researchCase.create({
        data: {
          id: researchCase.id,
          title: researchCase.title,
          code: researchCase.code,
          subject: researchCase.subject,
          researcherId: researchCase.researcherId ?? null,
          status: researchCase.status as any,
          version: researchCase.version,
        },
      });

      for (const stage of researchCase.stages) {
        await this.prisma.stageInstance.create({
          data: {
            id: stage.id,
            researchCaseId: stage.researchCaseId,
            stageType: stage.stageType as any,
            status: stage.status as any,
            version: stage.version,
          },
        });
      }
    });
  }

  async findById(id: string): Promise<ResearchCase | null> {
    const raw = await this.prisma.researchCase.findUnique({
      where: { id },
      include: { stages: true },
    });
    if (!raw) return null;

    return this.toDomain(raw);
  }

  async findByCode(code: string): Promise<ResearchCase | null> {
    const raw = await this.prisma.researchCase.findUnique({
      where: { code },
      include: { stages: true },
    });
    if (!raw) return null;

    return this.toDomain(raw);
  }

  async saveWithVersionCheck(
    researchCase: ResearchCase,
    expectedVersion: number,
  ): Promise<void> {
    await this.prisma.runInTransaction(async () => {
      // Optimistic concurrency CAS check
      const result = await this.prisma.researchCase.updateMany({
        where: {
          id: researchCase.id,
          version: expectedVersion,
        },
        data: {
          title: researchCase.title,
          subject: researchCase.subject,
          researcherId: researchCase.researcherId ?? null,
          status: researchCase.status as any,
          version: researchCase.version,
        },
      });

      if (result.count === 0) {
        const current = await this.prisma.researchCase.findUnique({
          where: { id: researchCase.id },
        });
        throw new StaleRevisionError(current?.version ?? 0, expectedVersion);
      }

      // Update stage instances
      for (const stage of researchCase.stages) {
        await this.prisma.stageInstance.upsert({
          where: {
            researchCaseId_stageType: {
              researchCaseId: stage.researchCaseId,
              stageType: stage.stageType as any,
            },
          },
          create: {
            id: stage.id,
            researchCaseId: stage.researchCaseId,
            stageType: stage.stageType as any,
            status: stage.status as any,
            version: stage.version,
          },
          update: {
            status: stage.status as any,
            version: stage.version,
            updatedAt: new Date(stage.toJSON().updatedAt),
          },
        });
      }
    });
  }

  async findAll(researcherIds?: string[]): Promise<ResearchCase[]> {
    const rawList = await this.prisma.researchCase.findMany({
      ...(researcherIds ? { where: { researcherId: { in: researcherIds } } } : {}),
      include: { stages: true },
    });

    return rawList.map((raw) => this.toDomain(raw));
  }

  async findStageInstanceById(
    stageId: string,
  ): Promise<{
    id: string;
    researchCaseId: string;
    stageType: any;
    status: any;
    version: number;
  } | null> {
    const raw = await this.prisma.stageInstance.findUnique({
      where: { id: stageId },
    });
    if (!raw) return null;
    return {
      id: raw.id,
      researchCaseId: raw.researchCaseId,
      stageType: raw.stageType,
      status: raw.status,
      version: raw.version,
    };
  }

  private toDomain(raw: {
    id: string;
    title: string;
    code: string;
    subject: string;
    researcherId: string | null;
    status: any;
    version: number;
    createdAt: Date;
    updatedAt: Date;
    stages: Array<{
      id: string;
      researchCaseId: string;
      stageType: any;
      status: any;
      version: number;
      createdAt: Date;
      updatedAt: Date;
    }>;
  }): ResearchCase {
    const stages = raw.stages.map((s) =>
      StageInstance.reconstruct({
        id: s.id,
        researchCaseId: s.researchCaseId,
        stageType: s.stageType,
        status: s.status,
        version: s.version,
        createdAt: s.createdAt,
        updatedAt: s.updatedAt,
      }),
    );

    return ResearchCase.reconstruct({
      id: raw.id,
      title: raw.title,
      code: raw.code,
      subject: raw.subject,
      researcherId: raw.researcherId,
      status: raw.status,
      version: raw.version,
      stages,
      createdAt: raw.createdAt,
      updatedAt: raw.updatedAt,
    });
  }
}
