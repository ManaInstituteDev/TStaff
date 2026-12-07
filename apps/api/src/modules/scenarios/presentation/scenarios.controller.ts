import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  UseGuards,
  HttpCode,
  HttpStatus,
  Inject,
  ForbiddenException,
  Req,
  Res,
  Query,
  ParseIntPipe,
  StreamableFile,
} from "@nestjs/common";
import type { Response } from "express";
import { ApiTags, ApiOperation, ApiResponse } from "@nestjs/swagger";
import {
  CreateScenarioDtoSchema,
  UpdateScenarioDtoSchema,
  SubmitScenarioDtoSchema,
  ReviewScenarioDtoSchema,
  ApproveScenarioExecutiveDtoSchema,
  ScenarioBankQuerySchema,
} from "@tstaff/contracts";
import { ScenariosService } from "../application/scenarios.service.js";
import {
  StageGuard,
  RequireStage,
  RequireRoles,
} from "../../../platform/security/stage.guard.js";
import { ResearchService } from "../../research/application/research.service.js";

@ApiTags("Scenarios (سناریوهای پرونده پژوهش)")
@Controller()
@UseGuards(StageGuard)
@RequireStage("INTERN")
export class ScenariosController {
  constructor(
    @Inject(ScenariosService)
    private readonly scenariosService: ScenariosService,
    @Inject(ResearchService)
    private readonly researchService: ResearchService,
  ) {}

  @Post("research-cases/:caseId/scenarios")
  @ApiOperation({
    summary: "ایجاد پیش‌نویس سناریوی جدید برای پرونده پژوهشی (FR-021, AT-08)",
  })
  @ApiResponse({ status: 201, description: "سناریو با موفقیت ایجاد شد" })
  async createScenario(
    @Param("caseId") caseId: string,
    @Req() request: any,
    @Body() body: unknown,
  ) {
    const validated = CreateScenarioDtoSchema.parse(body);
    const scenario = await this.scenariosService.createScenario(
      caseId,
      request.user.id,
      validated,
    );
    return scenario.toJSON();
  }

  @Get("research-cases/:caseId/scenarios")
  @ApiOperation({ summary: "دریافت لیست سناریوهای یک پرونده پژوهشی همراه با تاریخچه نسخه و داوری" })
  async getScenariosForCase(@Param("caseId") caseId: string, @Req() request: any) {
    const roles: string[] = request.user.roles ?? (request.user.role ? [request.user.role] : []);
    if (!(await this.researchService.canUserAccessCase(caseId, request.user.id, roles))) {
      throw new ForbiddenException("دسترسی به این پرونده مجاز نیست");
    }
    const list = await this.scenariosService.getScenariosByCaseId(caseId);
    return Promise.all(
      list.map(async (scenario) => ({
        ...scenario.toJSON(),
        versions: await this.scenariosService.getVersions(scenario.id),
        decisions: await this.scenariosService.getDecisions(scenario.id),
      })),
    );
  }

  @Get("scientific-supervisors/me/scenarios")
  @RequireRoles("SCIENTIFIC_SUPERVISOR")
  async getPendingScenarios(@Req() request: any) {
    return this.scenariosService.getPendingForSupervisor(request.user.id, request.user.roles ?? [request.user.role]);
  }

  @Get("executive/scenarios/pending")
  @RequireRoles("EXECUTIVE_DIRECTOR")
  async getExecutiveQueue() {
    return this.scenariosService.getExecutiveQueue();
  }

  @Get("executive/scenarios/bank")
  @RequireRoles("EXECUTIVE_DIRECTOR")
  async getExecutiveBank(@Query() query: unknown) {
    return (await this.scenariosService.getInternalBank(ScenarioBankQuerySchema.parse(query)))
      .map((scenario) => scenario.toJSON());
  }

  @Post("scenarios/:id/executive-approval")
  @RequireRoles("EXECUTIVE_DIRECTOR")
  @HttpCode(HttpStatus.OK)
  async approveExecutive(@Param("id") id: string, @Req() request: any, @Body() body: unknown) {
    const dto = ApproveScenarioExecutiveDtoSchema.parse(body);
    const roles = request.user.roles ?? [request.user.role];
    return (await this.scenariosService.approveExecutive(id, request.user.id, dto, roles)).toJSON();
  }

  @Get("scenarios/:id/file")
  async downloadAttachment(@Param("id") id: string, @Req() request: any,
    @Query("version", new ParseIntPipe({ optional: true })) version: number | undefined,
    @Res({ passthrough: true }) response: Response,
  ) {
    const scenario = await this.scenariosService.getScenarioById(id);
    const roles = request.user.roles ?? [request.user.role];
    if (!(await this.researchService.canUserAccessCase(scenario.researchCaseId, request.user.id, roles))) {
      throw new ForbiddenException("دسترسی به این سناریو مجاز نیست");
    }
    const file = await this.scenariosService.getAttachment(scenario, version);
    response.setHeader("Content-Disposition", `attachment; filename*=UTF-8''${encodeURIComponent(file.name)}`);
    return new StreamableFile(file.stream, { type: file.mimeType });
  }

  @Get("scenarios/:id/versions")
  @ApiOperation({ summary: "تاریخچه نسخه‌های سناریو" })
  async getScenarioVersions(@Param("id") id: string, @Req() request: any) {
    const scenario = await this.scenariosService.getScenarioById(id);
    const roles: string[] = request.user.roles ?? (request.user.role ? [request.user.role] : []);
    if (!(await this.researchService.canUserAccessCase(scenario.researchCaseId, request.user.id, roles))) {
      throw new ForbiddenException("دسترسی به این سناریو مجاز نیست");
    }
    return this.scenariosService.getVersions(id);
  }

  @Get("scenarios/:id/decisions")
  @ApiOperation({ summary: "سوابق تصمیم‌گیری علمی سناریو" })
  async getScenarioDecisions(@Param("id") id: string, @Req() request: any) {
    const scenario = await this.scenariosService.getScenarioById(id);
    const roles: string[] = request.user.roles ?? (request.user.role ? [request.user.role] : []);
    if (!(await this.researchService.canUserAccessCase(scenario.researchCaseId, request.user.id, roles))) {
      throw new ForbiddenException("دسترسی به این سناریو مجاز نیست");
    }
    return this.scenariosService.getDecisions(id);
  }

  @Get("scenarios/:id")
  @ApiOperation({ summary: "مشاهده جزئیات، نسخه‌ها و تصمیم‌های یک سناریو در محدوده دسترسی" })
  async getScenario(@Param("id") id: string, @Req() request: any) {
    const scenario = await this.scenariosService.getScenarioById(id);
    const roles: string[] = request.user.roles ?? (request.user.role ? [request.user.role] : []);
    if (!(await this.researchService.canUserAccessCase(scenario.researchCaseId, request.user.id, roles))) {
      throw new ForbiddenException("دسترسی به این سناریو مجاز نیست");
    }
    return {
      ...scenario.toJSON(),
      versions: await this.scenariosService.getVersions(id),
      decisions: await this.scenariosService.getDecisions(id),
    };
  }

  @Patch("scenarios/:id")
  @ApiOperation({ summary: "ویرایش اطلاعات سناریو پیش از تأیید نهایی" })
  async updateScenario(
    @Param("id") id: string,
    @Req() request: any,
    @Body() body: unknown,
  ) {
    const validated = UpdateScenarioDtoSchema.parse(body);
    const updated = await this.scenariosService.updateScenario(id, request.user.id, validated);
    return updated.toJSON();
  }

  @Post("scenarios/:id/submit")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "ارسال سناریو به وضعیت در حال داوری (UNDER_REVIEW)" })
  async submitForReview(
    @Param("id") id: string,
    @Req() request: any,
    @Body() body: unknown,
  ) {
    const validated = SubmitScenarioDtoSchema.parse(body);
    const updated = await this.scenariosService.submitScenarioForReview(
      id,
      request.user.id,
      validated.expectedVersion,
    );
    return updated.toJSON();
  }

  @Post("scenarios/:id/review")
  @RequireRoles("SCIENTIFIC_SUPERVISOR", "SYSTEM_ADMIN")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      "داوری علمی سناریو پیش از تأیید اجرایی (D-11, FR-040, AT-16)",
  })
  @ApiResponse({
    status: 200,
    description: "تصمیم علمی ثبت شد و سناریوی تأییدشده به کارتابل اجرایی رفت",
  })
  @ApiResponse({
    status: 409,
    description: "مراحل پیش‌نیاز نیازمند بازبینی هستند (D-05)",
  })
  async reviewScenario(
    @Param("id") id: string,
    @Req() request: any,
    @Body() body: unknown,
  ) {
    const validated = ReviewScenarioDtoSchema.parse(body);
    const updated = await this.scenariosService.reviewScenario(
      id,
      request.user.id,
      validated,
      request.user.roles ?? [request.user.role],
    );
    return updated.toJSON();
  }
}

