import { NotificationsService } from "../../notifications/application/notifications.service.js";
import { FilesService } from "../../files/application/files.service.js";
import { IdentityService } from "../../identity/application/identity.service.js";
import { Injectable, Inject, Optional } from "@nestjs/common";
import {
  ApplicantIntake,
  ReviewApplicantDecisionDto,
} from "@tstaff/contracts";
import { Applicant } from "../domain/applicant.entity.js";
import {
  ApplicantNotFoundError,
  ApplicantAlreadyExistsError,
  InvalidInitialSupervisorError,
  InvalidInitialProvincialManagerError,
  ApplicantAllocationConflictError,
  StaleApplicantReviewError,
} from "../domain/applicant-errors.js";
import type { ApplicantFilter, ApplicantRepositoryPort } from "./ports/applicant.repository.port.js";
import { AssignmentsService } from "../../assignments/application/assignments.service.js";
import { AuditService } from "../../audit/application/audit.service.js";
import {
  TRANSACTION_RUNNER,
  type TransactionRunner,
} from "../../../platform/transactions/transaction-runner.js";

export const APPLICANT_REPOSITORY = Symbol("APPLICANT_REPOSITORY");
export const APPLICANT_APPROVED_HOOK = Symbol("APPLICANT_APPROVED_HOOK");

export interface ApplicantApprovedHook {
  onApplicantApproved(applicant: {
    id: string;
    fullName: string;
    phoneNumber: string;
    createdById: string;
    provinceId: string;
    initialSupervisorId?: string | null;
    assignedById?: string;
    studyDocumentIds?: string[] | undefined;
  }): Promise<void>;
}

@Injectable()
export class ApplicantsService {
  constructor(
    @Inject(APPLICANT_REPOSITORY)
    private readonly applicantRepo: ApplicantRepositoryPort,
    @Inject(APPLICANT_APPROVED_HOOK)
    private readonly approvedHook: ApplicantApprovedHook,
    @Inject(AssignmentsService)
    private readonly assignmentsService: AssignmentsService,
    @Optional()
    @Inject(AuditService)
    private readonly auditService?: AuditService,
    @Optional()
    @Inject(TRANSACTION_RUNNER)
    private readonly transactions?: TransactionRunner,
    @Optional() @Inject(NotificationsService) private readonly notifications?: NotificationsService,
    @Optional() @Inject(IdentityService) private readonly identity?: IdentityService,
    @Optional() @Inject(FilesService) private readonly files?: FilesService,
  ) {}

  async createDraft(
    dto: ApplicantIntake,
    createdById?: string,
  ): Promise<Applicant> {
    const existingByPhone = await this.applicantRepo.findByPhoneNumber(
      dto.phoneNumber,
    );
    if (
      existingByPhone &&
      existingByPhone.status !== "ARCHIVED" &&
      existingByPhone.status !== "REJECTED"
    ) {
      throw new ApplicantAlreadyExistsError("شماره همراه", dto.phoneNumber);
    }

    if (dto.nationalId) {
      const existingByNationalId = await this.applicantRepo.findByNationalId(
        dto.nationalId,
      );
      if (
        existingByNationalId &&
        existingByNationalId.status !== "ARCHIVED" &&
        existingByNationalId.status !== "REJECTED"
      ) {
        throw new ApplicantAlreadyExistsError("کد ملی", dto.nationalId);
      }
    }

    const id = crypto.randomUUID();
    const applicant = Applicant.create({
      id,
      fullName: dto.fullName,
      nationalId: dto.nationalId,
      phoneNumber: dto.phoneNumber,
      age: dto.age,
      provinceId: dto.provinceId ?? null,
      city: dto.city ?? null,
      initialSupervisorId: null,
      createdById: createdById ?? null,
      educationLevel: dto.education ?? null,
      fieldOfStudy: dto.fieldOfStudy ?? null,
      notes: dto.notes ?? null,
      rejectionReason: null,
    });

    await this.applicantRepo.save(applicant);
    await this.auditService?.recordEvent({
      aggregateType: "Applicant",
      aggregateId: id,
      action: "APPLICANT_DRAFT_CREATED",
      actorId: createdById,
      payload: { provinceId: dto.provinceId ?? null },
    });
    return applicant;
  }

  async getPendingAllocationQueue(): Promise<Applicant[]> {
    if (this.applicantRepo.findPendingAllocationQueue) return this.applicantRepo.findPendingAllocationQueue();
    return this.applicantRepo.findAll({ status: "APPROVED_PENDING_ASSIGNMENT" });
  }

  async assignInitialSupervisor(
    applicantId: string,
    supervisorId: string,
    actorId: string,
    actorRole?: string,
  ): Promise<Applicant> {
    const allocate = async () => {
      const applicant = await this.getById(applicantId);
      if (applicant.status !== "APPROVED_PENDING_ASSIGNMENT" || applicant.initialSupervisorId)
        throw new ApplicantAllocationConflictError();
      const { createdById, provinceId, studyDocumentIds } = applicant.toJSON();
      if (!createdById || !provinceId) throw new InvalidInitialProvincialManagerError();
      if (!(await this.assignmentsService.isScientificSupervisor(supervisorId)))
        throw new InvalidInitialSupervisorError();
      if (!this.applicantRepo.assignInitialSupervisor) throw new Error("Applicant allocation is unavailable");
      if (!(await this.applicantRepo.assignInitialSupervisor(applicantId, supervisorId, actorId, new Date())))
        throw new ApplicantAllocationConflictError();

      await this.approvedHook.onApplicantApproved({
        id: applicantId, fullName: applicant.fullName, phoneNumber: applicant.phoneNumber,
        createdById, provinceId, initialSupervisorId: supervisorId, assignedById: actorId,
        studyDocumentIds: [...(studyDocumentIds ?? [])],
      });
      const payload = { supervisorId, ...(actorRole ? { actorRole } : {}) };
      await this.auditService?.recordEvent({
        aggregateType: "Applicant", aggregateId: applicantId,
        action: "APPLICANT_SUPERVISOR_ALLOCATED", actorId, payload,
      });
      await this.auditService?.recordEvent({
        aggregateType: "Applicant", aggregateId: applicantId,
        action: "APPLICANT_ACCOUNT_CREATED", actorId, payload,
      });
      return this.getById(applicantId);
    };
    return this.transactions ? this.transactions.run(allocate) : allocate();
  }

  async submitForReview(id: string, actorId?: string, actorRole?: string): Promise<Applicant> {
    const applicant = await this.getById(id);
    return this.recordTransition(applicant, applicant.submitForReview(), "APPLICANT_SUBMITTED_FOR_REVIEW", actorId, actorRole);
  }

  async reviewDecision(
    id: string,
    dto: ReviewApplicantDecisionDto,
    actorId?: string,
    actorRole?: string,
  ): Promise<Applicant> {
    const applicant = await this.getById(id);
    if (dto.decision === "APPROVED") {
      if (!applicant.createdById || !applicant.provinceId) throw new InvalidInitialProvincialManagerError();
      return this.recordTransition(applicant, applicant.approve(dto.studyDocumentIds), "APPLICANT_SCIENTIFIC_APPROVED", actorId, actorRole);
    }
    const updated = applicant.reject(dto.reason || "رد توسط ارزیابی علمی");
    return this.recordTransition(applicant, updated, "APPLICANT_REJECTED_AND_ARCHIVED", actorId, actorRole);
  }

  private async recordTransition(
    previous: Applicant, next: Applicant, action: string, actorId?: string, actorRole?: string,
  ): Promise<Applicant> {
    const persist = async () => {
      if (this.applicantRepo.saveTransition) {
        if (!(await this.applicantRepo.saveTransition(next, previous))) throw new StaleApplicantReviewError();
      } else {
        await this.applicantRepo.save(next);
      }
      await this.auditService?.recordEvent({
        aggregateType: "Applicant", aggregateId: previous.id, action, actorId,
        payload: { ...(actorRole ? { actorRole } : {}), ...(next.archivedAt ? { archivedAt: next.archivedAt.toISOString() } : {}) },
      });
      const notifications = this.notifications;
      if (notifications && this.identity && ["APPLICANT_SUBMITTED_FOR_REVIEW", "APPLICANT_REOPEN_REQUESTED"].includes(action)) {
        const managers = (await this.identity.getDirectoryUsers()).filter((user) => user.isActive && user.id !== actorId &&
          user.roles.some((role) => role === "TRACKING_DIRECTOR" || role === "EXECUTIVE_DIRECTOR"));
        await Promise.all(managers.map(({ id }) => notifications.createNotification({
          userId: id, type: "ADMISSION_REVIEW_REQUESTED",
          title: action === "APPLICANT_REOPEN_REQUESTED" ? "درخواست بازگشایی پروندهٔ پذیرش" : "پروندهٔ پذیرش در انتظار بررسی",
          body: "یک پروندهٔ تازه در کارتابل پذیرش علمی ثبت شد.", isCritical: false,
        })));
      } else if (notifications && ["APPLICANT_SCIENTIFIC_APPROVED", "APPLICANT_REJECTED_AND_ARCHIVED"].includes(action) && previous.createdById && previous.createdById !== actorId) {
        await notifications.createNotification({
          userId: previous.createdById, type: "ADMISSION_REVIEW_DECIDED", title: "نتیجهٔ بررسی پذیرش",
          body: "تصمیم پذیرش علمی را در پروندهٔ متقاضی ببینید.", isCritical: false,
        });
      }
      return next;
    };
    return this.transactions ? this.transactions.run(persist) : persist();
  }

  async requestReopen(
    id: string,
    reason: string,
    actorId?: string,
  ): Promise<Applicant> {
    const applicant = await this.applicantRepo.findById(id);
    if (!applicant) {
      throw new ApplicantNotFoundError(id);
    }

    return this.recordTransition(applicant, applicant.requestReopen(reason), "APPLICANT_REOPEN_REQUESTED", actorId);
  }

  async getById(id: string): Promise<Applicant> {
    const applicant = await this.applicantRepo.findById(id);
    if (!applicant) {
      throw new ApplicantNotFoundError(id);
    }
    return applicant;
  }

  async attachResume(id: string, fileId: string, actorId: string): Promise<Applicant> {
    if (!this.files) throw new Error("Resume file storage is unavailable");
    const applicant = await this.getById(id);
    if (["APPROVED", "REJECTED", "ARCHIVED"].includes(applicant.status)) {
      throw new StaleApplicantReviewError();
    }
    const file = await this.files.assertReadyForUse(fileId, actorId, "document");
    const updated = applicant.attachResume(file.id, file.originalName);
    if (this.applicantRepo.saveTransition) {
      if (!(await this.applicantRepo.saveTransition(updated, applicant))) {
        throw new StaleApplicantReviewError();
      }
    } else {
      await this.applicantRepo.save(updated);
    }
    await this.auditService?.recordEvent({ aggregateType: "Applicant", aggregateId: id, action: "APPLICANT_RESUME_ATTACHED", actorId, payload: { fileId } });
    return updated;
  }

  async getByResumeFileId(fileId: string): Promise<Applicant | null> {
    return this.applicantRepo.findByResumeFileId?.(fileId) ?? null;
  }

  async list(filter?: ApplicantFilter): Promise<Applicant[]> {
    return this.applicantRepo.findAll(filter);
  }
}
