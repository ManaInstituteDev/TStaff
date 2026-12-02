import { Inject, Injectable, Optional } from "@nestjs/common";
import { AssignmentsService } from "../../assignments/application/assignments.service.js";
import type { DirectoryUserDto } from "@tstaff/contracts";
import { ApplicantsService } from "../../applicants/application/applicants.service.js";
import { ProvincialApplicantScope } from "../../applicants/application/provincial-applicant-scope.js";
import { ApplicantNotFoundError } from "../../applicants/domain/applicant-errors.js";
import { IdentityService } from "../../identity/application/identity.service.js";
import { UserNotFoundError } from "../../identity/domain/user-errors.js";
import { OrganizationService } from "../../organization/application/organization.service.js";

type ContactAccount = {
  id: string;
  roles?: string[];
  role?: string | null;
  isActive: boolean;
  applicantId?: string | null;
};

type ApplicantRecord = {
  id: string;
  createdById?: string | null;
  provinceId?: string | null;
  status: string;
};

type ContactScope = {
  canRead(managerId: string, applicant: ApplicantRecord): Promise<boolean>;
  list(managerId: string): Promise<ApplicantRecord[]>;
};

type ContactIdentity = {
  getById(id: string): Promise<{ toJSON(): ContactAccount }>;
  getUsersByApplicantIds(
    applicantIds: string[],
  ): Promise<Array<{ id: string; isActive: boolean }>>;
};

function hasRole(account: ContactAccount, role: string) {
  return account.roles?.includes(role) || account.role === role;
}

function isTrainee(account: ContactAccount) {
  return hasRole(account, "APPRENTICE") || hasRole(account, "INTERN");
}

function isStaff(account: ContactAccount) {
  return (
    hasRole(account, "TRACKING_DIRECTOR") ||
    hasRole(account, "SUPPORT_DIRECTOR")
  );
}

@Injectable()
export class ProvincialMessagingPolicy {
  constructor(
    @Inject(IdentityService) private readonly identity: ContactIdentity,
    @Inject(ApplicantsService)
    private readonly applicants: {
      getById(id: string): Promise<ApplicantRecord>;
    },
    @Inject(ProvincialApplicantScope) private readonly scope: ContactScope,
    @Optional() @Inject(AssignmentsService)
    private readonly assignments?: Pick<AssignmentsService, "getSupervisorsForUser" | "isSupervisorAssignedToUser">,
    @Optional() @Inject(OrganizationService)
    private readonly organization?: Pick<OrganizationService, "getProvincialManagerAssignment">,
  ) {}

  async canChat(
    firstId: string,
    secondId: string,
  ): Promise<boolean | undefined> {
    const [first, second] = await Promise.all([
      this.getAccount(firstId),
      this.getAccount(secondId),
    ]);
    if (!first?.isActive || !second?.isActive || firstId === secondId) return false;
    if (isTrainee(first) || isTrainee(second)) {
      const [trainee, peer] = isTrainee(first) ? [first, second] : [second, first];
      if (isTrainee(peer)) return false;
      if (hasRole(peer, "SUPPORT_DIRECTOR")) return true;
      if (hasRole(peer, "SCIENTIFIC_SUPERVISOR")) {
        return await this.assignments?.isSupervisorAssignedToUser(trainee.id, peer.id) ?? false;
      }
      if (!hasRole(peer, "PROVINCIAL_DIRECTOR")) return false;
      const currentManager = await this.organization?.getProvincialManagerAssignment(trainee.id);
      return currentManager?.managerId === peer.id;
    }
    const firstIsProvincial = first && hasRole(first, "PROVINCIAL_DIRECTOR");
    const secondIsProvincial = second && hasRole(second, "PROVINCIAL_DIRECTOR");
    if (!firstIsProvincial && !secondIsProvincial) return undefined;
    if (!first?.isActive || !second?.isActive) return false;
    if (
      (firstIsProvincial && isStaff(second)) ||
      (secondIsProvincial && isStaff(first))
    )
      return true;

    const [manager, member] = firstIsProvincial
      ? [first, second]
      : [second, first];
    const applicant = await this.getApplicant(member.applicantId);
    return this.isRegisteredMember(manager.id, applicant);
  }

  async contactIds(
    userId: string,
    directory: DirectoryUserDto[],
    relatedIds: Set<string>,
  ): Promise<Set<string>> {
    const account = await this.getAccount(userId);
    if (account && isTrainee(account)) {
      const [provincialManager, supervisors] = await Promise.all([
        this.organization?.getProvincialManagerAssignment(userId),
        this.assignments?.getSupervisorsForUser(userId) ?? [],
      ]);
      const activeSupervisors = new Set(supervisors.filter((item) => !item.revokedAt).map(({ supervisorId }) => supervisorId));
      return new Set(directory.filter((peer) =>
        !isTrainee(peer) && (hasRole(peer, "SUPPORT_DIRECTOR") ||
          (hasRole(peer, "SCIENTIFIC_SUPERVISOR") && activeSupervisors.has(peer.id)) ||
          (hasRole(peer, "PROVINCIAL_DIRECTOR") && peer.id === provincialManager?.managerId)),
      ).map(({ id }) => id));
    }
    const provincial = account && hasRole(account, "PROVINCIAL_DIRECTOR");
    if (provincial) {
      const records = await this.scope.list(userId);
      const ids = records.flatMap(({ id, status, createdById }) =>
        status === "APPROVED" && createdById === userId ? [id] : [],
      );
      const members = await this.identity.getUsersByApplicantIds(ids);
      const currentAssignments = await Promise.all(
        members.map((member) => this.organization?.getProvincialManagerAssignment(member.id)),
      );
      return new Set([
        ...members
          .filter(({ isActive }, index) => isActive && currentAssignments[index]?.managerId === userId)
          .map(({ id }) => id),
        ...directory.filter(isStaff).map(({ id }) => id),
      ]);
    }
    const currentManager = account && isTrainee(account)
      ? await this.organization?.getProvincialManagerAssignment(account.id)
      : null;
    const managerId = currentManager?.managerId;
    const canMessageRegistrar = Boolean(managerId);
    return new Set(
      directory
        .filter((peer) =>
          hasRole(peer, "PROVINCIAL_DIRECTOR")
            ? Boolean(account && isStaff(account)) ||
              (canMessageRegistrar && peer.id === managerId)
            : relatedIds.has(peer.id) && (!isTrainee(peer) || Boolean(account && (
              hasRole(account, "SUPPORT_DIRECTOR") || hasRole(account, "SCIENTIFIC_SUPERVISOR")
            ))),
        )
        .map(({ id }) => id),
    );
  }

  private async isRegisteredMember(
    managerId: string,
    applicant: ApplicantRecord | null,
  ) {
    return (
      applicant?.status === "APPROVED" &&
      this.scope.canRead(managerId, applicant)
    );
  }

  private async getAccount(id: string) {
    try {
      return (await this.identity.getById(id)).toJSON();
    } catch (error) {
      if (error instanceof UserNotFoundError) return null;
      throw error;
    }
  }

  private async getApplicant(id?: string | null) {
    if (!id) return null;
    try {
      return await this.applicants.getById(id);
    } catch (error) {
      if (error instanceof ApplicantNotFoundError) return null;
      throw error;
    }
  }
}
