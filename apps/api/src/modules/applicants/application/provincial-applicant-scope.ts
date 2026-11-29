import { Inject, Injectable, forwardRef } from "@nestjs/common";
import { OrganizationService } from "../../organization/application/organization.service.js";
import { ResourceBankService } from "../../resources/application/resource-bank.service.js";
import type { Applicant } from "../domain/applicant.entity.js";
import { ApplicantsService } from "./applicants.service.js";

type ApplicantAccess = Pick<Applicant, "id" | "createdById" | "provinceId">;

@Injectable()
export class ProvincialApplicantScope {
  constructor(
    @Inject(ApplicantsService)
    private readonly applicants: Pick<ApplicantsService, "list">,
    @Inject(OrganizationService)
    private readonly organization: Pick<OrganizationService, "provinceIds">,
    @Inject(forwardRef(() => ResourceBankService))
    private readonly resourceBank: Pick<
      ResourceBankService,
      "canReadApplicant"
    >,
  ) {}

  async list(managerId: string): Promise<Applicant[]> {
    const [applicants, provinceIds] = await Promise.all([
      this.applicants.list({ createdById: managerId }),
      this.organization.provinceIds(managerId),
    ]);
    const provinces = new Set(provinceIds);
    const allowed = await Promise.all(
      applicants.map(async (applicant) =>
        (await this.canRead(managerId, applicant, provinces))
          ? applicant
          : null,
      ),
    );
    return allowed.filter(
      (applicant): applicant is Applicant => applicant !== null,
    );
  }

  async canRead(
    managerId: string,
    applicant: ApplicantAccess,
    provinces?: ReadonlySet<string>,
  ): Promise<boolean> {
    if (applicant.createdById !== managerId) return false;
    const allowed =
      provinces ?? new Set(await this.organization.provinceIds(managerId));
    return (
      Boolean(applicant.provinceId && allowed.has(applicant.provinceId)) ||
      this.resourceBank.canReadApplicant(managerId, applicant.id)
    );
  }
}
