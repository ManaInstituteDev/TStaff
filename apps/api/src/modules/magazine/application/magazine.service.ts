import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import { PrismaService, type Prisma } from "@tstaff/database";
import {
  hasEffectiveRole,
  type CreateMagazineArticleDto,
  type MagazineArticleDto,
  type ReviewMagazineArticleDto,
  type UpdateMagazineArticleDto,
} from "@tstaff/contracts";
import { AssignmentsService } from "../../assignments/application/assignments.service.js";
import { NotificationsService } from "../../notifications/application/notifications.service.js";
import { AuditService } from "../../audit/application/audit.service.js";
import {
  sanitizeMagazineHtml,
  stripHtmlToText,
} from "../domain/sanitize-magazine-html.js";

const articleInclude = {
  author: {
    select: {
      id: true,
      phoneNumber: true,
      profile: { select: { firstName: true, lastName: true } },
    },
  },
  bannerFile: { select: { id: true, originalName: true } },
} satisfies Prisma.MagazineArticleInclude;

type ArticleRow = Prisma.MagazineArticleGetPayload<{ include: typeof articleInclude }>;

function fullName(profile?: { firstName: string; lastName: string } | null): string {
  return profile ? `${profile.firstName} ${profile.lastName}`.trim() : "";
}

@Injectable()
export class MagazineService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AssignmentsService) private readonly assignments: AssignmentsService,
    @Optional() @Inject(NotificationsService) private readonly notifications?: NotificationsService,
    @Optional() @Inject(AuditService) private readonly audit?: AuditService,
  ) {}

  async canUserDownloadBanner(
    fileId: string,
    userId: string,
    roles: string[],
  ): Promise<boolean> {
    const articles = await this.prisma.magazineArticle.findMany({
      where: { bannerFileId: fileId },
      select: { authorId: true, supervisorId: true, status: true },
    });
    if (articles.length === 0) return false;
    if (articles.some((a) => a.status === "PUBLISHED")) return true;
    if (
      hasEffectiveRole(roles, "TRACKING_DIRECTOR") ||
      roles.includes("EXECUTIVE_DIRECTOR") ||
      roles.includes("SYSTEM_ADMIN")
    ) {
      return true;
    }
    for (const article of articles) {
      if (article.authorId === userId || article.supervisorId === userId) return true;
      if (
        roles.includes("SCIENTIFIC_SUPERVISOR") &&
        (await this.assignments.isSupervisorAssignedToUser(article.authorId, userId))
      ) {
        return true;
      }
    }
    return false;
  }

  async listPublished(query?: string, topic?: string): Promise<MagazineArticleDto[]> {
    const trimmedQ = query?.trim();
    const trimmedTopic = topic?.trim();
    const rows = await this.prisma.magazineArticle.findMany({
      where: {
        status: "PUBLISHED",
        ...(trimmedTopic ? { topic: trimmedTopic } : {}),
        ...(trimmedQ
          ? {
              OR: [
                { title: { contains: trimmedQ, mode: "insensitive" } },
                { topic: { contains: trimmedQ, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      include: articleInclude,
      orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
      take: 100,
    });
    return this.mapArticles(rows);
  }

  async listMine(authorId: string): Promise<MagazineArticleDto[]> {
    const rows = await this.prisma.magazineArticle.findMany({
      where: { authorId },
      include: articleInclude,
      orderBy: { updatedAt: "desc" },
    });
    return this.mapArticles(rows);
  }

  async listReviewQueue(actorId: string, roles: string[]): Promise<MagazineArticleDto[]> {
    const isTracking = hasEffectiveRole(roles, "TRACKING_DIRECTOR") || roles.includes("EXECUTIVE_DIRECTOR");
    if (isTracking) {
      const rows = await this.prisma.magazineArticle.findMany({
        where: {
          status: { in: ["PENDING_TRACKING", "PENDING_SCIENTIFIC"] },
        },
        include: articleInclude,
        orderBy: { updatedAt: "desc" },
      });
      return this.mapArticles(rows);
    }
    const assigned = await this.assignments.getUsersForSupervisor(actorId);
    const assignedIds = assigned.map((u) => u.id);
    const rows = await this.prisma.magazineArticle.findMany({
      where: {
        status: "PENDING_SCIENTIFIC",
        OR: [
          { supervisorId: actorId },
          ...(assignedIds.length > 0 ? [{ authorId: { in: assignedIds } }] : []),
        ],
      },
      include: articleInclude,
      orderBy: { updatedAt: "desc" },
    });
    return this.mapArticles(rows);
  }

  async getById(id: string, actorId: string, roles: string[]): Promise<MagazineArticleDto> {
    const row = await this.prisma.magazineArticle.findUnique({
      where: { id },
      include: articleInclude,
    });
    if (!row) throw new NotFoundException("مقاله یافت نشد");
    if (row.status !== "PUBLISHED") {
      const allowed =
        row.authorId === actorId ||
        row.supervisorId === actorId ||
        hasEffectiveRole(roles, "TRACKING_DIRECTOR") ||
        roles.includes("EXECUTIVE_DIRECTOR") ||
        roles.includes("SYSTEM_ADMIN") ||
        (roles.includes("SCIENTIFIC_SUPERVISOR") &&
          (await this.assignments.isSupervisorAssignedToUser(row.authorId, actorId)));
      if (!allowed) throw new ForbiddenException("دسترسی به این مقاله مجاز نیست");
    }
    const [mapped] = await this.mapArticles([row]);
    return mapped!;
  }

  async create(authorId: string, dto: CreateMagazineArticleDto): Promise<MagazineArticleDto> {
    const sanitized = sanitizeMagazineHtml(dto.contentHtml);
    if (stripHtmlToText(sanitized).length < 5) {
      throw new BadRequestException("متن مقاله نمی‌تواند خالی یا بسیار کوتاه باشد");
    }
    if (dto.bannerFileId) {
      await this.assertBannerOwned(dto.bannerFileId, authorId);
    }
    const supervisorId = await this.getActiveSupervisorId(authorId);
    const initialStatus = dto.submit ? "PENDING_SCIENTIFIC" : "DRAFT";

    const created = await this.prisma.magazineArticle.create({
      data: {
        authorId,
        supervisorId,
        title: dto.title,
        topic: dto.topic,
        contentHtml: sanitized,
        bannerFileId: dto.bannerFileId ?? null,
        status: initialStatus,
      },
      include: articleInclude,
    });

    if (initialStatus === "PENDING_SCIENTIFIC") {
      await this.notifyScientificReviewers(supervisorId, created.title);
    }
    await this.audit?.recordEvent({
      aggregateType: "MagazineArticle",
      aggregateId: created.id,
      actorId: authorId,
      action: initialStatus === "PENDING_SCIENTIFIC" ? "MAGAZINE_ARTICLE_SUBMITTED" : "MAGAZINE_ARTICLE_CREATED",
      payload: { title: created.title, topic: created.topic },
    });

    const [mapped] = await this.mapArticles([created]);
    return mapped!;
  }

  async update(
    id: string,
    authorId: string,
    dto: UpdateMagazineArticleDto,
  ): Promise<MagazineArticleDto> {
    const existing = await this.prisma.magazineArticle.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException("مقاله یافت نشد");
    if (existing.authorId !== authorId) {
      throw new ForbiddenException("فقط نویسنده مجاز به ویرایش این مقاله است");
    }
    if (existing.status !== "DRAFT" && existing.status !== "REVISION_REQUIRED") {
      throw new BadRequestException("فقط مقالات در وضعیت پیش‌نویس یا نیازمند اصلاح قابل ویرایش هستند");
    }

    let nextHtml = existing.contentHtml;
    if (dto.contentHtml !== undefined) {
      nextHtml = sanitizeMagazineHtml(dto.contentHtml);
      if (stripHtmlToText(nextHtml).length < 5) {
        throw new BadRequestException("متن مقاله نمی‌تواند خالی یا بسیار کوتاه باشد");
      }
    }
    if (dto.bannerFileId) {
      await this.assertBannerOwned(dto.bannerFileId, authorId);
    }

    const nextStatus = dto.submit ? "PENDING_SCIENTIFIC" : existing.status;
    const supervisorId = existing.supervisorId ?? (await this.getActiveSupervisorId(authorId));
    const updated = await this.prisma.magazineArticle.update({
      where: { id },
      data: {
        supervisorId,
        ...(dto.title !== undefined ? { title: dto.title } : {}),
        ...(dto.topic !== undefined ? { topic: dto.topic } : {}),
        contentHtml: nextHtml,
        ...(dto.bannerFileId !== undefined ? { bannerFileId: dto.bannerFileId } : {}),
        status: nextStatus,
      },
      include: articleInclude,
    });

    if (dto.submit) {
      await this.notifyScientificReviewers(supervisorId, updated.title);
    }

    const [mapped] = await this.mapArticles([updated]);
    return mapped!;
  }

  async submit(id: string, authorId: string): Promise<MagazineArticleDto> {
    const existing = await this.prisma.magazineArticle.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException("مقاله یافت نشد");
    if (existing.authorId !== authorId) {
      throw new ForbiddenException("فقط نویسنده مجاز به ارسال این مقاله است");
    }
    if (existing.status !== "DRAFT" && existing.status !== "REVISION_REQUIRED") {
      throw new BadRequestException("این مقاله قبلاً ارسال یا منتشر شده است");
    }
    const supervisorId = existing.supervisorId ?? (await this.getActiveSupervisorId(authorId));
    const updated = await this.prisma.magazineArticle.update({
      where: { id },
      data: {
        supervisorId,
        status: "PENDING_SCIENTIFIC",
      },
      include: articleInclude,
    });
    await this.notifyScientificReviewers(supervisorId, updated.title);
    const [mapped] = await this.mapArticles([updated]);
    return mapped!;
  }

  async scientificReview(
    id: string,
    reviewerId: string,
    roles: string[],
    dto: ReviewMagazineArticleDto,
  ): Promise<MagazineArticleDto> {
    const existing = await this.prisma.magazineArticle.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException("مقاله یافت نشد");
    if (existing.status !== "PENDING_SCIENTIFIC") {
      throw new BadRequestException("این مقاله در انتظار تأیید مدیر علمی نیست");
    }
    const authorized =
      hasEffectiveRole(roles, "TRACKING_DIRECTOR") ||
      existing.supervisorId === reviewerId ||
      (await this.assignments.isSupervisorAssignedToUser(existing.authorId, reviewerId));
    if (!authorized) {
      throw new ForbiddenException("شما مدیر علمی این نویسنده نیستید");
    }
    if (dto.decision === "REVISION_REQUIRED" && !dto.note?.trim()) {
      throw new BadRequestException("برای درخواست اصلاح، ثبت توضیح الزامی است");
    }

    const updated = await this.prisma.magazineArticle.update({
      where: { id },
      data: {
        status: dto.decision === "APPROVED" ? "PENDING_TRACKING" : "REVISION_REQUIRED",
        scientificReviewerId: reviewerId,
        scientificNote: dto.note?.trim() || null,
        scientificReviewedAt: new Date(),
      },
      include: articleInclude,
    });

    if (dto.decision === "APPROVED") {
      await this.notifyRole("TRACKING_DIRECTOR", {
        type: "MAGAZINE_PENDING_TRACKING",
        title: "مقاله مجله آمادهٔ تأیید و انتشار",
        body: `مقاله «${updated.title}» توسط مدیر علمی تأیید شد و منتظر تأیید نهایی شما برای انتشار است.`,
      });
      await this.notifications?.createNotification({
        userId: updated.authorId,
        type: "MAGAZINE_SCIENTIFIC_APPROVED",
        title: "تأیید علمی مقاله مجله",
        body: `مقاله «${updated.title}» توسط مدیر علمی تأیید شد و برای تأیید نهایی به مدیر پیگیری ارسال گردید.`,
        isCritical: false,
      });
    } else {
      await this.notifications?.createNotification({
        userId: updated.authorId,
        type: "MAGAZINE_REVISION_REQUIRED",
        title: "درخواست اصلاح مقاله مجله",
        body: `مدیر علمی درخواست اصلاح برای مقاله «${updated.title}» ثبت کرد: ${dto.note ?? ""}`,
        isCritical: false,
      });
    }
    await this.audit?.recordEvent({
      aggregateType: "MagazineArticle",
      aggregateId: id,
      actorId: reviewerId,
      action:
        dto.decision === "APPROVED"
          ? "MAGAZINE_ARTICLE_SCIENTIFIC_APPROVED"
          : "MAGAZINE_ARTICLE_REVISION_REQUIRED",
      payload: { note: dto.note ?? null },
    });

    const [mapped] = await this.mapArticles([updated]);
    return mapped!;
  }

  async trackingReview(
    id: string,
    reviewerId: string,
    dto: ReviewMagazineArticleDto,
  ): Promise<MagazineArticleDto> {
    const existing = await this.prisma.magazineArticle.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException("مقاله یافت نشد");
    if (existing.status !== "PENDING_TRACKING") {
      throw new BadRequestException("این مقاله هنوز به تأیید مدیر علمی نرسیده است");
    }
    if (dto.decision === "REVISION_REQUIRED" && !dto.note?.trim()) {
      throw new BadRequestException("برای درخواست اصلاح، ثبت توضیح الزامی است");
    }

    const updated = await this.prisma.magazineArticle.update({
      where: { id },
      data: {
        status: dto.decision === "APPROVED" ? "PUBLISHED" : "REVISION_REQUIRED",
        trackingReviewerId: reviewerId,
        trackingNote: dto.note?.trim() || null,
        trackingReviewedAt: new Date(),
        ...(dto.decision === "APPROVED" ? { publishedAt: new Date() } : {}),
      },
      include: articleInclude,
    });

    await this.notifications?.createNotification({
      userId: updated.authorId,
      type: dto.decision === "APPROVED" ? "MAGAZINE_PUBLISHED" : "MAGAZINE_REVISION_REQUIRED",
      title:
        dto.decision === "APPROVED"
          ? "مقاله شما در مجله منتشر شد"
          : "درخواست اصلاح مقاله مجله",
      body:
        dto.decision === "APPROVED"
          ? `مقاله «${updated.title}» توسط مدیر پیگیری تأیید شد و اکنون برای همهٔ کاربران قابل مشاهده است.`
          : `مدیر پیگیری درخواست اصلاح برای مقاله «${updated.title}» ثبت کرد: ${dto.note ?? ""}`,
      isCritical: false,
    });
    await this.audit?.recordEvent({
      aggregateType: "MagazineArticle",
      aggregateId: id,
      actorId: reviewerId,
      action:
        dto.decision === "APPROVED"
          ? "MAGAZINE_ARTICLE_PUBLISHED"
          : "MAGAZINE_ARTICLE_REVISION_REQUIRED",
      payload: { note: dto.note ?? null },
    });

    const [mapped] = await this.mapArticles([updated]);
    return mapped!;
  }

  async remove(
    id: string,
    actorId: string,
    roles: string[],
  ): Promise<{ deleted: true; id: string }> {
    const authorized =
      hasEffectiveRole(roles, "TRACKING_DIRECTOR") ||
      hasEffectiveRole(roles, "SYSTEM_ADMIN");
    if (!authorized) {
      throw new ForbiddenException(
        "فقط مدیر پیگیری یا مدیر سامانه مجاز به حذف مقاله مجله است",
      );
    }
    const existing = await this.prisma.magazineArticle.findUnique({
      where: { id },
    });
    if (!existing) throw new NotFoundException("مقاله یافت نشد");

    await this.prisma.magazineArticle.delete({ where: { id } });
    await this.audit?.recordEvent({
      aggregateType: "MagazineArticle",
      aggregateId: id,
      actorId,
      action: "MAGAZINE_ARTICLE_DELETED",
      payload: {
        title: existing.title,
        topic: existing.topic,
        authorId: existing.authorId,
        status: existing.status,
        bannerFileId: existing.bannerFileId,
      },
    });

    return { deleted: true, id };
  }

  private async assertBannerOwned(fileId: string, authorId: string) {
    const file = await this.prisma.storedObject.findUnique({
      where: { id: fileId },
      select: { id: true, uploadedById: true },
    });
    if (!file) throw new BadRequestException("فایل بنر یافت نشد");
    if (file.uploadedById !== authorId) {
      throw new ForbiddenException("فایل بنر متعلق به این کاربر نیست");
    }
  }

  private async getActiveSupervisorId(userId: string): Promise<string | null> {
    const list = await this.assignments.getSupervisorsForUser(userId);
    return list.find((item) => !item.revokedAt)?.supervisorId ?? null;
  }

  private async notifyScientificReviewers(supervisorId: string | null, title: string) {
    if (supervisorId && this.notifications) {
      await this.notifications.createNotification({
        userId: supervisorId,
        type: "MAGAZINE_PENDING_SCIENTIFIC",
        title: "مقاله جدید در انتظار تأیید علمی",
        body: `پژوهشگر مقاله «${title}» را برای بررسی و تأیید علمی به مجله ارسال کرده است.`,
        isCritical: false,
      });
      return;
    }
    await this.notifyRole("TRACKING_DIRECTOR", {
      type: "MAGAZINE_PENDING_SCIENTIFIC",
      title: "مقاله جدید در انتظار تأیید علمی",
      body: `مقاله «${title}» برای بررسی ارسال شده است.`,
    });
  }

  private async notifyRole(
    roleName: string,
    payload: { type: string; title: string; body: string },
  ) {
    if (!this.notifications) return;
    const users = await this.prisma.user.findMany({
      where: {
        isActive: true,
        userRoles: { some: { role: { name: roleName } } },
      },
      select: { id: true },
    });
    await Promise.all(
      users.map((u) =>
        this.notifications!.createNotification({
          userId: u.id,
          ...payload,
          isCritical: false,
        }),
      ),
    );
  }

  private async mapArticles(rows: ArticleRow[]): Promise<MagazineArticleDto[]> {
    const ids = new Set<string>();
    for (const row of rows) {
      if (row.supervisorId) ids.add(row.supervisorId);
      if (row.scientificReviewerId) ids.add(row.scientificReviewerId);
      if (row.trackingReviewerId) ids.add(row.trackingReviewerId);
    }
    const users = ids.size
      ? await this.prisma.user.findMany({
          where: { id: { in: [...ids] } },
          select: { id: true, profile: { select: { firstName: true, lastName: true } } },
        })
      : [];
    const nameMap = new Map(users.map((u) => [u.id, fullName(u.profile) || null]));

    return rows.map((row) => ({
      id: row.id,
      authorId: row.authorId,
      authorName: fullName(row.author.profile) || row.author.phoneNumber,
      supervisorId: row.supervisorId ?? null,
      supervisorName: row.supervisorId ? nameMap.get(row.supervisorId) ?? null : null,
      title: row.title,
      topic: row.topic,
      contentHtml: row.contentHtml,
      bannerFileId: row.bannerFileId ?? null,
      bannerOriginalName: row.bannerFile?.originalName ?? null,
      status: row.status,
      scientificReviewerName: row.scientificReviewerId
        ? nameMap.get(row.scientificReviewerId) ?? null
        : null,
      scientificNote: row.scientificNote ?? null,
      scientificReviewedAt: row.scientificReviewedAt
        ? row.scientificReviewedAt.toISOString()
        : null,
      trackingReviewerName: row.trackingReviewerId
        ? nameMap.get(row.trackingReviewerId) ?? null
        : null,
      trackingNote: row.trackingNote ?? null,
      trackingReviewedAt: row.trackingReviewedAt
        ? row.trackingReviewedAt.toISOString()
        : null,
      publishedAt: row.publishedAt ? row.publishedAt.toISOString() : null,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    }));
  }
}
