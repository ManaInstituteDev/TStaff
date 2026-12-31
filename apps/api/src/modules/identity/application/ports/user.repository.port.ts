import { User } from "../../domain/user.entity.js";
import type {
  DirectoryUserDto,
  StudyDocumentSnapshot,
  StudyExamPayload,
  StudyExamSubmission,
} from "@tstaff/contracts";

export interface UserApplicantDetailsRecord {
  nationalId: string | null;
  age: number | null;
  provinceId: string | null;
  provinceName: string | null;
  education: string | null;
  fieldOfStudy: string | null;
}

export interface StudyEvaluationRecord {
  id: string;
  userId: string;
  userFullName?: string | null | undefined;
  userPhone?: string | null | undefined;
  supervisorId?: string | null | undefined;
  status: string;
  notes?: string | null | undefined;
  feedback?: string | null | undefined;
  score?: number | null;
  completedDocuments: StudyDocumentSnapshot[];
  examPayload?: StudyExamPayload | null;
  examSubmission?: StudyExamSubmission | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface SupportTicketRecord {
  id: string;
  userId: string;
  userFullName?: string | null | undefined;
  userPhone?: string | null | undefined;
  subject: string;
  description: string;
  status: string;
  response?: string | null | undefined;
  createdAt: Date;
  updatedAt: Date;
}

export interface UserRepositoryPort {
  getAccountProfile?(userId: string): Promise<import("@tstaff/contracts").AccountProfile>;
  updateAccountProfile?(userId: string, details: import("@tstaff/contracts").AccountProfileDetails): Promise<void>;
  ensureUserCode?(user: User): Promise<User>;
  findProvinceIdByUserId?(userId: string): Promise<string | null>;
  isUserInProvincialScope?(userId: string, managerId: string): Promise<boolean>;
  findApplicantDetailsByUserId?(
    userId: string,
  ): Promise<UserApplicantDetailsRecord | null>;
  findById(id: string): Promise<User | null>;
  findByPhoneNumber(phoneNumber: string): Promise<User | null>;
  findByApplicantId(applicantId: string): Promise<User | null>;
  findByApplicantIds?(applicantIds: string[]): Promise<User[]>;
  findAllManagers(): Promise<User[]>;
  findAllInterns?(): Promise<User[]>;
  findAllDirectoryUsers?(): Promise<DirectoryUserDto[]>;
  save(user: User): Promise<void>;
  grantRole?(userId: string, roleName: string): Promise<void>;
  replaceRole?(userId: string, roleName: string): Promise<void>;
  updateAvatar(userId: string, avatarUrl: string | null): Promise<void>;
  saveApprovedApplicantWithSupervisor?(input: {
    user: User;
    supervisorId: string;
    assignedById: string;
  }): Promise<void>;
  createSession?(input: {
    userId: string;
    tokenHash: string;
    expiresAt: Date;
  }): Promise<void>;
  revokeSession?(tokenHash: string): Promise<void>;
  revokeAllSessionsForUser?(userId: string): Promise<void>;

  // Apprentice Study Evaluations
  createStudyEvaluation(
    userId: string,
    notes: string | undefined,
    completedDocuments: StudyDocumentSnapshot[],
  ): Promise<StudyEvaluationRecord>;
  getPendingStudyEvaluations(): Promise<StudyEvaluationRecord[]>;
  getStudyExamArchive?(): Promise<StudyEvaluationRecord[]>;
  getStudyEvaluationByUserId(
    userId: string,
  ): Promise<StudyEvaluationRecord | null>;
  getStudyEvaluationById?(
    id: string,
  ): Promise<StudyEvaluationRecord | null>;
  assignStudyExam?(
    id: string,
    supervisorId: string,
    examPayload: StudyExamPayload,
  ): Promise<StudyEvaluationRecord>;
  submitStudyExam?(
    id: string,
    examSubmission: StudyExamSubmission,
  ): Promise<StudyEvaluationRecord>;
  decideStudyEvaluation(
    id: string,
    supervisorId: string,
    decision: "APPROVED" | "REVISION_REQUIRED",
    feedback: string,
    score?: number,
  ): Promise<StudyEvaluationRecord>;

  // Support Tickets
  createSupportTicket(
    userId: string,
    subject: string,
    description: string,
  ): Promise<SupportTicketRecord>;
  getAllSupportTickets(): Promise<SupportTicketRecord[]>;
  resolveSupportTicket(
    id: string,
    response: string,
    status: "RESOLVED" | "CLOSED",
  ): Promise<SupportTicketRecord>;
}
