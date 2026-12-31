import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  UnauthorizedException,
  Optional,
  Inject,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { hasEffectiveRole } from "@tstaff/contracts";
import {
  REQUIRED_STAGE_KEY,
  REQUIRED_ROLES_KEY,
} from "../src/platform/security/stage.guard.js";

const ALLOWED_STAGES = ["APPRENTICE", "INTERN"] as const;
type Stage = (typeof ALLOWED_STAGES)[number];

/**
 * Test-only identity adapter replacing the removed NODE_ENV==="test" bypass in StageGuard (C-3).
 * Must ONLY be imported from test suites via `.overrideGuard(StageGuard).useClass(TestStageGuard)`.
 */
@Injectable()
export class TestStageGuard implements CanActivate {
  constructor(
    @Optional() @Inject(Reflector)
    private readonly reflector: Reflector = new Reflector(),
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const userId = request.headers?.["x-user-id"];
    if (!userId) {
      throw new UnauthorizedException("هویت کاربر در درخواست آزمایشی الزامی است");
    }
    const role = request.headers?.["x-user-role"];
    const userStage = request.headers?.["x-user-stage"];
    const isActive = request.headers?.["x-user-suspended"] === "true" ? false : true;
    request.user = {
      id: userId,
      stage: userStage,
      role,
      roles: role ? [role] : [],
      isActive,
    };

    if (!isActive) {
      throw new ForbiddenException({ code: "USER_SUSPENDED", message: "حساب کاربری معلق است" });
    }
    if (!userStage || !ALLOWED_STAGES.includes(userStage as Stage)) {
      throw new UnauthorizedException("سطح کاربری ارائه‌شده نامعتبر است");
    }

    const requiredStage = this.reflector.getAllAndOverride<"APPRENTICE" | "INTERN">(
      REQUIRED_STAGE_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (requiredStage === "INTERN" && userStage !== "INTERN") {
      throw new ForbiddenException(
        "دسترسی کارآموز به سامانه پژوهش مسدود است. ارتقا به وضعیت کارورز الزامی است (AT-02)",
      );
    }
    if (requiredStage === "APPRENTICE" && userStage !== "APPRENTICE") {
      throw new ForbiddenException("این عملیات فقط برای کارآموز مجاز است");
    }

    const roles = this.reflector.getAllAndOverride<string[]>(REQUIRED_ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!roles?.length) return true;
    const actual: string[] = request.user.roles ?? (role ? [role] : []);
    if (!roles.some((required) => hasEffectiveRole(actual, required))) {
      throw new ForbiddenException("نقش کاربری مجاز نیست");
    }
    return true;
  }
}
