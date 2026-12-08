import { Module } from "@nestjs/common";
import { MessagingController } from "./presentation/messaging.controller.js";
import {
  MessagingService,
  MESSAGING_REPOSITORY,
} from "./application/messaging.service.js";
import { PrismaMessagingRepository } from "./infrastructure/prisma-messaging.repository.js";
import { NotificationsModule } from "../notifications/notifications.module.js";
import { AuditModule } from "../audit/audit.module.js";
import { FilesModule } from "../files/files.module.js";
import { IdentityModule } from "../identity/identity.module.js";
import { AssignmentsModule } from "../assignments/assignments.module.js";
import { ResearchModule } from "../research/research.module.js";
import { OrganizationModule } from "../organization/organization.module.js";
import { ApplicantsModule } from "../applicants/applicants.module.js";
import { ProvincialMessagingPolicy } from "./application/provincial-messaging.policy.js";

@Module({
  imports: [FilesModule, NotificationsModule, AuditModule, IdentityModule, AssignmentsModule, ResearchModule, OrganizationModule, ApplicantsModule],
  controllers: [MessagingController],
  providers: [
    MessagingService,
    ProvincialMessagingPolicy,
    {
      provide: MESSAGING_REPOSITORY,
      useClass: PrismaMessagingRepository,
    },
  ],
  exports: [MessagingService],
})
export class MessagingModule {}
