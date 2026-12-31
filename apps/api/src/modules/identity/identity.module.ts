import { Module } from "@nestjs/common";
import { AuthController } from "./presentation/auth.controller.js";
import { UsersController } from "./presentation/users.controller.js";
import {
  IdentityService,
  USER_REPOSITORY,
  PASSWORD_HASHER,
} from "./application/identity.service.js";
import { PrismaUserRepository } from "./infrastructure/prisma-user.repository.js";
import { CryptoPasswordHasher } from "./infrastructure/crypto-password-hasher.js";
import { LoginRateLimiter } from "./infrastructure/login-rate-limiter.js";
import { AssignmentsModule } from "../assignments/assignments.module.js";
import { DocumentsModule } from "../documents/documents.module.js";
import { AuditModule } from "../audit/audit.module.js";
import { NotificationsModule } from "../notifications/notifications.module.js";

@Module({
  imports: [AssignmentsModule, DocumentsModule, AuditModule, NotificationsModule],
  controllers: [AuthController, UsersController],
  providers: [
    IdentityService,
    LoginRateLimiter,
    {
      provide: USER_REPOSITORY,
      useClass: PrismaUserRepository,
    },
    {
      provide: PASSWORD_HASHER,
      useClass: CryptoPasswordHasher,
    },
  ],
  exports: [IdentityService],
})
export class IdentityModule {}
