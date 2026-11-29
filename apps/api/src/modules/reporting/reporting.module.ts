import { Module } from "@nestjs/common";
import { ReportingController } from "./presentation/reporting.controller.js";
import {
  ReportingService,
  REPORTING_REPOSITORY,
} from "./application/reporting.service.js";
import { PrismaReportingRepository } from "./infrastructure/prisma-reporting.repository.js";
import { OrganizationModule } from "../organization/organization.module.js";
import { ApplicantsModule } from "../applicants/applicants.module.js";
import { AuditModule } from "../audit/audit.module.js";
import { IdentityModule } from "../identity/identity.module.js";
import { ResearchModule } from "../research/research.module.js";
import { ProvincialPeopleService } from "./application/provincial-people.service.js";

@Module({
  imports: [OrganizationModule, ApplicantsModule, AuditModule, IdentityModule, ResearchModule],
  controllers: [ReportingController],
  providers: [
    ReportingService,
    ProvincialPeopleService,
    {
      provide: REPORTING_REPOSITORY,
      useClass: PrismaReportingRepository,
    },
  ],
  exports: [ReportingService],
})
export class ReportingModule {}
