import {
  hasEffectiveRole,
  isAccountProfileComplete,
  canViewUserCredentials,
  type ChangePasswordDto,
  type ReviewStudyExamDto,
  type SendStudyExamDto,
  type StudyExamPayload,
  type StudyExamSubmission,
  type SubmitStudyExamDto,
  type UserCredentialsDto,
} from "@tstaff/contracts";
import {
  encryptInitialPassword,
  decryptInitialPassword,
} from "../infrastructure/credential-cipher.js";
import { isScryptPasswordHash } from "../infrastructure/crypto-password-hasher.js";
import {
  Injectable,
  Inject,
  Optional,
  ForbiddenException,
  BadRequestException,
} from "@nestjs/common";
import { createHash, randomBytes } from "node:crypto";
import {
  LoginDto,
  CreateManagerDto,
  UpdateManagerDto,
  type DirectoryUserDto,
} from "@tstaff/contracts";
import { User } from "../domain/user.entity.js";
import {
  UserNotFoundError,
  InvalidCredentialsError,
  UserSuspendedError,
  UserAlreadyPromotedError,
  InvalidApprovedApplicantSupervisorError,
} from "../domain/user-errors.js";
import type { UserRepositoryPort } from "./ports/user.repository.port.js";
import type { PasswordHasherPort } from "./ports/password-hasher.port.js";
import { AssignmentsService } from "../../assignments/application/assignments.service.js";
import { DocumentsService } from "../../documents/application/documents.service.js";
import { AuditService } from "../../audit/application/audit.service.js";
import { NotificationsService } from "../../notifications/application/notifications.service.js";
import {
  TRANSACTION_RUNNER,
  type TransactionRunner,
} from "../../../platform/transactions/transaction-runner.js";

export const USER_REPOSITORY = Symbol("USER_REPOSITORY");
export const PASSWORD_HASHER = Symbol("PASSWORD_HASHER");

@Injectable()
export class IdentityService {
  async getUserProvinceId(userId: string): Promise<string | null> {
    return this.userRepo.findProvinceIdByUserId?.(userId) ?? null;
  }

  async isUserInProvincialScope(userId: string, managerId: string): Promise<boolean> {
    return (await this.userRepo.isUserInProvincialScope?.(userId, managerId)) ?? false;
  }

  async getUserApplicantDetails(userId: string) {
    return (await this.userRepo.findApplicantDetailsByUserId?.(userId)) ?? null;
  }

  async getUsersByApplicantIds(applicantIds: string[]): Promise<User[]> {
    if (!applicantIds.length) return [];
    if (this.userRepo.findByApplicantIds) return this.userRepo.findByApplicantIds(applicantIds);
    const users = await Promise.all(applicantIds.map((id) => this.userRepo.findByApplicantId(id)));
    return users.filter((user): user is User => user !== null);
  }

  async getDirectoryUsers(): Promise<DirectoryUserDto[]> {
    if (this.userRepo.findAllDirectoryUsers) {
      return this.userRepo.findAllDirectoryUsers();
    }
    const [managers, interns] = await Promise.all([
      this.getManagers(),
      this.getInterns(),
    ]);
    const unique = new Map<string, DirectoryUserDto>();
    for (const user of [...managers, ...interns]) {
      const json = user.toJSON();
      unique.set(user.id, {
        id: json.id,
        fullName: json.fullName ?? "کاربر",
        phoneNumber: json.phoneNumber,
        stage: json.stage,
        role: (json.role ?? json.stage) as DirectoryUserDto["role"],
        roles: (json.roles?.length
          ? json.roles
          : [json.stage]) as DirectoryUserDto["roles"],
        isActive: json.isActive,
        provinceId: null,
        createdAt: json.createdAt.toISOString(),
      });
    }
    return [...unique.values()];
  }

  constructor(
    @Inject(USER_REPOSITORY)
    private readonly userRepo: UserRepositoryPort,
    @Inject(PASSWORD_HASHER)
    private readonly passwordHasher: PasswordHasherPort,
    @Optional()
    @Inject(AssignmentsService)
    private readonly assignmentsService?: AssignmentsService,
    @Optional()
    @Inject(DocumentsService)
    private readonly documentsService?: DocumentsService,
    @Optional()
    @Inject(AuditService)
    private readonly auditService?: AuditService,
    @Optional()
    @Inject(NotificationsService)
    private readonly notificationsService?: NotificationsService,
    @Optional()
    @Inject(TRANSACTION_RUNNER)
    private readonly transactions?: TransactionRunner,
  ) {}

  /**
   * Rule FR-001 / BR-01: Create User ONLY after applicant scientific approval
   * Initial stage is strictly APPRENTICE (FR-003)
   */
  async createUserFromApprovedApplicant(applicant: {
    id: string;
    fullName: string;
    phoneNumber: string;
    initialPassword?: string;
    initialSupervisorId?: string | null;
    assignedById?: string;
    studyDocumentIds?: string[] | undefined;
  }): Promise<User> {
    if (!applicant.initialSupervisorId)
      throw new InvalidApprovedApplicantSupervisorError();
    if (
      this.assignmentsService &&
      !(await this.assignmentsService.isScientificSupervisor(
        applicant.initialSupervisorId,
      ))
    ) {
      throw new InvalidApprovedApplicantSupervisorError();
    }
    const existing = await this.userRepo.findByApplicantId(applicant.id);
    if (!existing && applicant.studyDocumentIds?.length) {
      if (!this.documentsService) throw new Error("DocumentsService is required for study assignments");
      const available = new Set((await this.documentsService.listPublished(applicant.initialSupervisorId)).map(({ id }) => id));
      if (applicant.studyDocumentIds.some((id) => !available.has(id))) {
        throw new BadRequestException("فقط اسناد منتشرشده و آمادهٔ دریافت را می‌توان انتخاب کرد.");
      }
    }
    const defaultPassword =
      applicant.initialPassword ||
      process.env.DEFAULT_APPLICANT_PASSWORD ||
      randomBytes(18).toString("base64url");
    const passwordHash =
      existing?.passwordHash ??
      (await this.passwordHasher.hash(defaultPassword));
    const user =
      existing ??
      User.create({
        id: crypto.randomUUID(),
        applicantId: applicant.id,
        studyDocumentIds: applicant.studyDocumentIds,
        phoneNumber: applicant.phoneNumber,
        fullName: applicant.fullName,
        initialPasswordHash: passwordHash,
        initialPasswordEncrypted: encryptInitialPassword(defaultPassword),
        mustChangePassword: true,
      });
    const persist = async () => {
      if (this.userRepo.saveApprovedApplicantWithSupervisor) {
        await this.userRepo.saveApprovedApplicantWithSupervisor({
          user,
          supervisorId: applicant.initialSupervisorId!,
          assignedById:
            applicant.assignedById ?? applicant.initialSupervisorId!,
        });
        return;
      }
      await this.userRepo.save(user);
      await this.assignmentsService?.assignSupervisorToUser(
        user.id,
        applicant.initialSupervisorId!,
        applicant.assignedById ?? applicant.initialSupervisorId!,
      );
    };
    if (this.transactions) await this.transactions.run(persist);
    else await persist();
    return user;
  }

  /**
   * Phase 1 (MVP) Password-based Login (OTP deferred to post-MVP)
   */
  async login(dto: LoginDto): Promise<{ user: User; token: string }> {
    const user = await this.userRepo.findByPhoneNumber(dto.phoneNumber);
    if (!user || !user.passwordHash) {
      throw new InvalidCredentialsError();
    }

    if (!user.isActive) {
      throw new UserSuspendedError(user.id);
    }

    const isMatch = await this.passwordHasher.compare(
      dto.password,
      user.passwordHash,
    );
    if (!isMatch) {
      throw new InvalidCredentialsError();
    }

    let currentUser = user;
    if (
      user.mustChangePassword &&
      (isScryptPasswordHash(user.passwordHash) || !user.initialPasswordEncrypted)
    ) {
      const updatedPassword = await this.passwordHasher.hash(dto.password);
      currentUser = user.syncReadablePassword(
        updatedPassword,
        encryptInitialPassword(dto.password),
      );
      await this.userRepo.save(currentUser);
    }

    const account = await this.ensureUserCode(currentUser);
    const token = randomBytes(32).toString("base64url");
    if (this.userRepo.createSession) {
      await this.userRepo.createSession({
        userId: user.id,
        tokenHash: createHash("sha256").update(token).digest("hex"),
        expiresAt: new Date(Date.now() + 8 * 60 * 60 * 1000),
      });
    }
    return { user: account, token };
  }

  async getAccountProfile(userId: string) {
    if (!this.userRepo.getAccountProfile) throw new Error("پروفایل در دسترس نیست.");
    return this.userRepo.getAccountProfile(userId);
  }

  async getRecordedAccountDetails(userId: string) {
    return (await this.userRepo.getAccountProfile?.(userId)) ?? null;
  }

  async updateAccountProfile(userId: string, details: import("@tstaff/contracts").AccountProfileDetails) {
    if (!this.userRepo.updateAccountProfile) throw new Error("پروفایل در دسترس نیست.");
    await this.userRepo.updateAccountProfile(userId, details);
    return this.getAccountProfile(userId);
  }

  async changePassword(userId: string, dto: ChangePasswordDto): Promise<User> {
    const user = await this.userRepo.findById(userId);
    if (!user) {
      throw new UserNotFoundError(userId);
    }
    if (!user.mustChangePassword || dto.currentPassword !== undefined) {
      if (!dto.currentPassword || !user.passwordHash) {
        throw new InvalidCredentialsError();
      }
      const matches = await this.passwordHasher.compare(
        dto.currentPassword,
        user.passwordHash,
      );
      if (!matches) {
        throw new InvalidCredentialsError();
      }
    }
    const newPasswordHash = await this.passwordHasher.hash(dto.newPassword);
    // C-2: Clear any reversible onboarding credential once the user sets their own password
    const updated = user.changePassword(newPasswordHash, null);
    await this.userRepo.save(updated);
    await this.auditService?.recordEvent({
      aggregateType: "User",
      aggregateId: userId,
      action: "USER_PASSWORD_CHANGED",
      actorId: userId,
      payload: {},
    });
    return updated;
  }

  async getUserCredentials(
    targetId: string,
    actorId: string,
    actorRoles: readonly string[],
  ): Promise<UserCredentialsDto> {
    const user =
      (await this.userRepo.findById(targetId)) ??
      (await this.userRepo.findByApplicantId(targetId));
    if (!user) {
      throw new UserNotFoundError(targetId);
    }
    const json = user.toJSON();
    const targetRoles = json.roles?.length
      ? json.roles
      : [json.role ?? json.stage];
    if (!canViewUserCredentials(actorRoles, targetRoles)) {
      throw new ForbiddenException(
        "شما مجوز مشاهده اطلاعات ورود این کاربر را ندارید.",
      );
    }
    const hasNetworkRole = actorRoles.some((role) =>
      ["SYSTEM_ADMIN", "EXECUTIVE_DIRECTOR", "TRACKING_DIRECTOR"].includes(role),
    );
    if (
      !hasNetworkRole &&
      actorRoles.includes("PROVINCIAL_DIRECTOR") &&
      this.userRepo.isUserInProvincialScope
    ) {
      const allowed = await this.userRepo.isUserInProvincialScope(user.id, actorId);
      if (!allowed) {
        throw new ForbiddenException("این کاربر در قلمرو استانی شما نیست.");
      }
    }
    await this.auditService?.recordEvent({
      aggregateType: "User",
      aggregateId: user.id,
      action: "USER_CREDENTIALS_VIEWED",
      actorId,
      payload: {},
    });
    // C-2: Never expose a user's personal chosen password or raw passwordHash.
    // Only temporary initial onboarding credentials (while mustChangePassword is true) are viewable.
    const resolvedPassword = user.mustChangePassword
      ? decryptInitialPassword(user.initialPasswordEncrypted)
      : null;
    return {
      id: user.id,
      fullName: user.fullName ?? "کاربر",
      phoneNumber: user.phoneNumber,
      userCode: json.userCode ?? null,
      role: (json.role ?? json.stage) as UserCredentialsDto["role"],
      initialPassword: resolvedPassword,
      mustChangePassword: user.mustChangePassword,
    };
  }

  async ensureUserCode(user: User): Promise<User> {
    return this.userRepo.ensureUserCode?.(user) ?? user;
  }

  async getById(id: string): Promise<User> {
    const user = await this.userRepo.findById(id);
    if (!user) {
      throw new UserNotFoundError(id);
    }
    return user;
  }

  async revokeSession(token: string): Promise<void> {
    if (!this.userRepo.revokeSession) return;
    await this.userRepo.revokeSession(
      createHash("sha256").update(token).digest("hex"),
    );
  }

  async updateAvatar(userId: string, avatarUrl: string | null): Promise<void> {
    await this.userRepo.updateAvatar(userId, avatarUrl);
    await this.auditService?.recordEvent({
      aggregateType: "User",
      aggregateId: userId,
      action: "USER_PROFILE_AVATAR_UPDATED",
      actorId: userId,
      payload: { hasAvatar: avatarUrl !== null },
    });
  }

  /**
   * Rule FR-035 / AT-12 / BR-18: Suspend user account
   */
  async suspendUser(
    userId: string,
    reason: string,
    actorId?: string,
  ): Promise<User> {
    const user = await this.userRepo.findById(userId);
    if (!user) {
      throw new UserNotFoundError(userId);
    }

    const updated = user.suspend();
    await this.userRepo.save(updated);
    await this.userRepo.revokeAllSessionsForUser?.(userId);
    await this.auditService?.recordEvent({
      aggregateType: "User",
      aggregateId: userId,
      action: "USER_SUSPENDED",
      actorId,
      payload: { reason },
    });
    await this.notificationsService?.createNotification({
      userId,
      type: "USER_SUSPENDED",
      title: "تعلیق حساب کاربری",
      body: `حساب کاربری شما به دلیل «${reason}» تعلیق شد.`,
      isCritical: true,
    });
    return updated;
  }

  /**
   * Rule FR-035 / AT-12 / BR-18: Reactivate suspended user account
   */
  async reactivateUser(
    userId: string,
    reason?: string,
    actorId?: string,
  ): Promise<User> {
    const user = await this.userRepo.findById(userId);
    if (!user) {
      throw new UserNotFoundError(userId);
    }

    const updated = user.reactivate();
    await this.userRepo.save(updated);
    await this.auditService?.recordEvent({
      aggregateType: "User",
      aggregateId: userId,
      action: "USER_REACTIVATED",
      actorId,
      payload: reason ? { reason } : {},
    });
    await this.notificationsService?.createNotification({
      userId,
      type: "USER_REACTIVATED",
      title: "رفع تعلیق حساب کاربری",
      body: "حساب کاربری شما مجدداً فعال گردید.",
      isCritical: true,
    });
    return updated;
  }

  /**
   * Rule: Tracking Director creates other system managers
   */
  async createManager(dto: CreateManagerDto, actorId?: string): Promise<User> {
    const existing = await this.userRepo.findByPhoneNumber(dto.phoneNumber);
    if (existing) {
      throw new Error("کاربری با این شماره همراه از قبل در سامانه ثبت شده است");
    }

    const passwordHash = await this.passwordHasher.hash(dto.password);

    const user = User.reconstitute({
      id: crypto.randomUUID(),
      phoneNumber: dto.phoneNumber,
      passwordHash,
      initialPasswordEncrypted: encryptInitialPassword(dto.password),
      mustChangePassword: true,
      stage: "INTERN", // Managers possess full intern+ authority
      isActive: true,
      isMfaEnabled: false,
      fullName: dto.fullName,
      role: dto.role,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const persist = async () => {
      await this.userRepo.save(user);
      await this.auditService?.recordEvent({
        aggregateType: "User", aggregateId: user.id, action: "MANAGER_ACCOUNT_CREATED",
        actorId, payload: { role: dto.role },
      });
      return user;
    };
    return this.transactions ? this.transactions.run(persist) : persist();
  }

  async updateManager(
    managerId: string,
    dto: UpdateManagerDto,
    actorId?: string,
  ): Promise<User> {
    const existing = await this.userRepo.findById(managerId);
    if (!existing) {
      throw new UserNotFoundError(managerId);
    }
    if (dto.phoneNumber !== existing.phoneNumber) {
      const conflict = await this.userRepo.findByPhoneNumber(dto.phoneNumber);
      if (conflict && conflict.id !== managerId) {
        throw new BadRequestException("کاربری با این شماره همراه از قبل در سامانه ثبت شده است");
      }
    }
    const passwordHash = dto.password
      ? await this.passwordHasher.hash(dto.password)
      : existing.passwordHash;
    const initialPasswordEncrypted = dto.password
      ? encryptInitialPassword(dto.password)
      : existing.initialPasswordEncrypted;
    const mustChangePassword = dto.password ? true : existing.mustChangePassword;

    const updated = User.reconstitute({
      ...existing.toJSON(),
      fullName: dto.fullName,
      phoneNumber: dto.phoneNumber,
      role: dto.role,
      roles: [dto.role],
      passwordHash,
      initialPasswordEncrypted,
      mustChangePassword,
      avatarUrl: existing.avatarUrl,
      updatedAt: new Date(),
    });

    const persist = async () => {
      await this.userRepo.save(updated);
      await this.userRepo.replaceRole?.(managerId, dto.role);
      const existingRoles = existing.toJSON().roles ?? (existing.role ? [existing.role] : []);
      const roleChanged =
        existingRoles.length !== 1 || existingRoles[0] !== dto.role;
      if (dto.password || roleChanged) {
        await this.userRepo.revokeAllSessionsForUser?.(managerId);
      }
      await this.auditService?.recordEvent({
        aggregateType: "User",
        aggregateId: managerId,
        action: "MANAGER_ACCOUNT_UPDATED",
        actorId,
        payload: { role: dto.role },
      });
      return updated;
    };
    return this.transactions ? this.transactions.run(persist) : persist();
  }

  /**
   * Fetch all registered managers in the system
   */
  async getManagers(): Promise<User[]> {
    return this.userRepo.findAllManagers();
  }

  async getInterns(): Promise<User[]> {
    return (await this.userRepo.findAllInterns?.()) ?? [];
  }

  async isScientificSupervisorAssignedToUser(
    userId: string,
    supervisorId: string,
  ): Promise<boolean> {
    return (
      this.assignmentsService?.isSupervisorAssignedToUser(
        userId,
        supervisorId,
      ) ?? false
    );
  }

  /**
   * Apprentice Study Evaluation methods
   */
  async requestStudyEvaluation(userId: string, notes?: string) {
    const user = await this.userRepo.findById(userId);
    if (!user) {
      throw new UserNotFoundError(userId);
    }
    if (user.stage !== "APPRENTICE") throw new UserAlreadyPromotedError(userId);
    if (this.userRepo.getAccountProfile && !isAccountProfileComplete(await this.userRepo.getAccountProfile(userId))) {
      throw new BadRequestException("پیش از درخواست ارتقا، اطلاعات حساب من را تکمیل کنید.");
    }
    if (!this.documentsService)
      throw new Error("DocumentsService is required for study evaluation");
    const studySnapshot = await this.documentsService.getStudySnapshot(userId, user.studyDocumentIds);
    const create = async () => {
      const evaluation = await this.userRepo.createStudyEvaluation(userId, notes, studySnapshot.completedDocuments);
      if (this.notificationsService && this.assignmentsService) {
        const supervisor = (await this.assignmentsService.getSupervisorsForUser(userId))?.find(({ revokedAt }) => !revokedAt);
        if (supervisor) await this.notificationsService.createNotification({
          userId: supervisor.supervisorId, type: "STUDY_EVALUATION_REQUESTED", title: "درخواست ارزیابی مطالعه",
          body: "درخواست کارآموز در کارتابل ارزیابی آمادهٔ بررسی است.", isCritical: false,
        });
      }
      return evaluation;
    };
    return this.transactions ? this.transactions.run(create) : create();
  }

  async getPendingStudyEvaluations(supervisorId: string, roles: string[] = []) {
    if (hasEffectiveRole(roles, "TRACKING_DIRECTOR")) return this.userRepo.getPendingStudyEvaluations();
    if (!this.assignmentsService) return [];
    const assigned = new Set(
      (await this.assignmentsService.getUsersForSupervisor(supervisorId)).map(
        (user) => user.id,
      ),
    );
    return (await this.userRepo.getPendingStudyEvaluations()).filter((item) =>
      assigned.has(item.userId),
    );
  }

  async getStudyExamArchive(actorId?: string, roles: string[] = []) {
    if (!this.userRepo.getStudyExamArchive) return [];
    const archive = await this.userRepo.getStudyExamArchive();
    if (hasEffectiveRole(roles, "TRACKING_DIRECTOR")) {
      return archive;
    }
    if (!actorId || !this.assignmentsService) {
      return [];
    }
    const assigned = new Set(
      (await this.assignmentsService.getUsersForSupervisor(actorId)).map(
        (user) => user.id,
      ),
    );
    return archive.filter((item) => assigned.has(item.userId));
  }

  async getStudyEvaluationForSupervisor(userId: string) {
    return this.userRepo.getStudyEvaluationByUserId(userId);
  }

  async getStudyEvaluationForUser(userId: string) {
    const record = await this.userRepo.getStudyEvaluationByUserId(userId);
    if (!record || !record.examPayload || record.examSubmission) return record;
    return {
      ...record,
      examPayload: {
        ...record.examPayload,
        questions: record.examPayload.questions.map(({ correctOptionIndex: _hidden, ...rest }) => rest),
      },
    };
  }

  async sendStudyExam(
    evaluationId: string,
    supervisorId: string,
    dto: SendStudyExamDto,
    roles: string[] = [],
  ) {
    const evaluation = this.userRepo.getStudyEvaluationById
      ? await this.userRepo.getStudyEvaluationById(evaluationId)
      : (await this.userRepo.getPendingStudyEvaluations()).find((item) => item.id === evaluationId) ?? null;
    if (!evaluation) throw new BadRequestException("درخواست ارزیابی یافت نشد");
    if (evaluation.status !== "PENDING") {
      throw new BadRequestException("فقط برای درخواست‌های در انتظار ارزیابی می‌توان آزمون ارسال کرد");
    }
    if (
      !hasEffectiveRole(roles, "TRACKING_DIRECTOR") &&
      (!this.assignmentsService ||
        !(await this.assignmentsService.isSupervisorAssignedToUser(evaluation.userId, supervisorId)))
    ) {
      throw new ForbiddenException("این کارآموز به شما منتسب نشده است");
    }
    if (!this.userRepo.assignStudyExam) {
      throw new BadRequestException("قابلیت ارسال آزمون در این محیط فعال نیست");
    }
    const payload: StudyExamPayload = {
      title: dto.title,
      ...(dto.instructions ? { instructions: dto.instructions } : {}),
      passingScore: dto.passingScore ?? 60,
      questions: dto.questions,
      sentAt: new Date().toISOString(),
      sentById: supervisorId,
    };
    const updated = await this.userRepo.assignStudyExam(evaluationId, supervisorId, payload);
    if (this.notificationsService) {
      await this.notificationsService.createNotification({
        userId: evaluation.userId,
        type: "STUDY_EXAM_ASSIGNED",
        title: "آزمون ارزیابی ارسال شد",
        body: `مدیر علمی آزمون «${dto.title}» را برای شما ارسال کرده است. برای شرکت در آزمون به بخش منابع آموزشی مراجعه کنید.`,
        isCritical: false,
      });
    }
    return updated;
  }

  async submitStudyExam(
    evaluationId: string,
    userId: string,
    dto: SubmitStudyExamDto,
  ) {
    const evaluation = this.userRepo.getStudyEvaluationById
      ? await this.userRepo.getStudyEvaluationById(evaluationId)
      : await this.userRepo.getStudyEvaluationByUserId(userId);
    if (!evaluation || evaluation.id !== evaluationId || evaluation.userId !== userId) {
      throw new ForbiddenException("دسترسی به این آزمون مجاز نیست");
    }
    if (evaluation.status !== "PENDING") {
      throw new BadRequestException("این درخواست ارزیابی بسته شده است");
    }
    if (!evaluation.examPayload) {
      throw new BadRequestException("هنوز آزمونی برای این درخواست ارسال نشده است");
    }
    if (evaluation.examSubmission) {
      throw new BadRequestException("پاسخ این آزمون قبلاً ثبت شده است");
    }
    if (!this.userRepo.submitStudyExam) {
      throw new BadRequestException("قابلیت ثبت آزمون در این محیط فعال نیست");
    }
    const answerByQuestionId = new Map(dto.answers.map((a) => [a.questionId, a]));
    let gradedQuestionsCount = 0;
    let correctCount = 0;
    for (const question of evaluation.examPayload.questions) {
      const answer = answerByQuestionId.get(question.id);
      if (question.type === "MULTIPLE_CHOICE" && question.correctOptionIndex !== undefined) {
        gradedQuestionsCount += 1;
        if (answer?.selectedOptionIndex === question.correctOptionIndex) {
          correctCount += 1;
        }
      }
    }
    const autoScore =
      gradedQuestionsCount > 0 ? Math.round((correctCount / gradedQuestionsCount) * 100) : null;
    const hasDescriptive = evaluation.examPayload.questions.some((q) => q.type === "DESCRIPTIVE");
    const passingScore = evaluation.examPayload.passingScore ?? 60;
    const passed = hasDescriptive
      ? null
      : autoScore !== null
        ? autoScore >= passingScore
        : null;
    const submission: StudyExamSubmission = {
      answers: dto.answers,
      autoScore,
      correctCount,
      gradedQuestionsCount,
      passed,
      submittedAt: new Date().toISOString(),
    };
    const updated = await this.userRepo.submitStudyExam(evaluationId, submission);
    if (this.notificationsService) {
      const targetSupervisorId =
        evaluation.supervisorId ||
        (await this.assignmentsService?.getSupervisorsForUser(userId))?.find(({ revokedAt }) => !revokedAt)?.supervisorId;
      if (targetSupervisorId) {
        await this.notificationsService.createNotification({
          userId: targetSupervisorId,
          type: "STUDY_EXAM_SUBMITTED",
          title: "پاسخ آزمون کارآموز ثبت شد",
          body: `کارآموز آزمون «${evaluation.examPayload.title}» را تکمیل کرد و نتیجه در کارتابل ارزیابی قابل مشاهده است.`,
          isCritical: false,
        });
      }
    }
    return updated;
  }

  async reviewStudyExam(
    evaluationId: string,
    supervisorId: string,
    dto: ReviewStudyExamDto,
    roles: string[] = [],
  ) {
    const evaluation = this.userRepo.getStudyEvaluationById
      ? await this.userRepo.getStudyEvaluationById(evaluationId)
      : (await this.userRepo.getPendingStudyEvaluations()).find((item) => item.id === evaluationId) ?? null;
    if (!evaluation) throw new BadRequestException("درخواست ارزیابی یافت نشد");
    if (evaluation.status !== "PENDING") {
      throw new BadRequestException("این درخواست ارزیابی بسته شده است");
    }
    if (
      !hasEffectiveRole(roles, "TRACKING_DIRECTOR") &&
      (!this.assignmentsService ||
        !(await this.assignmentsService.isSupervisorAssignedToUser(evaluation.userId, supervisorId)))
    ) {
      throw new ForbiddenException("این کارآموز به شما منتسب نشده است");
    }
    if (!evaluation.examSubmission || !this.userRepo.submitStudyExam) {
      throw new BadRequestException("هنوز پاسخی برای این آزمون ثبت نشده است");
    }
    const updatedSubmission: StudyExamSubmission = {
      ...evaluation.examSubmission,
      ...(dto.score !== undefined ? { autoScore: dto.score } : {}),
      passed: dto.passed,
    };
    return this.userRepo.submitStudyExam(evaluationId, updatedSubmission);
  }

  async getAssignedStudyDocuments(userId: string) {
    const user = await this.getById(userId);
    if (!this.documentsService) throw new Error("DocumentsService is required for study assignments");
    const ids = new Set(user.studyDocumentIds);
    return (await this.documentsService.listPublished(userId))
      .filter(({ id, currentVersion }) => ids.size ? ids.has(id) : currentVersion.isRequired)
      .map((document) => ({ ...document, currentVersion: { ...document.currentVersion, isRequired: true } }));
  }

  async promoteToActivist(
    userId: string,
    actorId: string,
    actorRoles: string[] = [],
    notes?: string,
  ) {
    if (
      !hasEffectiveRole(actorRoles, "TRACKING_DIRECTOR") &&
      (!this.assignmentsService ||
        !(await this.assignmentsService.isSupervisorAssignedToUser(userId, actorId)))
    ) {
      throw new ForbiddenException("این کاربر به شما منتسب نشده است");
    }

    const user = await this.userRepo.findById(userId);
    if (!user) {
      throw new UserNotFoundError(userId);
    }
    const promoted = user.promoteToActivist();

    if (!this.userRepo.grantRole) {
      throw new BadRequestException("قابلیت ارتقا به کنشگر در این محیط فعال نیست");
    }

    const run = async () => {
      await this.userRepo.grantRole!(userId, "ACTIVIST");
      await this.auditService?.recordEvent({
        aggregateType: "User",
        aggregateId: userId,
        actorId,
        action: "USER_PROMOTED_ACTIVIST",
        payload: {
          stage: user.stage,
          ...(notes?.trim() ? { notes: notes.trim() } : {}),
        },
      });
      await this.notificationsService?.createNotification({
        userId,
        type: "USER_PROMOTED_ACTIVIST",
        title: "ارتقا به نقش کنشگر",
        body: "حساب شما به نقش کنشگر ارتقا یافت. اکنون می‌توانید از دکمهٔ تغییر فضا در نوار بالا بین پنل پژوهشگر و کنشگر جابه‌جا شوید.",
        isCritical: false,
      });
      return promoted;
    };

    return this.transactions ? this.transactions.run(run) : run();
  }

  async decideStudyEvaluation(
    evaluationId: string,
    supervisorId: string,
    decision: "APPROVED" | "REVISION_REQUIRED",
    feedback: string,
    roles: string[] = [],
    score?: number,
  ) {
    const pendingList = await this.userRepo.getPendingStudyEvaluations();
    const targetEvaluation = pendingList.find((item) => item.id === evaluationId);
    if (!hasEffectiveRole(roles, "TRACKING_DIRECTOR") && (
      !this.assignmentsService ||
      !(await this.assignmentsService.isSupervisorAssignedToUser(
        targetEvaluation?.userId ?? "",
        supervisorId,
      ))
    ))
      throw new ForbiddenException("این کارآموز به شما منتسب نشده است");
    if (
      decision === "APPROVED" &&
      this.userRepo.submitStudyExam &&
      targetEvaluation?.examSubmission?.passed !== true
    ) {
      throw new BadRequestException(
        "تا پیش از قبولی کارآموز در آزمون، امکان تأیید و ارتقا به کارورز وجود ندارد",
      );
    }
    const save = async () => {
      const updatedRecord = await this.userRepo.decideStudyEvaluation(
        evaluationId,
        supervisorId,
        decision,
        feedback,
        score,
      );

      // If approved, automatically promote the apprentice to INTERN!
      if (decision === "APPROVED") {
        const user = await this.userRepo.findById(updatedRecord.userId);
        if (user && user.stage === "APPRENTICE") {
          const promoted = user.promoteToIntern();
          await this.userRepo.save(promoted);
        }
      }

      await this.notificationsService?.createNotification({
        userId: updatedRecord.userId, type: "STUDY_EVALUATION_DECIDED", title: "نتیجهٔ ارزیابی مطالعه",
        body: decision === "APPROVED" ? "ارتقای شما به کارورز تأیید شد." : "بازخورد ارزیابی را در منابع آموزشی ببینید.",
        isCritical: false,
      });
      return updatedRecord;
    };
    return this.transactions ? this.transactions.run(save) : save();
  }

  /**
   * Support Tickets methods
   */
  async createSupportTicket(
    userId: string,
    subject: string,
    description: string,
  ) {
    const create = async () => {
      const ticket = await this.userRepo.createSupportTicket(userId, subject, description);
      if (this.notificationsService) {
        const managers = (await this.getDirectoryUsers()).filter((user) =>
          user.isActive && user.id !== userId && user.roles.includes("SUPPORT_DIRECTOR"),
        );
        await Promise.all(managers.map(({ id }) => this.notificationsService!.createNotification({
          userId: id, type: "SUPPORT_TICKET_CREATED", title: "درخواست پشتیبانی جدید",
          body: "یک درخواست تازه در کارتابل پشتیبانی ثبت شد.", isCritical: false,
        })));
      }
      return ticket;
    };
    return this.transactions ? this.transactions.run(create) : create();
  }

  async getSupportTickets() {
    return this.userRepo.getAllSupportTickets();
  }

  async resolveSupportTicket(
    ticketId: string,
    response: string,
    status: "RESOLVED" | "CLOSED",
  ) {
    const resolve = async () => {
      const ticket = await this.userRepo.resolveSupportTicket(ticketId, response, status);
      await this.notificationsService?.createNotification({
        userId: ticket.userId, type: "SUPPORT_TICKET_UPDATED", title: "به‌روزرسانی درخواست پشتیبانی",
        body: "نتیجهٔ درخواست خود را در بخش پشتیبانی ببینید.", isCritical: false,
      });
      return ticket;
    };
    return this.transactions ? this.transactions.run(resolve) : resolve();
  }
}
