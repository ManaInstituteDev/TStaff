import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  HttpCode,
  HttpStatus,
  UseGuards,
  Inject,
  BadRequestException,
  ForbiddenException,
  Req,
} from "@nestjs/common";
import { ApiTags, ApiOperation, ApiResponse } from "@nestjs/swagger";
import {
  hasEffectiveRole,
  SuspendUserDtoSchema,
  ReactivateUserDtoSchema,
  CreateManagerDtoSchema,
  UpdateManagerDtoSchema,
  PromoteToActivistDtoSchema,
  RequestStudyEvaluationDtoSchema,
  ReviewStudyExamDtoSchema,
  SendStudyExamDtoSchema,
  SubmitStudyExamDtoSchema,
  EvaluateStudyDtoSchema,
  CreateSupportTicketDtoSchema,
  ResolveSupportTicketDtoSchema,
} from "@tstaff/contracts";
import { IdentityService } from "../application/identity.service.js";
import {
  StageGuard,
  RequireStage,
  RequireRoles,
} from "../../../platform/security/stage.guard.js";

const MANAGER_ROLES = [
  "TRACKING_DIRECTOR",
  "EXECUTIVE_DIRECTOR",
  "PROVINCIAL_DIRECTOR",
  "SCIENTIFIC_SUPERVISOR",
  "SUPPORT_DIRECTOR",
  "SYSTEM_ADMIN",
];

@ApiTags("Users (کاربران و ارتقای عضویت)")
@Controller("users")
@UseGuards(StageGuard)
export class UsersController {
  constructor(
    @Inject(IdentityService)
    private readonly identityService: IdentityService,
  ) {}

  @Get()
  @RequireStage("INTERN")
  @RequireRoles("SUPPORT_DIRECTOR", "SYSTEM_ADMIN", "TRACKING_DIRECTOR")
  @ApiOperation({ summary: "فهرست کاربران سامانه برای کارتابل پشتیبانی و مدیریت" })
  async listDirectory() {
    return this.identityService.getDirectoryUsers();
  }

  @Post("managers")
  @RequireStage("INTERN")
  @RequireRoles("TRACKING_DIRECTOR", "SYSTEM_ADMIN")
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: "ایجاد و انتصاب مدیر جدید بر اساس مجوز نقش درخواست‌کننده",
  })
  @ApiResponse({
    status: 201,
    description: "مدیر جدید با موفقیت ایجاد و نقش وی منتسب شد",
  })
  async createManager(@Body() body: unknown, @Req() request: any) {
    const validated = CreateManagerDtoSchema.parse(body);
    const roles: string[] = request.user.roles ?? [request.user.role];
    const restrictedRoles = ["SUPPORT_DIRECTOR", "EXECUTIVE_DIRECTOR", "SYSTEM_ADMIN"];
    if (restrictedRoles.includes(validated.role) && !roles.some((role) => role === "SYSTEM_ADMIN" || role === "EXECUTIVE_DIRECTOR")) {
      throw new ForbiddenException("ایجاد این نقش به مجوز مدیریت سامانه نیاز دارد");
    }
    const user = await this.identityService.createManager(validated, request.user.id);
    return user.toJSON();
  }

  @Patch("managers/:id")
  @RequireStage("INTERN")
  @RequireRoles("TRACKING_DIRECTOR", "SYSTEM_ADMIN")
  @ApiOperation({
    summary: "ویرایش مشخصات و نقش مدیر",
  })
  async updateManager(
    @Param("id") id: string,
    @Body() body: unknown,
    @Req() request: any,
  ) {
    const validated = UpdateManagerDtoSchema.parse(body);
    const roles: string[] = request.user.roles ?? (request.user.role ? [request.user.role] : []);
    const target = await this.identityService.getById(id);
    const targetRoles = target.toJSON().roles ?? (target.role ? [target.role] : []);
    if (!targetRoles.some((r) => MANAGER_ROLES.includes(r))) {
      throw new BadRequestException("این حساب کاربری جزو حساب‌های مدیریتی نیست");
    }
    const isSysAdmin = roles.includes("SYSTEM_ADMIN");
    const isExecutive = roles.includes("EXECUTIVE_DIRECTOR");
    if (
      (validated.role === "SYSTEM_ADMIN" || targetRoles.includes("SYSTEM_ADMIN")) &&
      !isSysAdmin
    ) {
      throw new ForbiddenException("ویرایش نقش مدیر سامانه فقط برای مدیر سامانه مجاز است");
    }
    const restrictedRoles = ["SUPPORT_DIRECTOR", "TRACKING_DIRECTOR", "EXECUTIVE_DIRECTOR", "SYSTEM_ADMIN"];
    const touchesRestricted =
      restrictedRoles.includes(validated.role) ||
      targetRoles.some((r) => restrictedRoles.includes(r));
    if (touchesRestricted && !isSysAdmin && !isExecutive) {
      throw new ForbiddenException("ویرایش این نقش به مجوز مدیریت سامانه نیاز دارد");
    }
    const updated = await this.identityService.updateManager(id, validated, request.user.id);
    return updated.toJSON();
  }

  @Get("managers")
  @RequireStage("INTERN")
  @RequireRoles("TRACKING_DIRECTOR", "PROVINCIAL_DIRECTOR", "SYSTEM_ADMIN")
  @ApiOperation({
    summary: "دریافت فهرست کلیه مدیران سامانه",
  })
  async getManagers() {
    const managers = await this.identityService.getManagers();
    return managers.map((m) => m.toJSON());
  }

  @Get("interns")
  @RequireStage("INTERN")
  @RequireRoles("TRACKING_DIRECTOR", "SYSTEM_ADMIN")
  async getInterns() {
    return (await this.identityService.getInterns()).map((user) => user.toJSON());
  }

  @Get(":id/credentials")
  @RequireStage("INTERN")
  @RequireRoles("SYSTEM_ADMIN", "EXECUTIVE_DIRECTOR", "TRACKING_DIRECTOR", "PROVINCIAL_DIRECTOR")
  @ApiOperation({ summary: "دریافت نام کاربری و رمز عبور اولیه کاربر یا مدیر بر اساس سلسله‌مراتب" })
  async getUserCredentials(@Param("id") id: string, @Req() request: any) {
    const roles: string[] = request.user.roles ?? [request.user.role];
    return this.identityService.getUserCredentials(id, request.user.id, roles);
  }

  // Apprentice Study Evaluation Endpoints
  @Get("study-documents")
  @RequireRoles("APPRENTICE")
  async listStudyDocuments(@Req() request: any) {
    return this.identityService.getAssignedStudyDocuments(request.user.id);
  }

  @Post("study-evaluations/request")
  @RequireStage("APPRENTICE")
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: "ارسال درخواست ارزیابی مطالعه شیوه‌نامه‌ها توسط کارآموز جهت ارتقا به کارورز",
  })
  async requestStudyEvaluation(
    @Req() request: any,
    @Body() body: unknown,
  ) {
    const validated = RequestStudyEvaluationDtoSchema.parse(body);
    return this.identityService.requestStudyEvaluation(request.user.id, validated.notes);
  }

  @Get("study-evaluations/my-status")
  @RequireStage("APPRENTICE")
  @ApiOperation({
    summary: "مشاهده وضعیت آخرین درخواست ارزیابی شیوه‌نامه کارآموز",
  })
  async getMyStudyStatus(@Req() request: any) {
    return this.identityService.getStudyEvaluationForUser(request.user.id);
  }

  @Get("study-evaluations/pending")
  @RequireStage("INTERN")
  @RequireRoles("SCIENTIFIC_SUPERVISOR")
  @ApiOperation({
    summary: "کارتابل مدیر علمی: فهرست کارآموزان در انتظار ارزیابی شیوه‌نامه‌ها",
  })
  async getPendingStudyEvaluations(@Req() request: any) {
    return this.identityService.getPendingStudyEvaluations(request.user.id, request.user.roles ?? [request.user.role]);
  }

  @Get("study-evaluations/exams/archive")
  @RequireStage("INTERN")
  @RequireRoles("SCIENTIFIC_SUPERVISOR")
  @ApiOperation({
    summary: "آرشیو آزمون‌های ساخته‌شده توسط مدیران علمی",
  })
  async getStudyExamArchive(@Req() request: any) {
    const roles: string[] = request.user.roles ?? (request.user.role ? [request.user.role] : []);
    return this.identityService.getStudyExamArchive(request.user.id, roles);
  }

  @Post("study-evaluations/:id/exam")
  @RequireStage("INTERN")
  @RequireRoles("SCIENTIFIC_SUPERVISOR")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "کارتابل مدیر علمی: ارسال آزمون ارزیابی برای کارآموز",
  })
  async sendStudyExam(
    @Param("id") id: string,
    @Req() request: any,
    @Body() body: unknown,
  ) {
    const validated = SendStudyExamDtoSchema.parse(body);
    return this.identityService.sendStudyExam(
      id,
      request.user.id,
      validated,
      request.user.roles ?? [request.user.role],
    );
  }

  @Post("study-evaluations/:id/exam/submit")
  @RequireStage("APPRENTICE")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "ثبت پاسخ آزمون ارزیابی توسط کارآموز",
  })
  async submitStudyExam(
    @Param("id") id: string,
    @Req() request: any,
    @Body() body: unknown,
  ) {
    const validated = SubmitStudyExamDtoSchema.parse(body);
    return this.identityService.submitStudyExam(id, request.user.id, validated);
  }

  @Post("study-evaluations/:id/exam/review")
  @RequireStage("INTERN")
  @RequireRoles("SCIENTIFIC_SUPERVISOR")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "کارتابل مدیر علمی: ثبت نتیجه تصحیح آزمون کارآموز (قبولی / عدم قبولی)",
  })
  async reviewStudyExam(
    @Param("id") id: string,
    @Req() request: any,
    @Body() body: unknown,
  ) {
    const validated = ReviewStudyExamDtoSchema.parse(body);
    return this.identityService.reviewStudyExam(
      id,
      request.user.id,
      validated,
      request.user.roles ?? [request.user.role],
    );
  }

  @Post(":id/promote-activist")
  @RequireStage("INTERN")
  @RequireRoles("SCIENTIFIC_SUPERVISOR")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "ارتقای پژوهشگر (کارورز) به نقش کنشگر با حفظ نقش پژوهشگر",
  })
  async promoteToActivist(
    @Param("id") id: string,
    @Req() request: any,
    @Body() body: unknown,
  ) {
    const validated = PromoteToActivistDtoSchema.parse(body ?? {});
    const roles: string[] = request.user.roles ?? [request.user.role];
    const promoted = await this.identityService.promoteToActivist(
      id,
      request.user.id,
      roles,
      validated.notes,
    );
    return promoted.toJSON();
  }

  @Post("study-evaluations/:id/decide")
  @RequireStage("INTERN")
  @RequireRoles("SCIENTIFIC_SUPERVISOR")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "کارتابل مدیر علمی: ثبت تصمیم ارزیابی کارآموز (تأیید و ارتقا / نیازمند اصلاح)",
  })
  async decideStudyEvaluation(
    @Param("id") id: string,
    @Req() request: any,
    @Body() body: unknown,
  ) {
    const validated = EvaluateStudyDtoSchema.parse(body);
    return this.identityService.decideStudyEvaluation(
      id,
      request.user.id,
      validated.decision,
      validated.feedback,
      request.user.roles ?? [request.user.role],
      validated.score,
    );
  }

  // Support Tickets Endpoints
  @Post("support-tickets")
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: "ارسال تیکت پشتیبانی توسط کاربر",
  })
  async createSupportTicket(
    @Req() request: any,
    @Body() body: unknown,
  ) {
    const validated = CreateSupportTicketDtoSchema.parse(body);
    return this.identityService.createSupportTicket(
      request.user.id,
      validated.subject,
      validated.description,
    );
  }

  @Get("support-tickets")
  @RequireStage("INTERN")
  @RequireRoles("SUPPORT_DIRECTOR", "SYSTEM_ADMIN")
  @ApiOperation({
    summary: "مشاهده تیکت‌های پشتیبانی توسط مدیر پشتیبانی",
  })
  async getSupportTickets() {
    return this.identityService.getSupportTickets();
  }

  @Post("support-tickets/:id/resolve")
  @RequireStage("INTERN")
  @RequireRoles("SUPPORT_DIRECTOR", "SYSTEM_ADMIN")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "پاسخ و تعیین تکلیف تیکت پشتیبانی توسط مدیر پشتیبانی",
  })
  async resolveSupportTicket(
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    const validated = ResolveSupportTicketDtoSchema.parse(body);
    return this.identityService.resolveSupportTicket(
      id,
      validated.response,
      validated.status,
    );
  }

  @Get(":id")
  @ApiOperation({ summary: "مشاهده مشخصات حساب کاربر" })
  async getUser(@Param("id") id: string, @Req() request: any) {
    const roles: string[] = request.user.roles ?? (request.user.role ? [request.user.role] : []);
    const globalPrivileged = roles.some((role) =>
      ["SYSTEM_ADMIN", "TRACKING_DIRECTOR", "SUPPORT_DIRECTOR"].some((required) =>
        hasEffectiveRole([role], required),
      ),
    );
    const inProvincialScope =
      !globalPrivileged &&
      roles.some((role) => hasEffectiveRole([role], "PROVINCIAL_DIRECTOR")) &&
      (await this.identityService.isUserInProvincialScope(id, request.user.id));
    const assignedSupervisor =
      !globalPrivileged &&
      roles.includes("SCIENTIFIC_SUPERVISOR") &&
      (await this.identityService.isScientificSupervisorAssignedToUser(id, request.user.id));
    if (request.user.id !== id && !globalPrivileged && !inProvincialScope && !assignedSupervisor) {
      throw new ForbiddenException("مشاهده حساب کاربر دیگر مجاز نیست");
    }
    const user = await this.identityService.getById(id);
    return user.toJSON();
  }

  @Post(":id/suspend")
  @RequireStage("INTERN")
  @RequireRoles("TRACKING_DIRECTOR", "SUPPORT_DIRECTOR", "SYSTEM_ADMIN")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "تعلیق حساب کاربری به دلیل نقض قوانین (FR-035, AT-12, BR-18)",
  })
  @ApiResponse({
    status: 200,
    description: "حساب کاربری با موفقیت تعلیق شد",
  })
  async suspendUser(@Param("id") id: string, @Req() request: any, @Body() body: unknown) {
    const validated = SuspendUserDtoSchema.parse(body);
    await this.assertCanManageAccountStatus(id, request);
    const user = await this.identityService.suspendUser(id, validated.reason, request.user?.id);
    return user.toJSON();
  }

  @Post(":id/reactivate")
  @RequireStage("INTERN")
  @RequireRoles("TRACKING_DIRECTOR", "SUPPORT_DIRECTOR", "SYSTEM_ADMIN")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "رفع تعلیق و فعال‌سازی مجدد حساب کاربر (FR-035, AT-12)",
  })
  @ApiResponse({
    status: 200,
    description: "حساب کاربری مجدداً فعال شد",
  })
  async reactivateUser(@Param("id") id: string, @Req() request: any, @Body() body: unknown) {
    const validated = ReactivateUserDtoSchema.parse(body);
    await this.assertCanManageAccountStatus(id, request);
    const user = await this.identityService.reactivateUser(
      id,
      validated.reason,
      request.user?.id,
    );
    return user.toJSON();
  }

  private async assertCanManageAccountStatus(targetId: string, request: any) {
    if (targetId === request.user?.id) {
      throw new ForbiddenException("تغییر وضعیت تعلیق حساب خود مجاز نیست");
    }
    const actorRoles: string[] = request.user?.roles ?? (request.user?.role ? [request.user.role] : []);
    const target = await this.identityService.getById(targetId);
    const targetRoles = target.toJSON().roles ?? (target.role ? [target.role] : []);
    const isSysAdmin = actorRoles.includes("SYSTEM_ADMIN");
    const isExecutive = actorRoles.includes("EXECUTIVE_DIRECTOR");
    const isTracking = actorRoles.includes("TRACKING_DIRECTOR");

    if (targetRoles.includes("SYSTEM_ADMIN") && !isSysAdmin) {
      throw new ForbiddenException("تغییر وضعیت مدیر سامانه فقط برای مدیر سامانه مجاز است");
    }
    if (targetRoles.includes("EXECUTIVE_DIRECTOR") && !isSysAdmin && !isExecutive) {
      throw new ForbiddenException("تغییر وضعیت مدیر اجرایی مجاز نیست");
    }
    if (
      targetRoles.some((r) => r === "TRACKING_DIRECTOR" || r === "SUPPORT_DIRECTOR") &&
      !isSysAdmin &&
      !isExecutive
    ) {
      throw new ForbiddenException("تغییر وضعیت این نقش مدیریتی مجاز نیست");
    }
    if (
      targetRoles.some((r) => r === "PROVINCIAL_DIRECTOR" || r === "SCIENTIFIC_SUPERVISOR") &&
      !isSysAdmin &&
      !isExecutive &&
      !isTracking
    ) {
      throw new ForbiddenException("تغییر وضعیت این نقش مدیریتی مجاز نیست");
    }
  }
}
