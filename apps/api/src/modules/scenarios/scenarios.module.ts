import { Module } from "@nestjs/common";
import { ScenariosController } from "./presentation/scenarios.controller.js";
import { ScenarioExecutionsController } from "./presentation/scenario-executions.controller.js";
import {
  ScenariosService,
  SCENARIO_REPOSITORY,
} from "./application/scenarios.service.js";
import { ScenarioExecutionsService } from "./application/scenario-executions.service.js";
import { PrismaScenarioRepository } from "./infrastructure/prisma-scenario.repository.js";
import { ResearchModule } from "../research/research.module.js";
import { AssignmentsModule } from "../assignments/assignments.module.js";
import { FilesModule } from "../files/files.module.js";
import { NotificationsModule } from "../notifications/notifications.module.js";
import { IdentityModule } from "../identity/identity.module.js";
import { AuditModule } from "../audit/audit.module.js";

@Module({
  imports: [ResearchModule, AssignmentsModule, AuditModule, FilesModule, NotificationsModule, IdentityModule],
  controllers: [ScenariosController, ScenarioExecutionsController],
  providers: [
    ScenariosService,
    ScenarioExecutionsService,
    {
      provide: SCENARIO_REPOSITORY,
      useClass: PrismaScenarioRepository,
    },
  ],
  exports: [ScenariosService, ScenarioExecutionsService],
})
export class ScenariosModule {}
