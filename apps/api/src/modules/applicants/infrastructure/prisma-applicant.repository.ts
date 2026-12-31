import { Inject, Injectable } from "@nestjs/common";
import { PrismaService } from "@tstaff/database";
import { Applicant, ApplicantStatusType } from "../domain/applicant.entity.js";
import type { ApplicantFilter, ApplicantRepositoryPort } from "../application/ports/applicant.repository.port.js";

@Injectable()
export class PrismaApplicantRepository implements ApplicantRepositoryPort {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async findById(id: string): Promise<Applicant | null> {
    const raw = await this.prisma.applicant.findUnique({
      where: { id },
      include: { resumeFile: { select: { id: true, originalName: true } } },
    });
    if (!raw) return null;
    return this.toDomain(raw);
  }

  async findByPhoneNumber(phoneNumber: string): Promise<Applicant | null> {
    const raw = await this.prisma.applicant.findFirst({
      where: { phoneNumber },
    });
    if (!raw) return null;
    return this.toDomain(raw);
  }

  async findByNationalId(nationalId: string): Promise<Applicant | null> {
    const raw = await this.prisma.applicant.findFirst({
      where: { nationalId },
    });
    if (!raw) return null;
    return this.toDomain(raw);
  }

  async findByResumeFileId(fileId: string): Promise<Applicant | null> {
    const raw = await this.prisma.applicant.findFirst({ where: { resumeFileId: fileId }, include: { resumeFile: { select: { id: true, originalName: true } } } });
    return raw ? this.toDomain(raw) : null;
  }

  async save(applicant: Applicant): Promise<void> {
    const data = {
      fullName: applicant.fullName,
      nationalId: applicant.nationalId || null,
      phoneNumber: applicant.phoneNumber,
      age: applicant.age,
      provinceId: applicant.provinceId ?? null,
      city: applicant.city,
      initialSupervisorId: applicant.initialSupervisorId ?? null,
      initialSupervisorAssignedById:
        applicant.initialSupervisorAssignedById ?? null,
      initialSupervisorAssignedAt:
        applicant.initialSupervisorAssignedAt ?? null,
      createdById: applicant.createdById ?? null,
      educationLevel: applicant.educationLevel ?? null,
      fieldOfStudy: applicant.fieldOfStudy ?? null,
      status: applicant.status as any,
      notes: applicant.notes ?? null,
      rejectionReason: applicant.rejectionReason ?? null,
      archivedAt: applicant.archivedAt ?? null,
      studyDocumentIds: [...(applicant.toJSON().studyDocumentIds ?? [])],
      resumeFileId: applicant.toJSON().resumeFileId ?? null,
    };

    await this.prisma.applicant.upsert({
      where: { id: applicant.id },
      create: {
        id: applicant.id,
        ...data,
      },
      update: data,
    });
  }

  async saveTransition(next: Applicant, previous: Applicant): Promise<boolean> {
    const data = next.toJSON();
    const result = await this.prisma.applicant.updateMany({
      where: { id: previous.id, status: previous.status, updatedAt: previous.updatedAt },
      data: {
        status: data.status,
        rejectionReason: data.rejectionReason ?? null,
        archivedAt: data.archivedAt ?? null,
        studyDocumentIds: [...(data.studyDocumentIds ?? [])],
        resumeFileId: data.resumeFileId ?? null,
      },
    });
    return result.count === 1;
  }

  async assignInitialSupervisor(
    applicantId: string,
    supervisorId: string,
    assignedById: string,
    assignedAt: Date,
  ): Promise<boolean> {
    const result = await this.prisma.applicant.updateMany({
      where: { id: applicantId, initialSupervisorId: null, status: "APPROVED_PENDING_ASSIGNMENT" },
      data: {
        status: "APPROVED",
        initialSupervisorId: supervisorId,
        initialSupervisorAssignedById: assignedById,
        initialSupervisorAssignedAt: assignedAt,
      },
    });
    return result.count === 1;
  }

  async findPendingAllocationQueue(): Promise<Applicant[]> {
    const rows = await this.prisma.applicant.findMany({
      where: { status: "APPROVED_PENDING_ASSIGNMENT", initialSupervisorId: null },
      orderBy: { createdAt: "asc" },
    });
    return rows.map((row) => this.toDomain(row));
  }

  async findAll(filter?: ApplicantFilter): Promise<Applicant[]> {
    const where: any = {};
    if (filter?.provinceId) {
      where.provinceId = filter.provinceId;
    }
    if (filter?.createdById) {
      where.createdById = filter.createdById;
    }
    if (filter?.status) {
      where.status = filter.status;
    }

    const rows = await this.prisma.applicant.findMany({
      where,
      include: { resumeFile: { select: { id: true, originalName: true } } },
      orderBy: { createdAt: "desc" },
    });

    return rows.map((r) => this.toDomain(r));
  }

  private toDomain(raw: any): Applicant {
    return Applicant.reconstitute({
      id: raw.id,
      fullName: raw.fullName,
      nationalId: raw.nationalId || "",
      phoneNumber: raw.phoneNumber,
      age: raw.age,
      provinceId: raw.provinceId,
      city: raw.city,
      initialSupervisorId: raw.initialSupervisorId,
      initialSupervisorAssignedById: raw.initialSupervisorAssignedById,
      initialSupervisorAssignedAt: raw.initialSupervisorAssignedAt,
      createdById: raw.createdById,
      educationLevel: raw.educationLevel,
      fieldOfStudy: raw.fieldOfStudy,
      status: raw.status as ApplicantStatusType,
      notes: raw.notes,
      rejectionReason: raw.rejectionReason,
      archivedAt: raw.archivedAt,
      studyDocumentIds: raw.studyDocumentIds ?? [],
      resumeFileId: raw.resumeFileId ?? null,
      resumeFileName: raw.resumeFile?.originalName ?? null,
      createdAt: raw.createdAt,
      updatedAt: raw.updatedAt,
    });
  }
}
