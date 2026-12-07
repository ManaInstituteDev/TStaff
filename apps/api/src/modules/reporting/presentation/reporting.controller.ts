import {
  Controller,
  Get,
  Query,
  Param,
  Headers,
  UseGuards,
  HttpCode,
  HttpStatus,
  BadRequestException,
  ForbiddenException,
  Inject,
  Optional,
  Req,
} from "@nestjs/common";
import { ApiTags, ApiOperation, ApiResponse, ApiHeader } from "@nestjs/swagger";
import { ReportingService } from "../application/reporting.service.js";
import {
  StageGuard,
  RequireStage,
  RequireRoles,
} from "../../../platform/security/stage.guard.js";
import { OrganizationService } from "../../organization/application/organization.service.js";
import { ProvincialPeopleService } from "../application/provincial-people.service.js";
import { TrackingWorklistService } from "../application/tracking-worklist.service.js";

@ApiTags("Reporting (داشبوردهای گزارش‌گیری و نظارت مدیریتی)")
@Controller("reporting")
@UseGuards(StageGuard)
@RequireStage("INTERN")
@ApiHeader({
  name: "x-user-stage",
  description: "سطح کاربری جهت اعتبارسنجی سطح دسترسی (INTERN)",
  required: true,
})
export class ReportingController {
  constructor(
    @Inject(ReportingService)
    private readonly reportingService: ReportingService,
    @Optional()
    @Inject(OrganizationService)
    private readonly organization?: OrganizationService,
    @Optional()
    @Inject(ProvincialPeopleService)
    private readonly provincialPeople?: ProvincialPeopleService,
    @Optional() @Inject(TrackingWorklistService)
    private readonly trackingWorklist?: TrackingWorklistService,
  ) {}

  @Get("tracking-worklist")
  @RequireRoles("TRACKING_DIRECTOR")
  getTrackingWorklist() {
    return this.trackingWorklist!.list();
  }

  @Get("executive-overdue-worklist")
  @RequireRoles("EXECUTIVE_DIRECTOR")
  getExecutiveOverdueWorklist() {
    return this.trackingWorklist!.list(Date.now());
  }

  @Get("provincial-coverage")
  @RequireRoles("PROVINCIAL_DIRECTOR")
  getProvincialCoverage(@Req() request: { user: { id: string } }) {
    return this.provincialPeople!.coverage(request.user.id);
  }

  @Get("provincial-people")
  @RequireRoles("PROVINCIAL_DIRECTOR")
  async getProvincialPeople(@Req() request: { user: { id: string } }) {
    return this.provincialPeople!.directory(request.user.id);
  }

  @Get("provincial-requests")
  @RequireRoles("PROVINCIAL_DIRECTOR")
  getProvincialRequests(@Req() request: { user: { id: string } }) {
    return this.provincialPeople!.requests(request.user.id);
  }

  @Get("provincial-people/:id")
  @RequireRoles("PROVINCIAL_DIRECTOR")
  getProvincialPerson(@Param("id") id: string, @Req() request: { user: { id: string } }) {
    return this.provincialPeople!.person(request.user.id, id);
  }

  @Get("provincial-director")
  @RequireRoles("PROVINCIAL_DIRECTOR", "TRACKING_DIRECTOR", "SYSTEM_ADMIN")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      "داشبورد شاخص‌های مدیر استانی (آمار متقاضیان، کارآموزان و پرونده‌ها FR-026, AT-09)",
  })
  @ApiResponse({
    status: 200,
    description: "شاخص‌های مدیر استانی با موفقیت بازگردانده شد",
  })
  async getProvincialDirectorMetrics(
    @Query("provinceId") provinceId: string | undefined,
    @Req() request: any,
  ) {
    const roles: string[] =
      request.user?.roles ?? (request.user?.role ? [request.user.role] : []);
    if (
      roles.includes("PROVINCIAL_DIRECTOR") &&
      !roles.some((role) => role === "TRACKING_DIRECTOR" || role === "EXECUTIVE_DIRECTOR") &&
      !roles.includes("SYSTEM_ADMIN") &&
      this.organization
    ) {
      const allowed = await this.organization.provinceIds(request.user.id);
      if (provinceId && !allowed.includes(provinceId)) {
        throw new ForbiddenException(
          "دسترسی به آمار استان انتخاب‌شده مجاز نیست",
        );
      }
      if (!provinceId && allowed.length === 0) {
        return {
          totalApplicants: 0,
          applicantsByStatus: {},
          pendingSupervisorAllocation: 0,
          approvedApplicants: 0,
          totalApprentices: 0,
          totalInterns: 0,
          activeResearchCases: 0,
        };
      }
      return this.reportingService.getProvincialDirectorMetrics(
        provinceId ?? allowed[0],
      );
    }
    return this.reportingService.getProvincialDirectorMetrics(provinceId);
  }

  @Get("supervisor-worklist")
  @RequireRoles("SCIENTIFIC_SUPERVISOR", "TRACKING_DIRECTOR", "SYSTEM_ADMIN")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      "کارتابل وظایف معوق و پرونده‌های تحت هدایت مدیر علمی (FR-027, AT-11)",
  })
  @ApiResponse({
    status: 200,
    description: "کارتابل مدیر علمی با موفقیت بازگردانده شد",
  })
  async getSupervisorWorklist(
    @Headers("x-user-id") headerUserId: string | undefined,
    @Query("supervisorId") querySupervisorId: string | undefined,
    @Req() request: any,
  ) {
    const roles: string[] =
      request.user?.roles ?? (request.user?.role ? [request.user.role] : []);
    if (
      roles.includes("SCIENTIFIC_SUPERVISOR") &&
      !roles.some((role) => role === "TRACKING_DIRECTOR" || role === "EXECUTIVE_DIRECTOR") &&
      !roles.includes("SYSTEM_ADMIN") &&
      querySupervisorId &&
      querySupervisorId !== request.user?.id
    ) {
      throw new ForbiddenException("مشاهده کارتابل سایر مدیران علمی مجاز نیست");
    }
    const supervisorId = querySupervisorId || request?.user?.id || headerUserId;
    if (!supervisorId) {
      throw new BadRequestException("شناسه مدیر علمی الزامی است");
    }
    return this.reportingService.getSupervisorWorklist(supervisorId);
  }

  @Get("tracking-director-backlog")
  @RequireRoles("TRACKING_DIRECTOR", "SYSTEM_ADMIN")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      "گزارش صف پرونده‌های معطل، بدون مدیر یا نیازمند بازبینی مدیر پیگیری (FR-028, AT-15, AT-21)",
  })
  @ApiResponse({
    status: 200,
    description: "صف معوقات با موفقیت بازگردانده شد",
  })
  async getTrackingDirectorBacklog() {
    return this.reportingService.getTrackingDirectorBacklog();
  }

  @Get("general-director-summary")
  @RequireRoles("TRACKING_DIRECTOR", "SYSTEM_ADMIN")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      "داشبورد کلان و خلاصه آماری مدیر کل (شاخص‌های کلیدی عملکرد FR-031, AT-24)",
  })
  @ApiResponse({
    status: 200,
    description: "آمار کلان با موفقیت بازگردانده شد",
  })
  async getGeneralDirectorSummary() {
    return this.reportingService.getGeneralDirectorSummary();
  }

  @Get("workflow-metrics")
  @RequireRoles("TRACKING_DIRECTOR", "SYSTEM_ADMIN")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "تحلیل شاخص‌های موتور فرایند و بازگشت مراحل (D-05, AT-33)",
  })
  @ApiResponse({
    status: 200,
    description: "شاخص‌های فرایند با موفقیت بازگردانده شد",
  })
  async getWorkflowMetrics() {
    return this.reportingService.getWorkflowMetrics();
  }

  @Get("supervisor-health")
  @RequireRoles("TRACKING_DIRECTOR", "SYSTEM_ADMIN")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      "هشدارهای زنده درباره مدیر غیرفعال، همکار قدیمی و ناسازگاری پرونده (D-09, AT-39)",
  })
  async getSupervisorHealth() {
    return this.reportingService.getSupervisorHealth();
  }
}
