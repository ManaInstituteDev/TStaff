import { Module } from "@nestjs/common";
import { AssignmentsModule } from "../assignments/assignments.module.js";
import { NotificationsModule } from "../notifications/notifications.module.js";
import { AuditModule } from "../audit/audit.module.js";
import { MagazineService } from "./application/magazine.service.js";
import { MagazineController } from "./presentation/magazine.controller.js";

@Module({
  imports: [AssignmentsModule, NotificationsModule, AuditModule],
  controllers: [MagazineController],
  providers: [MagazineService],
  exports: [MagazineService],
})
export class MagazineModule {}
