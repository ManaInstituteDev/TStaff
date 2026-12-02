import { BadRequestException, ConflictException, Inject, Injectable } from "@nestjs/common";
import { PrismaService } from "@tstaff/database";
import type { OrganizationRepositoryPort } from "../application/ports/organization.repository.port.js";

@Injectable()
export class PrismaOrganizationRepository implements OrganizationRepositoryPort {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}
  provinces() { return this.prisma.province.findMany({ orderBy: { name: "asc" } }); }
  async provinceIds(managerId: string) {
    return (await this.prisma.provincialScope.findMany({ where: { managerId, revokedAt: null }, select: { provinceId: true } })).map((row) => row.provinceId);
  }
  async hasUserGrant(managerId: string, userId: string) {
    return !!(await this.prisma.userManagerGrant.findFirst({ where: { managerId, userId, revokedAt: null } }));
  }
  async setProvinceScope(managerId: string, provinceId: string, actorId: string, active: boolean) {
    await this.prisma.provincialScope.upsert({
      where: { managerId_provinceId: { managerId, provinceId } },
      create: { managerId, provinceId, assignedById: actorId, revokedAt: active ? null : new Date() },
      update: { assignedById: actorId, assignedAt: new Date(), revokedAt: active ? null : new Date() },
    });
  }
  async setUserGrant(managerId: string, userId: string, actorId: string, active: boolean) {
    await this.prisma.userManagerGrant.upsert({
      where: { managerId_userId: { managerId, userId } },
      create: { managerId, userId, assignedById: actorId, revokedAt: active ? null : new Date() },
      update: { assignedById: actorId, assignedAt: new Date(), revokedAt: active ? null : new Date() },
    });
  }
  scopes(managerId?: string) {
    return this.prisma.provincialScope.findMany({ where: managerId ? { managerId } : {}, orderBy: { assignedAt: "desc" } });
  }
  userGrants(managerId?: string) {
    return this.prisma.userManagerGrant.findMany({
      where: { ...(managerId ? { managerId } : {}), revokedAt: null },
      orderBy: { assignedAt: "desc" },
    });
  }
  async getProvincialManagerAssignment(userId: string) {
    const row = await this.prisma.provincialManagerAssignment.findFirst({
      where: { userId, revokedAt: null },
      include: { manager: { include: { profile: true } } },
    });
    if (!row) return null;
    return {
      userId: row.userId,
      managerId: row.managerId,
      managerName: row.manager.profile
        ? `${row.manager.profile.firstName} ${row.manager.profile.lastName}`.trim()
        : "مدیر استانی",
      phoneNumber: row.manager.phoneNumber,
      assignedById: row.assignedById,
      assignedAt: row.assignedAt,
    };
  }
  async listEligibleProvincialManagers(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { applicant: { select: { provinceId: true } } },
    });
    const provinceId = user?.applicant?.provinceId;
    if (!provinceId) return [];
    const managers = await this.prisma.user.findMany({
      where: {
        isActive: true,
        userRoles: { some: { role: { name: "PROVINCIAL_DIRECTOR" } } },
        provincialScopes: { some: { provinceId, revokedAt: null } },
      },
      include: { profile: true },
      orderBy: { createdAt: "asc" },
    });
    return managers.map((manager) => ({
      id: manager.id,
      fullName: manager.profile
        ? `${manager.profile.firstName} ${manager.profile.lastName}`.trim()
        : "مدیر استانی",
      phoneNumber: manager.phoneNumber,
    }));
  }
  async assignProvincialManager(userId: string, managerId: string, actorId: string) {
    await this.prisma.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${userId}))`;
    const eligible = await this.listEligibleProvincialManagers(userId);
    if (!eligible.some((manager) => manager.id === managerId)) {
      throw new BadRequestException("مدیر استانی باید فعال و دارای قلمرو معتبر برای استان کاربر باشد");
    }
    const current = await this.prisma.provincialManagerAssignment.findFirst({
      where: { userId, revokedAt: null },
    });
    if (current?.managerId === managerId) return;
    if (current) {
      await this.prisma.provincialManagerAssignment.update({
        where: { id: current.id },
        data: { revokedAt: new Date() },
      });
    }
    await this.prisma.provincialManagerAssignment.upsert({
      where: { userId_managerId: { userId, managerId } },
      create: { userId, managerId, assignedById: actorId },
      update: { assignedById: actorId, assignedAt: new Date(), revokedAt: null },
    });
  }
  async assignInitialProvincialManager(userId: string, managerId: string, provinceId: string) {
    await this.prisma.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${userId}))`;
    const manager = await this.prisma.user.findFirst({
      where: {
        id: managerId,
        isActive: true,
        userRoles: { some: { role: { name: "PROVINCIAL_DIRECTOR" } } },
        provincialScopes: { some: { provinceId, revokedAt: null } },
      },
      select: { id: true },
    });
    if (!manager) throw new BadRequestException("مدیر معرفی‌کننده فعال نیست یا برای استان پرونده قلمرو معتبر ندارد");
    const current = await this.prisma.provincialManagerAssignment.findFirst({
      where: { userId, revokedAt: null },
    });
    if (current) {
      if (current.managerId !== managerId) {
        throw new ConflictException("حساب کاربر از قبل مدیر استانی دیگری دارد");
      }
      return;
    }
    await this.prisma.provincialManagerAssignment.upsert({
      where: { userId_managerId: { userId, managerId } },
      create: { userId, managerId, assignedById: managerId },
      update: { assignedById: managerId, assignedAt: new Date(), revokedAt: null },
    });
  }
}
