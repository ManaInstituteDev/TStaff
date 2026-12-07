import {
  BadRequestException,
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  Inject,
  Optional,
  UseGuards,
  Req,
  ForbiddenException,
  forwardRef,
} from "@nestjs/common";
import { ApiTags, ApiOperation, ApiResponse } from "@nestjs/swagger";
import {
  ApplicantIntakeSchema,
  ReviewApplicantDecisionDtoSchema,
  ApplicantReopenRequestDtoSchema,
  AllocateApplicantSupervisorDtoSchema,
} from "@tstaff/contracts";
import { ApplicantsService } from "../application/applicants.service.js";
import {
  RequireRoles,
  StageGuard,
} from "../../../platform/security/stage.guard.js";
import { OrganizationService } from "../../organization/application/organization.service.js";
import { ResourceBankService } from "../../resources/application/resource-bank.service.js";

@ApiTags("Applicants (پذیرش و ارزیابی متقاضیان)")
@Controller("applicants")
@UseGuards(StageGuard)
export class ApplicantsController {
  constructor(
    @Inject(ApplicantsService)
    private readonly applicantsService: ApplicantsService,
    @Optional()
    @Inject(OrganizationService)
    private readonly organizationService?: OrganizationService,
    @Optional()
    @Inject(forwardRef(() => ResourceBankService))
    private readonly resourceBankService?: ResourceBankService,
  ) {}

  @Post()
  @RequireRoles("PROVINCIAL_DIRECTOR", "TRACKING_DIRECTOR", "SYSTEM_ADMIN")
  @ApiOperation({
    summary: "ثبت پرونده پیش‌نویس متقاضی توسط مدیر استانی (FR-001, FR-056)",
  })
  @ApiResponse({
    status: 201,
    description: "پرونده متقاضی ایجاد شد (بدون ساخت حساب کاربر)",
  })
  async createApplicant(@Body() body: unknown, @Req() request: any) {
    const input = ApplicantIntakeSchema.parse(body);
    const scopes = this.organizationService && !input.provinceId
      ? await this.organizationService.provinceIds(request.user.id) : [];
    const provinceId = input.provinceId ?? (scopes.length === 1 ? scopes[0] : undefined);
    if (!provinceId) throw new BadRequestException("استان معرفی را مشخص کنید");
    const validated = { ...input, provinceId };
    if (this.organizationService) {
      const provinces = await this.organizationService.provinces();
      if (!provinces.some((province) => province.id === validated.provinceId)) {
        throw new BadRequestException("استان انتخاب‌شده معتبر نیست");
      }
      const roles = this.roles(request);
      if (
        !this.hasGlobalAdmissionAccess(roles)
      ) {
        if (
          !(await this.organizationService.canAccessProvince(
            request.user.id,
            validated.provinceId,
          ))
        ) {
          throw new ForbiddenException("استان متقاضی در قلمرو دسترسی شما نیست");
        }
      }
    }
    const applicant = await this.applicantsService.createDraft(
      validated,
      request.user.id,
    );
    return applicant.toJSON();
  }

  @Post(":id/submit")
  @RequireRoles("TRACKING_DIRECTOR")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "شروع بررسی علمی پرونده در کارتابل پیگیری (FR-002, D-11)",
  })
  async submitForReview(@Param("id") id: string, @Req() request: any) {
    const applicant = await this.applicantsService.submitForReview(id, request.user.id, request.user.role);
    return applicant.toJSON();
  }

  @Get("pending-supervisor-allocation")
  @RequireRoles("TRACKING_DIRECTOR", "SYSTEM_ADMIN")
  @ApiOperation({
    summary: "صف متقاضیان بدون مدیر علمی برای مدیر پیگیری (FR-001, AT-01)",
  })
  async pendingSupervisorAllocation() {
    return (await this.applicantsService.getPendingAllocationQueue()).map(
      (applicant) => ({
        ...applicant.toJSON(),
        waitingDays: Math.max(
          0,
          Math.floor((Date.now() - applicant.createdAt.getTime()) / 86_400_000),
        ),
      }),
    );
  }

  @Post(":id/assign-supervisor")
  @RequireRoles("TRACKING_DIRECTOR", "SYSTEM_ADMIN")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "تخصیص اتمی مدیر علمی اولیه توسط مدیر پیگیری (FR-001, AT-01)",
  })
  async assignInitialSupervisor(
    @Param("id") id: string,
    @Req() request: any,
    @Body() body: unknown,
  ) {
    const { supervisorId } = AllocateApplicantSupervisorDtoSchema.parse(body);
    return (
      await this.applicantsService.assignInitialSupervisor(
        id,
        supervisorId,
        request.user.id,
        request.user.role,
      )
    ).toJSON();
  }

  @Post(":id/decisions")
  @RequireRoles("TRACKING_DIRECTOR")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "ثبت تصمیم ارزیابی علمی: تأیید یا رد متقاضی (FR-002, AT-01)",
  })
  async reviewDecision(
    @Param("id") id: string,
    @Req() request: any,
    @Body() body: unknown,
  ) {
    const validated = ReviewApplicantDecisionDtoSchema.parse(body);
    const applicant = await this.applicantsService.reviewDecision(
      id,
      validated,
      request.user.id,
      request.user.role,
    );
    return applicant.toJSON();
  }

  @Post(":id/reopen")
  @RequireRoles("PROVINCIAL_DIRECTOR", "SYSTEM_ADMIN")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "درخواست بازگشایی پرونده متقاضی ردشده (FR-033)" })
  async requestReopen(
    @Param("id") id: string,
    @Req() request: any,
    @Body() body: unknown,
  ) {
    await this.assertProvincialScope(id, request);
    const validated = ApplicantReopenRequestDtoSchema.parse(body);
    const applicant = await this.applicantsService.requestReopen(
      id,
      validated.reason,
      request.user.id,
    );
    return applicant.toJSON();
  }

  @Get(":id")
  @RequireRoles(
    "PROVINCIAL_DIRECTOR",
    "TRACKING_DIRECTOR",
    "SYSTEM_ADMIN",
  )
  @ApiOperation({ summary: "مشاهده مشخصات پرونده متقاضی" })
  async getApplicant(@Param("id") id: string, @Req() request: any) {
    await this.assertProvincialScope(id, request);
    return (await this.applicantsService.getById(id)).toJSON();
  }

  @Get()
  @RequireRoles(
    "PROVINCIAL_DIRECTOR",
    "TRACKING_DIRECTOR",
    "SYSTEM_ADMIN",
  )
  @ApiOperation({
    summary: "فهرست متقاضیان با امکان فیلتر بر اساس استان و وضعیت",
  })
  async listApplicants(
    @Req() request: any,
    @Query("provinceId") provinceId?: string,
    @Query("status") status?: string,
  ) {
    const roles = this.roles(request);
    if (this.hasGlobalAdmissionAccess(roles)) {
      return (await this.applicantsService.list({ provinceId, status })).map((applicant) => applicant.toJSON());
    }
    const allowedProvinces = new Set(await this.organizationService?.provinceIds(request.user.id));
    if (provinceId && !allowedProvinces.has(provinceId)) {
      throw new ForbiddenException("این استان در قلمرو دسترسی شما نیست");
    }
    const applicants = await this.applicantsService.list({ provinceId, status });
    const filtered = await Promise.all(applicants.map(async (applicant) => {
      if ((applicant.provinceId && allowedProvinces.has(applicant.provinceId)) ||
        await this.resourceBankService?.canReadApplicant(request.user.id, applicant.id)) {
        return applicant.toJSON();
      }
      return null;
    }));
    return filtered.filter((applicant) => applicant !== null);
  }

  private hasGlobalAdmissionAccess(roles: string[]) {
    return roles.some((role) => ["TRACKING_DIRECTOR", "EXECUTIVE_DIRECTOR", "SYSTEM_ADMIN"].includes(role));
  }

  private roles(request: any): string[] {
    return request.user.roles ?? (request.user.role ? [request.user.role] : []);
  }

  private async assertProvincialScope(applicantId: string, request: any) {
    const roles = this.roles(request);
    if (this.hasGlobalAdmissionAccess(roles)) return;
    const applicant = await this.applicantsService.getById(applicantId);
    const hasProvince = await this.organizationService?.canAccessProvince(
      request.user.id,
      applicant.provinceId ?? null,
    );
    const hasReferral = await this.resourceBankService?.canReadApplicant(
      request.user.id,
      applicant.id,
    );
    if (!hasProvince && !hasReferral) {
      throw new ForbiddenException("این متقاضی در قلمرو استانی شما نیست");
    }
  }
}
