import { BadRequestException, Inject, Injectable, Optional } from "@nestjs/common";
import { ORGANIZATION_REPOSITORY, type OrganizationRepositoryPort } from "./ports/organization.repository.port.js";
import { NotificationsService } from "../../notifications/application/notifications.service.js";
import { AuditService } from "../../audit/application/audit.service.js";
import { TRANSACTION_RUNNER, type TransactionRunner } from "../../../platform/transactions/transaction-runner.js";

@Injectable()
export class OrganizationService {
  constructor(
    @Inject(ORGANIZATION_REPOSITORY) private readonly repository: OrganizationRepositoryPort,
    @Optional() @Inject(AuditService) private readonly audit?: AuditService,
    @Optional() @Inject(TRANSACTION_RUNNER) private readonly transactions?: TransactionRunner,
    @Optional() @Inject(NotificationsService) private readonly notifications?: NotificationsService,
  ) {}
  provinces() { return this.repository.provinces(); }
  provinceIds(managerId: string) { return this.repository.provinceIds(managerId); }
  scopes(managerId?: string) { return this.repository.scopes(managerId); }
  userGrants(managerId?: string) { return this.repository.userGrants?.(managerId) ?? Promise.resolve([]); }
  getProvincialManagerAssignment(userId: string) { return this.repository.getProvincialManagerAssignment?.(userId) ?? Promise.resolve(null); }
  listEligibleProvincialManagers(userId: string) { return this.repository.listEligibleProvincialManagers?.(userId) ?? Promise.resolve([]); }
  async assignProvincialManager(userId: string, managerId: string, actorId: string) {
    if (!this.repository.assignProvincialManager) throw new Error("Provincial manager assignments are unavailable");
    await this.atomic(async () => {
      await this.repository.assignProvincialManager!(userId, managerId, actorId);
      await this.audit?.recordEvent({ aggregateType: "User", aggregateId: userId, actorId, action: "PROVINCIAL_MANAGER_REASSIGNED", payload: { managerId } });
      await this.notifications?.createNotification({
        userId, type: "PROVINCIAL_MANAGER_REASSIGNED", title: "تغییر مدیر استانی",
        body: "مدیر استانی جدید برای حساب شما ثبت شد.", isCritical: true,
      });
    });
  }
  async assignInitialProvincialManager(userId: string, managerId: string, provinceId: string) {
    if (!this.repository.assignInitialProvincialManager) throw new Error("Initial provincial manager assignments are unavailable");
    await this.atomic(async () => {
      await this.repository.assignInitialProvincialManager!(userId, managerId, provinceId);
      await this.audit?.recordEvent({ aggregateType: "User", aggregateId: userId, actorId: managerId, action: "PROVINCIAL_MANAGER_ASSIGNED", payload: { managerId } });
    });
  }
  hasUserGrant(managerId: string, userId: string) { return this.repository.hasUserGrant(managerId, userId); }
  async canAccessProvince(managerId: string, provinceId: string | null) {
    return !!provinceId && (await this.provinceIds(managerId)).includes(provinceId);
  }
  async resolveProvinceId(name: string | null): Promise<string | null> {
    if (!name) return null;
    const normalize = (value: string) => value.normalize("NFKC").replace(/ي/g, "ی").replace(/ك/g, "ک").replace(/[\s‌]+/g, "").replace(/^استان/, "");
    return (await this.provinces()).find((province) => province.id === name || normalize(province.name) === normalize(name))?.id ?? null;
  }
  async setProvinceScope(managerId: string, provinceId: string, actorId: string, active: boolean) {
    if (!(await this.provinces()).some((province) => province.id === provinceId)) throw new BadRequestException("استان معتبر نیست");
    return this.atomic(async () => {
      await this.repository.setProvinceScope(managerId, provinceId, actorId, active);
      await this.audit?.recordEvent({ aggregateType: "ProvincialScope", aggregateId: managerId, actorId, action: active ? "SCOPE_ASSIGNED" : "SCOPE_REVOKED", payload: { provinceId } });
    });
  }
  async setUserGrant(managerId: string, userId: string, actorId: string, active: boolean) {
    return this.atomic(async () => {
      await this.repository.setUserGrant(managerId, userId, actorId, active);
      await this.audit?.recordEvent({ aggregateType: "UserManagerGrant", aggregateId: userId, actorId, action: active ? "USER_GRANT_ASSIGNED" : "USER_GRANT_REVOKED", payload: { managerId } });
    });
  }
  private atomic<T>(operation: () => Promise<T>) { return this.transactions ? this.transactions.run(operation) : operation(); }
}
