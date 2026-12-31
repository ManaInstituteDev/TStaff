import { z } from "zod";

export const ScenarioExecutionOriginSchema = z.enum([
  "MANAGER_ASSIGNED",
  "ACTIVIST_REQUESTED",
]);
export type ScenarioExecutionOrigin = z.infer<typeof ScenarioExecutionOriginSchema>;

export const ScenarioExecutionStatusSchema = z.enum([
  "PENDING_APPROVAL",
  "ACTIVE",
  "REJECTED",
  "COMPLETED",
]);
export type ScenarioExecutionStatus = z.infer<typeof ScenarioExecutionStatusSchema>;

export const ScenarioExecutionStageTypeSchema = z.enum([
  "EXECUTIVE_PLANNING",
  "EXECUTIVE_REPORT",
  "EXPERIENCE_RECORD",
]);
export type ScenarioExecutionStageType = z.infer<typeof ScenarioExecutionStageTypeSchema>;

export const ScenarioExecutionStageStatusSchema = z.enum([
  "LOCKED",
  "OPEN",
  "SUBMITTED",
  "REVISION_REQUIRED",
  "APPROVED",
]);
export type ScenarioExecutionStageStatus = z.infer<typeof ScenarioExecutionStageStatusSchema>;

export const ScenarioExecutionReviewerRoleSchema = z.enum([
  "EXECUTIVE_DIRECTOR",
  "SCIENTIFIC_SUPERVISOR",
]);
export type ScenarioExecutionReviewerRole = z.infer<typeof ScenarioExecutionReviewerRoleSchema>;

export const ScenarioExecutionReviewDecisionTypeSchema = z.enum([
  "APPROVED",
  "REVISION_REQUIRED",
]);
export type ScenarioExecutionReviewDecisionType = z.infer<
  typeof ScenarioExecutionReviewDecisionTypeSchema
>;

export const SCENARIO_EXECUTION_STAGE_ORDER: readonly ScenarioExecutionStageType[] = [
  "EXECUTIVE_PLANNING",
  "EXECUTIVE_REPORT",
  "EXPERIENCE_RECORD",
];

export const SCENARIO_EXECUTION_STAGE_LABELS: Record<ScenarioExecutionStageType, string> = {
  EXECUTIVE_PLANNING: "برنامه‌ریزی اجرایی",
  EXECUTIVE_REPORT: "گزارش اجرایی",
  EXPERIENCE_RECORD: "ثبت تجربه",
};

export const AssignScenarioExecutionDtoSchema = z.object({
  scenarioId: z.string().uuid("شناسه سناریو نامعتبر است"),
  activistId: z.string().uuid("شناسه کنشگر نامعتبر است"),
  note: z.string().trim().max(2000).optional(),
});
export type AssignScenarioExecutionDto = z.infer<typeof AssignScenarioExecutionDtoSchema>;

export const RequestScenarioExecutionDtoSchema = z.object({
  scenarioId: z.string().uuid("شناسه سناریو نامعتبر است"),
  note: z.string().trim().max(2000).optional(),
});
export type RequestScenarioExecutionDto = z.infer<typeof RequestScenarioExecutionDtoSchema>;

export const DecideScenarioExecutionRequestDtoSchema = z.object({
  decision: z.enum(["APPROVED", "REJECTED"]),
  reason: z.string().trim().max(2000).optional(),
});
export type DecideScenarioExecutionRequestDto = z.infer<
  typeof DecideScenarioExecutionRequestDtoSchema
>;

export const SubmitScenarioExecutionStageDtoSchema = z.object({
  fileId: z.string().uuid("بارگذاری فایل الزامی است"),
  visualReportFileId: z.string().uuid("شناسه فایل گزارش تصویری نامعتبر است").optional(),
  questionAnswers: z.record(z.string(), z.string()).optional(),
  expectedVersion: z.number().int().positive().optional(),
});
export type SubmitScenarioExecutionStageDto = z.infer<
  typeof SubmitScenarioExecutionStageDtoSchema
>;

export const ReviewScenarioExecutionStageDtoSchema = z.object({
  decision: ScenarioExecutionReviewDecisionTypeSchema,
  reviewerRole: ScenarioExecutionReviewerRoleSchema.optional(),
  reason: z.string().trim().max(2000).optional(),
  expectedVersion: z.number().int().positive().optional(),
});
export type ReviewScenarioExecutionStageDto = z.infer<
  typeof ReviewScenarioExecutionStageDtoSchema
>;

export interface ScenarioExecutionFileInfo {
  id: string;
  originalName: string;
  mimeType: string;
  fileSizeBytes: number;
}

export interface ScenarioExecutionReviewDto {
  id: string;
  submissionVersion: number;
  reviewerId: string;
  reviewerName: string | null;
  reviewerRole: ScenarioExecutionReviewerRole;
  decision: ScenarioExecutionReviewDecisionType;
  reason: string | null;
  createdAt: string;
}

export interface ScenarioExecutionStageDto {
  id: string;
  stageType: ScenarioExecutionStageType;
  status: ScenarioExecutionStageStatus;
  version: number;
  file: ScenarioExecutionFileInfo | null;
  visualReportFile: ScenarioExecutionFileInfo | null;
  questionAnswers: Record<string, string> | null;
  executiveApproved: boolean;
  scientificApproved: boolean;
  submittedAt: string | null;
  reviews: ScenarioExecutionReviewDto[];
}

export interface ScenarioExecutionDto {
  id: string;
  code: string;
  scenarioId: string;
  scenarioTitle: string;
  scenarioSummary: string;
  activistId: string;
  activistName: string;
  activistPhone: string;
  supervisorId: string | null;
  supervisorName: string | null;
  origin: ScenarioExecutionOrigin;
  status: ScenarioExecutionStatus;
  requestNote: string | null;
  decisionReason: string | null;
  decidedAt: string | null;
  createdAt: string;
  updatedAt: string;
  stages: ScenarioExecutionStageDto[];
}

export interface ScenarioBankForActivistItem {
  id: string;
  title: string;
  summary: string;
  content: string;
  version: number;
  createdAt: string;
  myExecutionStatus: ScenarioExecutionStatus | null;
  myExecutionId: string | null;
}

export interface ActivistOptionDto {
  id: string;
  fullName: string;
  phoneNumber: string;
  supervisorName: string | null;
}
