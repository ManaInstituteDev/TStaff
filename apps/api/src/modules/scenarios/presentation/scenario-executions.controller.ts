import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import {
  AssignScenarioExecutionDtoSchema,
  DecideScenarioExecutionRequestDtoSchema,
  RequestScenarioExecutionDtoSchema,
  ReviewScenarioExecutionStageDtoSchema,
  ScenarioExecutionStageTypeSchema,
  SubmitScenarioExecutionStageDtoSchema,
} from "@tstaff/contracts";
import {
  RequireRoles,
  RequireStage,
  StageGuard,
} from "../../../platform/security/stage.guard.js";
import { ScenarioExecutionsService } from "../application/scenario-executions.service.js";

@ApiTags("Scenario Executions (تخصیص و اجرای سه‌مرحله‌ای سناریو)")
@Controller("scenario-executions")
@UseGuards(StageGuard)
@RequireStage("INTERN")
export class ScenarioExecutionsController {
  constructor(
    @Inject(ScenarioExecutionsService)
    private readonly executions: ScenarioExecutionsService,
  ) {}

  @Get("bank")
  @RequireRoles("ACTIVIST", "SCIENTIFIC_SUPERVISOR", "TRACKING_DIRECTOR", "EXECUTIVE_DIRECTOR")
  @ApiOperation({ summary: "دریافت سناریوهای منتشرشده در بانک داخلی همراه با وضعیت انتخاب کنشگر" })
  async listBank(@Req() request: any, @Query("q") q?: string) {
    return this.executions.listBankForActivist(request.user.id, q);
  }

  @Get("activists")
  @RequireRoles("SCIENTIFIC_SUPERVISOR")
  @ApiOperation({ summary: "فهرست کنشگران مجاز برای تخصیص مستقیم سناریو" })
  async listActivists(@Req() request: any) {
    const roles: string[] = request.user.roles ?? [request.user.role];
    return this.executions.listActivistOptions(request.user.id, roles);
  }

  @Get("my")
  @RequireRoles("ACTIVIST")
  @ApiOperation({ summary: "فهرست سناریوهای انتخاب‌شده یا تخصیص‌یافته به کنشگر جاری" })
  async listMy(@Req() request: any) {
    return this.executions.listMyExecutions(request.user.id);
  }

  @Get()
  @RequireRoles("SCIENTIFIC_SUPERVISOR")
  @ApiOperation({ summary: "فهرست پرونده‌های اجرای سناریو برای کارتابل مدیران" })
  async listForManager(@Req() request: any) {
    const roles: string[] = request.user.roles ?? [request.user.role];
    return this.executions.listForManager(request.user.id, roles);
  }

  @Get(":id")
  @RequireRoles("ACTIVIST", "SCIENTIFIC_SUPERVISOR", "TRACKING_DIRECTOR", "EXECUTIVE_DIRECTOR")
  @ApiOperation({ summary: "جزئیات یک پرونده اجرای سناریو" })
  async getById(@Param("id") id: string, @Req() request: any) {
    const roles: string[] = request.user.roles ?? [request.user.role];
    return this.executions.getById(id, request.user.id, roles);
  }

  @Post("request")
  @RequireRoles("ACTIVIST")
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: "انتخاب سناریو از بانک توسط کنشگر (در انتظار تأیید مدیر پیگیری)" })
  async request(@Req() request: any, @Body() body: unknown) {
    const dto = RequestScenarioExecutionDtoSchema.parse(body);
    return this.executions.requestExecution(request.user.id, dto);
  }

  @Post("assign")
  @RequireRoles("SCIENTIFIC_SUPERVISOR")
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: "تخصیص مستقیم سناریو به کنشگر توسط مدیر" })
  async assign(@Req() request: any, @Body() body: unknown) {
    const dto = AssignScenarioExecutionDtoSchema.parse(body);
    const roles: string[] = request.user.roles ?? [request.user.role];
    return this.executions.assignExecution(request.user.id, roles, dto);
  }

  @Post(":id/decide-request")
  @RequireRoles("TRACKING_DIRECTOR")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "تأیید یا رد انتخاب سناریو توسط مدیر پیگیری" })
  async decideRequest(@Param("id") id: string, @Req() request: any, @Body() body: unknown) {
    const dto = DecideScenarioExecutionRequestDtoSchema.parse(body);
    return this.executions.decideRequest(id, request.user.id, dto);
  }

  @Post(":id/stages/:stageType/submit")
  @RequireRoles("ACTIVIST")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "ارسال فایل مرحلهٔ اجرای سناریو توسط کنشگر" })
  async submitStage(
    @Param("id") id: string,
    @Param("stageType") rawStageType: string,
    @Req() request: any,
    @Body() body: unknown,
  ) {
    const stageType = ScenarioExecutionStageTypeSchema.parse(rawStageType);
    const dto = SubmitScenarioExecutionStageDtoSchema.parse(body);
    return this.executions.submitStage(id, stageType, request.user.id, dto);
  }

  @Post(":id/stages/:stageType/review")
  @RequireRoles("SCIENTIFIC_SUPERVISOR", "EXECUTIVE_DIRECTOR")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "ثبت تأیید یا درخواست اصلاح مرحله توسط مدیر علمی یا مدیر اجرایی" })
  async reviewStage(
    @Param("id") id: string,
    @Param("stageType") rawStageType: string,
    @Req() request: any,
    @Body() body: unknown,
  ) {
    const stageType = ScenarioExecutionStageTypeSchema.parse(rawStageType);
    const dto = ReviewScenarioExecutionStageDtoSchema.parse(body);
    const roles: string[] = request.user.roles ?? [request.user.role];
    return this.executions.reviewStage(id, stageType, request.user.id, roles, dto);
  }
}
