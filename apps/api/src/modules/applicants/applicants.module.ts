import { forwardRef, Module } from "@nestjs/common";
import { ApplicantsController } from "./presentation/applicants.controller.js";
import {
  ApplicantsService,
  APPLICANT_REPOSITORY,
  APPLICANT_APPROVED_HOOK,
  type ApplicantApprovedHook,
} from "./application/applicants.service.js";
import { PrismaApplicantRepository } from "./infrastructure/prisma-applicant.repository.js";
import { IdentityModule, IdentityService } from "../identity/index.js";
import { AssignmentsModule } from "../assignments/assignments.module.js";
import { OrganizationModule } from "../organization/organization.module.js";
import { OrganizationService } from "../organization/application/organization.service.js";
import { ResourcesModule } from "../resources/resources.module.js";
import { NotificationsModule } from "../notifications/notifications.module.js";
import { AuditModule } from "../audit/audit.module.js";
import { ProvincialApplicantScope } from "./application/provincial-applicant-scope.js";
import { FilesModule } from "../files/files.module.js";

class IdentityApprovedHookAdapter implements ApplicantApprovedHook {
  constructor(
    private readonly identityService: IdentityService,
    private readonly organizationService: OrganizationService,
  ) {}
  async onApplicantApproved(applicant: {
    id: string;
    fullName: string;
    phoneNumber: string;
    createdById: string;
    provinceId: string;
    initialSupervisorId?: string | null;
    assignedById?: string;
    studyDocumentIds?: string[] | undefined;
  }): Promise<void> {
    const user = await this.identityService.createUserFromApprovedApplicant(applicant);
    const registrar = await this.identityService.getById(applicant.createdById);
    if (!(registrar.toJSON().roles ?? [registrar.role]).includes("PROVINCIAL_DIRECTOR")) return;
    await this.organizationService.assignInitialProvincialManager(
      user.id,
      applicant.createdById!,
      applicant.provinceId!,
    );
  }
}

@Module({
  imports: [
    IdentityModule,
    AssignmentsModule,
    OrganizationModule,
    AuditModule,
    NotificationsModule,
    forwardRef(() => ResourcesModule),
    FilesModule,
  ],
  controllers: [ApplicantsController],
  providers: [
    ApplicantsService,
    ProvincialApplicantScope,
    {
      provide: APPLICANT_REPOSITORY,
      useClass: PrismaApplicantRepository,
    },
    {
      provide: APPLICANT_APPROVED_HOOK,
      useFactory: (identityService: IdentityService, organizationService: OrganizationService) =>
        new IdentityApprovedHookAdapter(identityService, organizationService),
      inject: [IdentityService, OrganizationService],
    },
  ],
  exports: [ApplicantsService, ProvincialApplicantScope],
})
export class ApplicantsModule {}
