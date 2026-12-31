import { randomInt } from "node:crypto";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import { PrismaService, Prisma } from "@tstaff/database";
import {
  hasEffectiveRole,
  SCENARIO_EXECUTION_STAGE_ORDER,
  SCENARIO_EXECUTION_STAGE_LABELS,
  type ActivistOptionDto,
  type AssignScenarioExecutionDto,
  type DecideScenarioExecutionRequestDto,
  type RequestScenarioExecutionDto,
  type ReviewScenarioExecutionStageDto,
  type ScenarioBankForActivistItem,
  type ScenarioExecutionDto,
  type ScenarioExecutionFileInfo,
  type ScenarioExecutionReviewerRole,
  type ScenarioExecutionStageType,
  type SubmitScenarioExecutionStageDto,
} from "@tstaff/contracts";
import { AssignmentsService } from "../../assignments/application/assignments.service.js";
import { FilesService } from "../../files/application/files.service.js";
import { NotificationsService } from "../../notifications/application/notifications.service.js";
import { AuditService } from "../../audit/application/audit.service.js";

const executionInclude = {
  scenario: { select: { id: true, title: true, summary: true } },
  activist: {
    select: {
      id: true,
      phoneNumber: true,
      profile: { select: { firstName: true, lastName: true } },
    },
  },
  stages: {
    include: {
      file: { select: { id: true, originalName: true, mimeType: true, fileSizeBytes: true } },
      visualReportFile: { select: { id: true, originalName: true, mimeType: true, fileSizeBytes: true } },
      reviews: { orderBy: { createdAt: "desc" as const } },
    },
  },
} satisfies Prisma.ScenarioExecutionInclude;

type ExecutionRow = Prisma.ScenarioExecutionGetPayload<{ include: typeof executionInclude }>;

function fullNameFromProfile(profile?: { firstName: string; lastName: string } | null): string {
  return profile ? `${profile.firstName} ${profile.lastName}`.trim() : "";
}

function mapFile(
  file?: { id: string; originalName: string; mimeType: string; fileSizeBytes: bigint } | null,
): ScenarioExecutionFileInfo | null {
  if (!file) return null;
  return {
    id: file.id,
    originalName: file.originalName,
    mimeType: file.mimeType,
    fileSizeBytes: Number(file.fileSizeBytes),
  };
}

function generateExecutionCode(): string {
  const year = new Date().getFullYear();
  const suffix = String(randomInt(100000, 999999));
  return `SE-${year}-${suffix}`;
}

@Injectable()
export class ScenarioExecutionsService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AssignmentsService) private readonly assignments: AssignmentsService,
    @Inject(FilesService) private readonly files: FilesService,
    @Optional() @Inject(NotificationsService) private readonly notifications?: NotificationsService,
    @Optional() @Inject(AuditService) private readonly audit?: AuditService,
  ) {}

  async canUserDownloadFile(fileId: string, userId: string, roles: string[]): Promise<boolean> {
    const stages = await this.prisma.scenarioExecutionStage.findMany({
      where: {
        OR: [{ fileId }, { visualReportFileId: fileId }],
      },
      select: {
        execution: {
          select: { activistId: true },
        },
      },
    });
    if (stages.length === 0) return false;
    if (hasEffectiveRole(roles, "TRACKING_DIRECTOR") || roles.includes("EXECUTIVE_DIRECTOR")) {
      return true;
    }
    for (const { execution } of stages) {
      if (execution.activistId === userId) return true;
      // H-10: Check active supervisor assignment & role instead of stale supervisorId
      if (
        roles.includes("SCIENTIFIC_SUPERVISOR") &&
        (await this.assignments.isSupervisorAssignedToUser(execution.activistId, userId))
      ) {
        return true;
      }
    }
    return false;
  }

  async listBankForActivist(activistId: string, query?: string): Promise<ScenarioBankForActivistItem[]> {
    const trimmed = query?.trim();
    const scenarios = await this.prisma.scenario.findMany({
      where: {
        status: "APPROVED_INTERNAL",
        ...(trimmed
          ? {
              OR: [
                { title: { contains: trimmed, mode: "insensitive" } },
                { summary: { contains: trimmed, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    const myExecutions = await this.prisma.scenarioExecution.findMany({
      where: { activistId },
      orderBy: { createdAt: "desc" },
      select: { id: true, scenarioId: true, status: true },
    });
    const latestByScenario = new Map<string, { id: string; status: ScenarioBankForActivistItem["myExecutionStatus"] }>();
    for (const ex of myExecutions) {
      if (!latestByScenario.has(ex.scenarioId)) {
        latestByScenario.set(ex.scenarioId, { id: ex.id, status: ex.status });
      }
    }
    return scenarios.map((sc) => {
      const existing = latestByScenario.get(sc.id);
      return {
        id: sc.id,
        title: sc.title,
        summary: sc.summary,
        content: sc.content,
        version: sc.version,
        createdAt: sc.createdAt.toISOString(),
        myExecutionStatus: existing?.status ?? null,
        myExecutionId: existing?.id ?? null,
      };
    });
  }

  async listActivistOptions(actorId: string, roles: string[]): Promise<ActivistOptionDto[]> {
    const canSeeAll = hasEffectiveRole(roles, "TRACKING_DIRECTOR") || roles.includes("EXECUTIVE_DIRECTOR");
    let allowedUserIds: Set<string> | null = null;
    if (!canSeeAll) {
      const assigned = await this.assignments.getUsersForSupervisor(actorId);
      allowedUserIds = new Set(assigned.map((u) => u.id));
      if (allowedUserIds.size === 0) return [];
    }
    const activists = await this.prisma.user.findMany({
      where: {
        isActive: true,
        stage: "INTERN",
        userRoles: { some: { role: { name: "ACTIVIST" } } },
        ...(allowedUserIds ? { id: { in: [...allowedUserIds] } } : {}),
      },
      include: {
        profile: true,
        supervisedResearchers: {
          where: { revokedAt: null },
          include: { supervisor: { include: { profile: true } } },
          take: 1,
        },
      },
      orderBy: { createdAt: "desc" },
    });
    return activists.map((u) => {
      const supProfile = u.supervisedResearchers[0]?.supervisor?.profile;
      return {
        id: u.id,
        fullName: fullNameFromProfile(u.profile) || u.phoneNumber,
        phoneNumber: u.phoneNumber,
        supervisorName: fullNameFromProfile(supProfile) || null,
      };
    });
  }

  async listMyExecutions(activistId: string): Promise<ScenarioExecutionDto[]> {
    const rows = await this.prisma.scenarioExecution.findMany({
      where: { activistId },
      include: executionInclude,
      orderBy: { createdAt: "desc" },
    });
    return this.mapExecutions(rows);
  }

  async listForManager(actorId: string, roles: string[]): Promise<ScenarioExecutionDto[]> {
    const canSeeAll = hasEffectiveRole(roles, "TRACKING_DIRECTOR") || roles.includes("EXECUTIVE_DIRECTOR");
    if (canSeeAll) {
      const rows = await this.prisma.scenarioExecution.findMany({
        include: executionInclude,
        orderBy: { createdAt: "desc" },
      });
      return this.mapExecutions(rows);
    }
    const assigned = await this.assignments.getUsersForSupervisor(actorId);
    const assignedIds = assigned.map((u) => u.id);
    if (assignedIds.length === 0) return [];
    const rows = await this.prisma.scenarioExecution.findMany({
      where: {
        activistId: { in: assignedIds },
      },
      include: executionInclude,
      orderBy: { createdAt: "desc" },
    });
    return this.mapExecutions(rows);
  }

  async getById(id: string, actorId: string, roles: string[]): Promise<ScenarioExecutionDto> {
    const row = await this.prisma.scenarioExecution.findUnique({
      where: { id },
      include: executionInclude,
    });
    if (!row) throw new NotFoundException("پرونده اجرای سناریو یافت نشد");
    const allowed =
      row.activistId === actorId ||
      hasEffectiveRole(roles, "TRACKING_DIRECTOR") ||
      roles.includes("EXECUTIVE_DIRECTOR") ||
      (roles.includes("SCIENTIFIC_SUPERVISOR") &&
        (await this.assignments.isSupervisorAssignedToUser(row.activistId, actorId)));
    if (!allowed) throw new ForbiddenException("دسترسی به این پرونده اجرای سناریو مجاز نیست");
    const [mapped] = await this.mapExecutions([row]);
    return mapped!;
  }

  async requestExecution(activistId: string, dto: RequestScenarioExecutionDto): Promise<ScenarioExecutionDto> {
    const scenario = await this.ensureBankScenario(dto.scenarioId);
    const supervisorId = await this.getActiveSupervisorId(activistId);

    const created = await this.prisma.runInTransaction(async () => {
      await this.prisma.$queryRaw`SELECT 1::integer FROM pg_advisory_xact_lock(hashtext(${`${scenario.id}:${activistId}`}))`;
      await this.ensureNoActiveExecution(scenario.id, activistId);
      return this.prisma.scenarioExecution.create({
        data: {
          code: generateExecutionCode(),
          scenarioId: scenario.id,
          activistId,
          supervisorId,
          origin: "ACTIVIST_REQUESTED",
          status: "PENDING_APPROVAL",
          requestNote: dto.note ?? null,
          stages: {
            create: SCENARIO_EXECUTION_STAGE_ORDER.map((stageType) => ({
              stageType,
              status: "LOCKED",
            })),
          },
        },
        include: executionInclude,
      });
    });

    await this.notifyRole("TRACKING_DIRECTOR", {
      type: "SCENARIO_EXECUTION_REQUESTED",
      title: "درخواست انتخاب سناریو توسط کنشگر",
      body: `کنشگر درخواست اجرای سناریو «${scenario.title}» را ثبت کرده است و منتظر تأیید شما است.`,
    });
    await this.audit?.recordEvent({
      aggregateType: "ScenarioExecution",
      aggregateId: created.id,
      actorId: activistId,
      action: "SCENARIO_EXECUTION_REQUESTED",
      payload: { scenarioId: scenario.id, activistId },
    });

    const [mapped] = await this.mapExecutions([created]);
    return mapped!;
  }

  async assignExecution(
    actorId: string,
    roles: string[],
    dto: AssignScenarioExecutionDto,
  ): Promise<ScenarioExecutionDto> {
    const canSeeAll = hasEffectiveRole(roles, "TRACKING_DIRECTOR") || roles.includes("EXECUTIVE_DIRECTOR");
    if (
      !canSeeAll &&
      !(await this.assignments.isSupervisorAssignedToUser(dto.activistId, actorId))
    ) {
      throw new ForbiddenException("این کنشگر به شما منتسب نشده است");
    }

    const activist = await this.prisma.user.findUnique({
      where: { id: dto.activistId },
      include: { userRoles: { include: { role: true } } },
    });
    if (!activist || !activist.isActive || activist.stage !== "INTERN") {
      throw new BadRequestException("کاربر انتخاب‌شده باید پژوهشگر فعال باشد");
    }
    if (!activist.userRoles.some((ur) => ur.role.name === "ACTIVIST")) {
      throw new BadRequestException("این کاربر هنوز نقش کنشگر ندارد");
    }

    const scenario = await this.ensureBankScenario(dto.scenarioId);
    const supervisorId = await this.getActiveSupervisorId(dto.activistId);

    const created = await this.prisma.runInTransaction(async () => {
      await this.prisma.$queryRaw`SELECT 1::integer FROM pg_advisory_xact_lock(hashtext(${`${scenario.id}:${dto.activistId}`}))`;
      await this.ensureNoActiveExecution(scenario.id, dto.activistId);
      return this.prisma.scenarioExecution.create({
        data: {
          code: generateExecutionCode(),
          scenarioId: scenario.id,
          activistId: dto.activistId,
          supervisorId,
          origin: "MANAGER_ASSIGNED",
          status: "ACTIVE",
          assignedById: actorId,
          decisionReason: dto.note ?? null,
          decidedAt: new Date(),
          stages: {
            create: SCENARIO_EXECUTION_STAGE_ORDER.map((stageType, idx) => ({
              stageType,
              status: idx === 0 ? "OPEN" : "LOCKED",
            })),
          },
        },
        include: executionInclude,
      });
    });

    await this.notifications?.createNotification({
      userId: dto.activistId,
      type: "SCENARIO_EXECUTION_ASSIGNED",
      title: "سناریوی جدید برای اجرا تخصیص یافت",
      body: `سناریو «${scenario.title}» برای شما تخصیص داده شد و مرحلهٔ برنامه‌ریزی اجرایی باز است.`,
      isCritical: false,
    });
    await this.audit?.recordEvent({
      aggregateType: "ScenarioExecution",
      aggregateId: created.id,
      actorId,
      action: "SCENARIO_EXECUTION_ASSIGNED",
      payload: { scenarioId: scenario.id, activistId: dto.activistId },
    });

    const [mapped] = await this.mapExecutions([created]);
    return mapped!;
  }

  async decideRequest(
    executionId: string,
    actorId: string,
    dto: DecideScenarioExecutionRequestDto,
  ): Promise<ScenarioExecutionDto> {
    const execution = await this.prisma.scenarioExecution.findUnique({
      where: { id: executionId },
      include: executionInclude,
    });
    if (!execution) throw new NotFoundException("درخواست انتخاب سناریو یافت نشد");
    if (execution.status !== "PENDING_APPROVAL") {
      throw new ConflictException("این درخواست قبلاً تعیین تکلیف شده است");
    }

    const updated = await this.prisma.runInTransaction(async () => {
      const nextStatus = dto.decision === "APPROVED" ? "ACTIVE" : "REJECTED";
      const result = await this.prisma.scenarioExecution.updateMany({
        where: { id: executionId, status: "PENDING_APPROVAL" },
        data: {
          status: nextStatus,
          approvedById: actorId,
          decisionReason: dto.reason ?? null,
          decidedAt: new Date(),
        },
      });
      if (result.count !== 1) {
        throw new ConflictException({
          code: "STALE_REVISION",
          message: "این درخواست قبلاً تعیین تکلیف شده است",
        });
      }
      if (dto.decision === "APPROVED") {
        await this.prisma.scenarioExecutionStage.updateMany({
          where: { executionId, stageType: "EXECUTIVE_PLANNING" },
          data: { status: "OPEN" },
        });
      }
      return this.prisma.scenarioExecution.findUniqueOrThrow({
        where: { id: executionId },
        include: executionInclude,
      });
    });

    await this.notifications?.createNotification({
      userId: execution.activistId,
      type: dto.decision === "APPROVED" ? "SCENARIO_EXECUTION_APPROVED" : "SCENARIO_EXECUTION_REJECTED",
      title:
        dto.decision === "APPROVED"
          ? "انتخاب سناریو تأیید شد"
          : "درخواست اجرای سناریو رد شد",
      body:
        dto.decision === "APPROVED"
          ? `اجرای سناریو «${execution.scenario.title}» تأیید شد و مرحلهٔ برنامه‌ریزی اجرایی برای شما باز است.`
          : `درخواست اجرای سناریو «${execution.scenario.title}» رد شد.${dto.reason ? ` دلیل: ${dto.reason}` : ""}`,
      isCritical: false,
    });
    if (dto.decision === "APPROVED" && execution.supervisorId) {
      await this.notifications?.createNotification({
        userId: execution.supervisorId,
        type: "SCENARIO_EXECUTION_APPROVED",
        title: "شروع اجرای سناریو توسط کنشگر",
        body: `اجرای سناریو «${execution.scenario.title}» برای کنشگر تحت راهبری شما تأیید شد.`,
        isCritical: false,
      });
    }
    await this.audit?.recordEvent({
      aggregateType: "ScenarioExecution",
      aggregateId: executionId,
      actorId,
      action: dto.decision === "APPROVED" ? "SCENARIO_EXECUTION_APPROVED" : "SCENARIO_EXECUTION_REJECTED",
      payload: { reason: dto.reason ?? null },
    });

    const [mapped] = await this.mapExecutions([updated]);
    return mapped!;
  }

  async submitStage(
    executionId: string,
    stageType: ScenarioExecutionStageType,
    activistId: string,
    dto: SubmitScenarioExecutionStageDto,
  ): Promise<ScenarioExecutionDto> {
    const execution = await this.prisma.scenarioExecution.findUnique({
      where: { id: executionId },
      include: executionInclude,
    });
    if (!execution) throw new NotFoundException("پرونده اجرای سناریو یافت نشد");
    if (execution.activistId !== activistId) {
      throw new ForbiddenException("فقط کنشگر صاحب این پرونده مجاز به ارسال فایل است");
    }
    if (execution.status !== "ACTIVE") {
      throw new BadRequestException("این پرونده اجرا فعال نیست");
    }
    const stage = execution.stages.find((s) => s.stageType === stageType);
    if (!stage) throw new NotFoundException("مرحله یافت نشد");
    if (stage.status !== "OPEN" && stage.status !== "REVISION_REQUIRED") {
      throw new BadRequestException("این مرحله در وضعیت قابل ارسال نیست");
    }
    if (dto.expectedVersion !== undefined && dto.expectedVersion !== stage.version) {
      throw new ConflictException({
        code: "STALE_REVISION",
        message: "نسخه مرحله تغییر کرده است؛ صفحه را تازه‌سازی کنید",
      });
    }

    // H-9: Enforce scan status, isVirusScanned, owner, and MIME/purpose validation
    await this.files.assertReadyForUse(dto.fileId, activistId, "document");
    if (stageType === "EXPERIENCE_RECORD" && dto.visualReportFileId) {
      await this.files.assertReadyForUse(dto.visualReportFileId, activistId, "visual_report");
    }

    const nextVersion = stage.status === "REVISION_REQUIRED" ? stage.version + 1 : stage.version;
    await this.prisma.runInTransaction(async () => {
      const result = await this.prisma.scenarioExecutionStage.updateMany({
        where: {
          id: stage.id,
          status: stage.status,
          version: stage.version,
        },
        data: {
          status: "SUBMITTED",
          version: nextVersion,
          fileId: dto.fileId,
          visualReportFileId:
            stageType === "EXPERIENCE_RECORD"
              ? (dto.visualReportFileId ?? stage.visualReportFileId ?? null)
              : null,
          ...(stageType === "EXPERIENCE_RECORD" && dto.questionAnswers
            ? { questionAnswers: dto.questionAnswers as Prisma.InputJsonValue }
            : {}),
          executiveApproved: false,
          scientificApproved: false,
          submittedAt: new Date(),
        },
      });
      if (result.count !== 1) {
        throw new ConflictException({
          code: "STALE_REVISION",
          message: "وضعیت یا نسخه مرحله تغییر کرده است؛ صفحه را تازه‌سازی کنید",
        });
      }
    });

    const stageLabel = SCENARIO_EXECUTION_STAGE_LABELS[stageType];
    await this.notifyRole("EXECUTIVE_DIRECTOR", {
      type: "SCENARIO_EXECUTION_STAGE_SUBMITTED",
      title: `ارسال مرحله «${stageLabel}» سناریو`,
      body: `کنشگر فایل مرحله «${stageLabel}» برای سناریو «${execution.scenario.title}» را ارسال کرده است.`,
    });
    if (execution.supervisorId) {
      await this.notifications?.createNotification({
        userId: execution.supervisorId,
        type: "SCENARIO_EXECUTION_STAGE_SUBMITTED",
        title: `ارسال مرحله «${stageLabel}» سناریو`,
        body: `کنشگر فایل مرحله «${stageLabel}» برای سناریو «${execution.scenario.title}» را ارسال کرده است.`,
        isCritical: false,
      });
    }
    await this.audit?.recordEvent({
      aggregateType: "ScenarioExecution",
      aggregateId: executionId,
      actorId: activistId,
      action: "SCENARIO_EXECUTION_STAGE_SUBMITTED",
      payload: { stageType, version: nextVersion },
    });

    const refreshed = await this.prisma.scenarioExecution.findUniqueOrThrow({
      where: { id: executionId },
      include: executionInclude,
    });
    const [mapped] = await this.mapExecutions([refreshed]);
    return mapped!;
  }

  async reviewStage(
    executionId: string,
    stageType: ScenarioExecutionStageType,
    reviewerId: string,
    roles: string[],
    dto: ReviewScenarioExecutionStageDto,
  ): Promise<ScenarioExecutionDto> {
    const execution = await this.prisma.scenarioExecution.findUnique({
      where: { id: executionId },
      include: executionInclude,
    });
    if (!execution) throw new NotFoundException("پرونده اجرای سناریو یافت نشد");
    if (execution.status !== "ACTIVE") {
      throw new BadRequestException("این پرونده اجرا فعال نیست");
    }
    const stage = execution.stages.find((s) => s.stageType === stageType);
    if (!stage) throw new NotFoundException("مرحله یافت نشد");
    if (stage.status !== "SUBMITTED") {
      throw new BadRequestException("این مرحله در انتظار بررسی نیست");
    }

    const isExecutive = roles.includes("EXECUTIVE_DIRECTOR");
    // H-10: Do not trust stale execution.supervisorId; verify active assignment & role
    const isScientificEligible =
      hasEffectiveRole(roles, "TRACKING_DIRECTOR") ||
      (roles.includes("SCIENTIFIC_SUPERVISOR") &&
        (await this.assignments.isSupervisorAssignedToUser(execution.activistId, reviewerId)));

    let reviewerRole: ScenarioExecutionReviewerRole;
    if (dto.reviewerRole === "EXECUTIVE_DIRECTOR") {
      if (!isExecutive) throw new ForbiddenException("ثبت تأیید اجرایی فقط برای مدیر اجرایی مجاز است");
      reviewerRole = "EXECUTIVE_DIRECTOR";
    } else if (dto.reviewerRole === "SCIENTIFIC_SUPERVISOR") {
      if (!isScientificEligible) throw new ForbiddenException("شما مجاز به تأیید علمی این کنشگر نیستید");
      reviewerRole = "SCIENTIFIC_SUPERVISOR";
    } else if (isExecutive && !stage.executiveApproved) {
      reviewerRole = "EXECUTIVE_DIRECTOR";
    } else if (isScientificEligible && !stage.scientificApproved) {
      reviewerRole = "SCIENTIFIC_SUPERVISOR";
    } else if (isExecutive) {
      reviewerRole = "EXECUTIVE_DIRECTOR";
    } else if (isScientificEligible) {
      reviewerRole = "SCIENTIFIC_SUPERVISOR";
    } else {
      throw new ForbiddenException("دسترسی برای بررسی این مرحله ندارید");
    }

    if (dto.decision === "REVISION_REQUIRED" && !dto.reason?.trim()) {
      throw new BadRequestException("برای درخواست اصلاح، ثبت دلیل الزامی است");
    }

    const stageLabel = SCENARIO_EXECUTION_STAGE_LABELS[stageType];
    const updated = await this.prisma.runInTransaction(async () => {
      // H-11: Lock stage row to eliminate concurrent lost-update / overwrite races (D-02)
      await this.prisma.$queryRaw`SELECT id FROM "scenario_execution_stages" WHERE id = ${stage.id} FOR UPDATE`;
      const freshStage = await this.prisma.scenarioExecutionStage.findUniqueOrThrow({
        where: { id: stage.id },
      });
      if (freshStage.status !== "SUBMITTED") {
        throw new ConflictException({
          code: "STALE_REVISION",
          message: "این مرحله دیگر در انتظار بررسی نیست",
        });
      }
      if (dto.expectedVersion !== undefined && freshStage.version !== dto.expectedVersion) {
        throw new ConflictException({
          code: "STALE_REVISION",
          message: "نسخه مرحله تغییر کرده است؛ صفحه را تازه‌سازی کنید",
        });
      }
      if (
        dto.decision === "APPROVED" &&
        ((reviewerRole === "EXECUTIVE_DIRECTOR" && freshStage.executiveApproved) ||
          (reviewerRole === "SCIENTIFIC_SUPERVISOR" && freshStage.scientificApproved))
      ) {
        throw new ConflictException({
          code: "STALE_REVISION",
          message: "تأیید این نقش برای نسخه فعلی قبلاً ثبت شده است",
        });
      }

      await this.prisma.scenarioExecutionReview.upsert({
        where: {
          stageId_submissionVersion_reviewerRole: {
            stageId: freshStage.id,
            submissionVersion: freshStage.version,
            reviewerRole,
          },
        },
        create: {
          stageId: freshStage.id,
          submissionVersion: freshStage.version,
          reviewerId,
          reviewerRole,
          decision: dto.decision,
          reason: dto.reason?.trim() || null,
        },
        update: {
          reviewerId,
          decision: dto.decision,
          reason: dto.reason?.trim() || null,
        },
      });

      if (dto.decision === "REVISION_REQUIRED") {
        await this.prisma.scenarioExecutionStage.update({
          where: { id: freshStage.id },
          data: {
            status: "REVISION_REQUIRED",
            executiveApproved: false,
            scientificApproved: false,
          },
        });
      } else {
        const nextExec = reviewerRole === "EXECUTIVE_DIRECTOR" ? true : freshStage.executiveApproved;
        const nextSci = reviewerRole === "SCIENTIFIC_SUPERVISOR" ? true : freshStage.scientificApproved;
        const bothApproved = nextExec && nextSci;

        await this.prisma.scenarioExecutionStage.update({
          where: { id: freshStage.id },
          data: {
            executiveApproved: nextExec,
            scientificApproved: nextSci,
            status: bothApproved ? "APPROVED" : "SUBMITTED",
          },
        });

        if (bothApproved) {
          const currentIndex = SCENARIO_EXECUTION_STAGE_ORDER.indexOf(stageType);
          const nextStageType = SCENARIO_EXECUTION_STAGE_ORDER[currentIndex + 1];
          if (nextStageType) {
            await this.prisma.scenarioExecutionStage.updateMany({
              where: { executionId, stageType: nextStageType, status: "LOCKED" },
              data: { status: "OPEN" },
            });
          } else {
            await this.prisma.scenarioExecution.update({
              where: { id: executionId },
              data: { status: "COMPLETED" },
            });
          }
        }
      }

      return this.prisma.scenarioExecution.findUniqueOrThrow({
        where: { id: executionId },
        include: executionInclude,
      });
    });

    const refreshedStage = updated.stages.find((s) => s.stageType === stageType);
    const roleLabel = reviewerRole === "EXECUTIVE_DIRECTOR" ? "مدیر اجرایی" : "مدیر علمی";
    await this.notifications?.createNotification({
      userId: execution.activistId,
      type: dto.decision === "APPROVED" ? "SCENARIO_EXECUTION_STAGE_APPROVED" : "SCENARIO_EXECUTION_STAGE_REVISION",
      title:
        dto.decision === "APPROVED"
          ? refreshedStage?.status === "APPROVED"
            ? `تأیید نهایی مرحله «${stageLabel}»`
            : `تأیید ${roleLabel} برای مرحله «${stageLabel}»`
          : `درخواست اصلاح در مرحله «${stageLabel}»`,
      body:
        dto.decision === "APPROVED"
          ? refreshedStage?.status === "APPROVED"
            ? updated.status === "COMPLETED"
              ? `هر سه مرحلهٔ اجرای سناریو «${execution.scenario.title}» با موفقیت تأیید و تکمیل شد.`
              : `مرحله «${stageLabel}» توسط مدیر اجرایی و مدیر علمی تأیید شد و مرحلهٔ بعدی باز گردید.`
            : `${roleLabel} مرحله «${stageLabel}» را تأیید کرد؛ در انتظار تأیید مدیر دیگر.`
          : `${roleLabel} درخواست اصلاح برای مرحله «${stageLabel}» ثبت کرد: ${dto.reason ?? ""}`,
      isCritical: false,
    });
    await this.audit?.recordEvent({
      aggregateType: "ScenarioExecution",
      aggregateId: executionId,
      actorId: reviewerId,
      action: "SCENARIO_EXECUTION_STAGE_REVIEWED",
      payload: { stageType, reviewerRole, decision: dto.decision, version: stage.version },
    });

    const [mapped] = await this.mapExecutions([updated]);
    return mapped!;
  }

  private async ensureBankScenario(scenarioId: string) {
    const scenario = await this.prisma.scenario.findUnique({ where: { id: scenarioId } });
    if (!scenario || scenario.status !== "APPROVED_INTERNAL") {
      throw new BadRequestException("فقط سناریوهای منتشرشده در بانک داخلی قابل انتخاب یا تخصیص هستند");
    }
    return scenario;
  }

  private async ensureNoActiveExecution(scenarioId: string, activistId: string) {
    const existing = await this.prisma.scenarioExecution.findFirst({
      where: {
        scenarioId,
        activistId,
        status: { in: ["PENDING_APPROVAL", "ACTIVE"] },
      },
      select: { id: true, status: true },
    });
    if (existing) {
      throw new ConflictException(
        existing.status === "PENDING_APPROVAL"
          ? "درخواست اجرای این سناریو قبلاً ثبت شده و در انتظار تأیید است"
          : "این سناریو هم‌اکنون در حال اجرا توسط این کنشگر است",
      );
    }
  }

  private async getActiveSupervisorId(userId: string): Promise<string | null> {
    const supervisors = await this.assignments.getSupervisorsForUser(userId);
    return supervisors.find((s) => !s.revokedAt)?.supervisorId ?? null;
  }

  private async notifyRole(
    roleName: string,
    notification: { type: string; title: string; body: string },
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
          ...notification,
          isCritical: false,
        }),
      ),
    );
  }

  private async mapExecutions(rows: ExecutionRow[]): Promise<ScenarioExecutionDto[]> {
    const userIds = new Set<string>();
    for (const row of rows) {
      if (row.supervisorId) userIds.add(row.supervisorId);
      for (const stage of row.stages) {
        for (const rev of stage.reviews) userIds.add(rev.reviewerId);
      }
    }
    const users = userIds.size
      ? await this.prisma.user.findMany({
          where: { id: { in: [...userIds] } },
          select: { id: true, profile: { select: { firstName: true, lastName: true } } },
        })
      : [];
    const nameMap = new Map(users.map((u) => [u.id, fullNameFromProfile(u.profile) || null]));

    return rows.map((row) => ({
      id: row.id,
      code: row.code,
      scenarioId: row.scenarioId,
      scenarioTitle: row.scenario.title,
      scenarioSummary: row.scenario.summary,
      activistId: row.activistId,
      activistName: fullNameFromProfile(row.activist.profile) || row.activist.phoneNumber,
      activistPhone: row.activist.phoneNumber,
      supervisorId: row.supervisorId ?? null,
      supervisorName: row.supervisorId ? nameMap.get(row.supervisorId) ?? null : null,
      origin: row.origin,
      status: row.status,
      requestNote: row.requestNote ?? null,
      decisionReason: row.decisionReason ?? null,
      decidedAt: row.decidedAt ? row.decidedAt.toISOString() : null,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      stages: SCENARIO_EXECUTION_STAGE_ORDER.map((type) => {
        const stage = row.stages.find((s) => s.stageType === type)!;
        return {
          id: stage.id,
          stageType: stage.stageType,
          status: stage.status,
          version: stage.version,
          file: mapFile(stage.file),
          visualReportFile: mapFile(stage.visualReportFile),
          questionAnswers: (stage.questionAnswers as Record<string, string> | null) ?? null,
          executiveApproved: stage.executiveApproved,
          scientificApproved: stage.scientificApproved,
          submittedAt: stage.submittedAt ? stage.submittedAt.toISOString() : null,
          reviews: stage.reviews.map((rev) => ({
            id: rev.id,
            submissionVersion: rev.submissionVersion,
            reviewerId: rev.reviewerId,
            reviewerName: nameMap.get(rev.reviewerId) ?? null,
            reviewerRole: rev.reviewerRole,
            decision: rev.decision,
            reason: rev.reason ?? null,
            createdAt: rev.createdAt.toISOString(),
          })),
        };
      }),
    }));
  }
}
