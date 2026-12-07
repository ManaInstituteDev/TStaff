import { Inject, Injectable } from "@nestjs/common";
import { PrismaService } from "@tstaff/database";
import {
  CannotRemoveMainSupervisorWithoutReplacementError,
  InvalidScientificSupervisorError,
  InvalidTraineeAssignmentTargetError,
  DifferentLifetimeSupervisorError,
  ResearchOwnerRequiredError,
} from "../domain/assignment-errors.js";
import { ResearchAssignment } from "../domain/assignment.entity.js";
import type {
  AssignedTraineeRecord,
  AssignmentRepositoryPort,
  CaseSupervisorRecord,
  SupervisorAssignmentRecord,
} from "../application/ports/assignment.repository.port.js";

@Injectable()
export class PrismaAssignmentRepository implements AssignmentRepositoryPort {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async isSupervisorAssignedToCase(
    caseId: string,
    supervisorId: string,
  ): Promise<boolean> {
    return (
      (await this.prisma.researchAssignment.count({
        where: {
          researchCaseId: caseId,
          userId: supervisorId,
          isActive: true,
          role: "MAIN_SUPERVISOR",
        },
      })) > 0
    );
  }

  async getCaseIdsForSupervisor(supervisorId: string): Promise<string[]> {
    const rows = await this.prisma.researchAssignment.findMany({
      where: { userId: supervisorId, isActive: true, role: "MAIN_SUPERVISOR" },
      select: { researchCaseId: true },
    });
    return rows.map((row) => row.researchCaseId);
  }

  async listCaseSupervisors(caseId: string): Promise<CaseSupervisorRecord[]> {
    const rows = await this.prisma.researchAssignment.findMany({
      where: {
        researchCaseId: caseId,
        role: { in: ["MAIN_SUPERVISOR", "COLLABORATOR_SUPERVISOR"] },
      },
      orderBy: [{ role: "asc" }, { assignedAt: "asc" }],
    });
    if (rows.length === 0) return [];
    const users = await this.prisma.user.findMany({
      where: { id: { in: rows.map((row) => row.userId) } },
      include: { profile: true },
    });
    const byId = new Map(users.map((user) => [user.id, user]));
    return rows.map((row) => {
      const user = byId.get(row.userId);
      const fullName = user?.profile
        ? `${user.profile.firstName} ${user.profile.lastName}`.trim()
        : "مدیر علمی";
      return {
        id: row.id,
        researchCaseId: row.researchCaseId,
        userId: row.userId,
        fullName,
        phoneNumber: user?.phoneNumber ?? "",
        role: row.role as "MAIN_SUPERVISOR" | "COLLABORATOR_SUPERVISOR",
        isActive: row.isActive,
        assignedAt: row.assignedAt,
      };
    });
  }

  async assignToCase(input: {
    researchCaseId: string;
    userId: string;
    role: "MAIN_SUPERVISOR" | "COLLABORATOR_SUPERVISOR";
  }): Promise<void> {
    ResearchAssignment.validateCanAssign(input.role, []);
    if (!(await this.isScientificSupervisor(input.userId)))
      throw new InvalidScientificSupervisorError();
    await this.prisma.runInTransaction(async () => {
      await this.prisma.$queryRaw`SELECT 1::integer FROM pg_advisory_xact_lock(hashtext(${input.researchCaseId}))`;
      const researchCase = await this.prisma.researchCase.findUnique({
        where: { id: input.researchCaseId },
        select: { researcherId: true },
      });
      if (!researchCase) throw new Error("Research case not found");
      if (!researchCase.researcherId) throw new ResearchOwnerRequiredError();
      const ownerAssignment = await this.prisma.scientificSupervisorAssignment.findFirst(
        { where: { userId: researchCase.researcherId } },
      );
      if (ownerAssignment?.supervisorId !== input.userId)
        throw new DifferentLifetimeSupervisorError();
      const rows = await this.prisma.researchAssignment.findMany({
        where: { researchCaseId: input.researchCaseId, isActive: true },
      });
      if (
        rows.some(
          (row) => row.userId === input.userId && row.role === input.role,
        )
      )
        return;
      ResearchAssignment.validateCanAssign(
        input.role,
        rows.map((row) => ResearchAssignment.reconstruct(row)),
      );
      await this.prisma.researchAssignment.create({
        data: { id: crypto.randomUUID(), ...input },
      });
    });
  }

  async replaceMainSupervisorOnCase(
    caseId: string,
    supervisorId: string,
  ): Promise<void> {
    if (!(await this.isScientificSupervisor(supervisorId)))
      throw new InvalidScientificSupervisorError();
    await this.prisma.runInTransaction(async () => {
      await this.prisma.$queryRaw`SELECT 1::integer FROM pg_advisory_xact_lock(hashtext(${caseId}))`;
      const researchCase = await this.prisma.researchCase.findUnique({
        where: { id: caseId },
        select: { researcherId: true },
      });
      if (!researchCase?.researcherId) throw new ResearchOwnerRequiredError();
      const ownerAssignment = await this.prisma.scientificSupervisorAssignment.findFirst(
        { where: { userId: researchCase.researcherId } },
      );
      if (ownerAssignment?.supervisorId !== supervisorId)
        throw new DifferentLifetimeSupervisorError();
      const current = await this.prisma.researchAssignment.findFirst({
        where: {
          researchCaseId: caseId,
          role: "MAIN_SUPERVISOR",
          isActive: true,
        },
      });
      if (current?.userId === supervisorId) return;
      if (current) throw new DifferentLifetimeSupervisorError();
      await this.prisma.researchAssignment.create({
        data: {
          id: crypto.randomUUID(),
          researchCaseId: caseId,
          userId: supervisorId,
          role: "MAIN_SUPERVISOR",
          isActive: true,
        },
      });
    });
  }

  async revokeFromUser(userId: string, supervisorId: string): Promise<void> {
    await this.prisma.scientificSupervisorAssignment.updateMany({
      where: { userId, supervisorId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async revokeFromCase(caseId: string, supervisorId: string): Promise<void> {
    const active = await this.prisma.researchAssignment.findFirst({
      where: { researchCaseId: caseId, userId: supervisorId, isActive: true },
    });
    if (active?.role === "MAIN_SUPERVISOR") {
      throw new CannotRemoveMainSupervisorWithoutReplacementError();
    }
    await this.prisma.researchAssignment.updateMany({
      where: {
        researchCaseId: caseId,
        userId: supervisorId,
        isActive: true,
        role: "COLLABORATOR_SUPERVISOR",
      },
      data: { isActive: false, unassignedAt: new Date() },
    });
  }

  async isIntern(userId: string): Promise<boolean> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { stage: true, isActive: true },
    });
    return user?.stage === "INTERN" && user.isActive;
  }

  async assignToUser(input: {
    userId: string;
    supervisorId: string;
    assignedById: string;
  }): Promise<void> {
    if (!(await this.isScientificSupervisor(input.supervisorId)))
      throw new InvalidScientificSupervisorError();
    const trainee = await this.prisma.user.findUnique({
      where: { id: input.userId },
      include: { userRoles: { include: { role: true } } },
    });
    const managerRoles = new Set([
      "TRACKING_DIRECTOR",
      "PROVINCIAL_DIRECTOR",
      "SCIENTIFIC_SUPERVISOR",
      "SUPPORT_DIRECTOR",
      "SYSTEM_ADMIN",
    ]);
    if (
      !trainee ||
      trainee.userRoles.some((entry) => managerRoles.has(entry.role.name))
    )
      throw new InvalidTraineeAssignmentTargetError();

    // Serialize assignments per trainee, including historical revoked assignments.
    await this.prisma.runInTransaction(async () => {
      await this.prisma.$queryRaw`SELECT 1::integer FROM pg_advisory_xact_lock(hashtext(${input.userId}))`;
      const differentSupervisor =
        await this.prisma.scientificSupervisorAssignment.findFirst({
          where: {
            userId: input.userId,
            supervisorId: { not: input.supervisorId },
          },
        });
      if (differentSupervisor) throw new DifferentLifetimeSupervisorError();
      const activeCount = await this.prisma.scientificSupervisorAssignment.count({
        where: { userId: input.userId, revokedAt: null },
      });
      const existing = await this.prisma.scientificSupervisorAssignment.findUnique({
        where: {
          userId_supervisorId: {
            userId: input.userId,
            supervisorId: input.supervisorId,
          },
        },
      });
      const isPrimary =
        existing?.revokedAt === null ? existing.isPrimary : activeCount === 0;
      await this.prisma.scientificSupervisorAssignment.upsert({
        where: {
          userId_supervisorId: {
            userId: input.userId,
            supervisorId: input.supervisorId,
          },
        },
        create: { ...input, isPrimary },
        update: {
          revokedAt: null,
          assignedById: input.assignedById,
          assignedAt: new Date(),
          isPrimary,
        },
      });
    });
  }

  async listSupervisorsForUser(
    userId: string,
  ): Promise<SupervisorAssignmentRecord[]> {
    const rows = await this.prisma.scientificSupervisorAssignment.findMany({
      where: { userId },
      include: { supervisor: { include: { profile: true } } },
      orderBy: { assignedAt: "asc" },
    });
    return rows.map((row) => ({
      id: row.id,
      userId: row.userId,
      supervisorId: row.supervisorId,
      supervisorName: row.supervisor.profile
        ? `${row.supervisor.profile.firstName} ${row.supervisor.profile.lastName}`.trim()
        : "مدیر علمی",
      phoneNumber: row.supervisor.phoneNumber,
      isPrimary: row.isPrimary,
      assignedAt: row.assignedAt,
      revokedAt: row.revokedAt,
    }));
  }

  async listUsersForSupervisor(
    supervisorId: string,
  ): Promise<AssignedTraineeRecord[]> {
    const rows = await this.prisma.scientificSupervisorAssignment.findMany({
      where: { supervisorId, revokedAt: null },
      include: { trainee: { include: { profile: true } } },
      orderBy: { assignedAt: "asc" },
    });
    return rows.map(({ trainee }) => ({
      id: trainee.id,
      fullName: trainee.profile
        ? `${trainee.profile.firstName} ${trainee.profile.lastName}`.trim()
        : "کاربر",
      stage: trainee.stage,
      phoneNumber: trainee.phoneNumber,
    }));
  }

  async isSupervisorAssignedToUser(
    userId: string,
    supervisorId: string,
  ): Promise<boolean> {
    const count = await this.prisma.scientificSupervisorAssignment.count({
      where: { userId, supervisorId, revokedAt: null },
    });
    return count > 0;
  }

  async isScientificSupervisor(userId: string): Promise<boolean> {
    return (
      (await this.prisma.userRole.count({
        where: {
          userId,
          user: { isActive: true },
          role: { name: "SCIENTIFIC_SUPERVISOR" },
        },
      })) > 0
    );
  }
}
