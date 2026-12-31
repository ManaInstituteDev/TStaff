import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import {
  CreateMagazineArticleDtoSchema,
  ReviewMagazineArticleDtoSchema,
  UpdateMagazineArticleDtoSchema,
} from "@tstaff/contracts";
import {
  RequireRoles,
  RequireStage,
  StageGuard,
} from "../../../platform/security/stage.guard.js";
import { MagazineService } from "../application/magazine.service.js";

@ApiTags("Magazine (مجله پژوهشی)")
@Controller("magazine")
@UseGuards(StageGuard)
export class MagazineController {
  constructor(
    @Inject(MagazineService) private readonly magazine: MagazineService,
  ) {}

  @Get()
  @ApiOperation({ summary: "فهرست مقالات منتشرشدهٔ مجله برای همهٔ کاربران" })
  async listPublished(@Query("q") q?: string, @Query("topic") topic?: string) {
    return this.magazine.listPublished(q, topic);
  }

  @Get("mine")
  @RequireStage("INTERN")
  @ApiOperation({ summary: "فهرست مقالات نوشته‌شده توسط کاربر جاری" })
  async listMine(@Req() request: any) {
    return this.magazine.listMine(request.user.id);
  }

  @Get("reviews")
  @RequireStage("INTERN")
  @RequireRoles("SCIENTIFIC_SUPERVISOR", "TRACKING_DIRECTOR", "EXECUTIVE_DIRECTOR")
  @ApiOperation({ summary: "کارتابل تأیید مقالات مجله برای مدیر علمی و مدیر پیگیری" })
  async listReviews(@Req() request: any) {
    const roles: string[] = request.user.roles ?? [request.user.role];
    return this.magazine.listReviewQueue(request.user.id, roles);
  }

  @Get(":id")
  @ApiOperation({ summary: "مشاهده جزئیات یک مقاله مجله" })
  async getById(@Param("id") id: string, @Req() request: any) {
    const roles: string[] = request.user.roles ?? [request.user.role];
    return this.magazine.getById(id, request.user.id, roles);
  }

  @Post()
  @RequireStage("INTERN")
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: "ثبت مقاله جدید در مجله (پیش‌نویس یا ارسال برای تأیید علمی)" })
  async create(@Req() request: any, @Body() body: unknown) {
    const dto = CreateMagazineArticleDtoSchema.parse(body);
    return this.magazine.create(request.user.id, dto);
  }

  @Patch(":id")
  @RequireStage("INTERN")
  @ApiOperation({ summary: "ویرایش مقاله پیش‌نویس یا نیازمند اصلاح" })
  async update(@Param("id") id: string, @Req() request: any, @Body() body: unknown) {
    const dto = UpdateMagazineArticleDtoSchema.parse(body);
    return this.magazine.update(id, request.user.id, dto);
  }

  @Post(":id/submit")
  @RequireStage("INTERN")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "ارسال مقاله برای تأیید مدیر علمی" })
  async submit(@Param("id") id: string, @Req() request: any) {
    return this.magazine.submit(id, request.user.id);
  }

  @Post(":id/scientific-review")
  @RequireStage("INTERN")
  @RequireRoles("SCIENTIFIC_SUPERVISOR")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "تأیید علمی یا درخواست اصلاح مقاله توسط مدیر علمی" })
  async scientificReview(@Param("id") id: string, @Req() request: any, @Body() body: unknown) {
    const dto = ReviewMagazineArticleDtoSchema.parse(body);
    const roles: string[] = request.user.roles ?? [request.user.role];
    return this.magazine.scientificReview(id, request.user.id, roles, dto);
  }

  @Post(":id/tracking-review")
  @RequireStage("INTERN")
  @RequireRoles("TRACKING_DIRECTOR")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "تأیید نهایی و انتشار مقاله یا درخواست اصلاح توسط مدیر پیگیری" })
  async trackingReview(@Param("id") id: string, @Req() request: any, @Body() body: unknown) {
    const dto = ReviewMagazineArticleDtoSchema.parse(body);
    return this.magazine.trackingReview(id, request.user.id, dto);
  }

  @Delete(":id")
  @RequireRoles("TRACKING_DIRECTOR", "SYSTEM_ADMIN")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "حذف مقاله مجله توسط مدیر پیگیری یا مدیر سامانه" })
  async remove(@Param("id") id: string, @Req() request: any) {
    const roles: string[] = request.user.roles ?? (request.user.role ? [request.user.role] : []);
    return this.magazine.remove(id, request.user.id, roles);
  }
}
