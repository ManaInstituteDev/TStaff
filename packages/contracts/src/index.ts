import { z, ZodError } from "zod";
export * from "./workflow.js";
export * from "./scenario-execution.js";
export * from "./magazine.js";
import { ResearchCaseSnapshotSchema } from "./workflow.js";
export * from "./resource-bank.js";
export * from "./provinces.js";

export { z, ZodError };

/**
 * Standard RFC 7807 Problem Details Error Contract
 */
export const ProblemDetailsSchema = z.object({
  type: z.string().url(),
  title: z.string(),
  status: z.number().int().min(400).max(599),
  code: z.string(),
  detail: z.string(),
  traceId: z.string(),
  currentVersion: z.number().int().optional(),
});
export type ProblemDetails = z.infer<typeof ProblemDetailsSchema>;

/**
 * Rule D-01 / FR-056: Age is strictly a positive integer, not derived from birthdate
 */
export const IntegerAgeSchema = z
  .number()
  .int("سن باید یک عدد صحیح باشد")
  .positive("سن باید عددی مثبت باشد")
  .max(120, "سن معتبر نیست");
export type IntegerAge = z.infer<typeof IntegerAgeSchema>;

/**
 * Common Pagination Contract
 */
export const CursorPaginationQuerySchema = z.object({
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
export type CursorPaginationQuery = z.infer<typeof CursorPaginationQuerySchema>;

/**
 * Concurrency Review Decision Request Contract (Compare-and-Swap)
 */
export const ReviewDecisionRequestSchema = z.object({
  submissionId: z.string().uuid(),
  expectedVersion: z.number().int().nonnegative(),
  decision: z.enum(["APPROVED", "CHANGES_REQUESTED"]),
  reason: z.string().min(5, "ذکر دلیل داوری الزامی است"),
  idempotencyKey: z.string().min(10),
});
export type ReviewDecisionRequest = z.infer<typeof ReviewDecisionRequestSchema>;

/**
 * Health Check API Response Contract (M1 Baseline)
 */
export const HealthResponseSchema = z.object({
  status: z.enum(["ok", "degraded", "error"]),
  timestamp: z.string().datetime(),
  uptime: z.number().nonnegative(),
  version: z.string(),
  database: z.enum(["connected", "disconnected", "disabled"]),
});
export type HealthResponse = z.infer<typeof HealthResponseSchema>;

/**
 * M2: Admission & Identity Contracts
 */
export const ApplicantStatusSchema = z.enum([
  "PENDING",
  "IN_REVIEW",
  "APPROVED_PENDING_ASSIGNMENT",
  "APPROVED",
  "REJECTED",
  "ARCHIVED",
  "REOPEN_REQUESTED",
]);
export type ApplicantStatus = z.infer<typeof ApplicantStatusSchema>;

const CitySchema = z.string().trim().min(1, "شهر را وارد کنید").max(120);

export const CreateApplicantDtoSchema = z
  .object({
    fullName: z.string().min(3, "نام و نام خانوادگی باید حداقل ۳ کاراکتر باشد"),
    nationalId: z.string().regex(/^\d{10}$/, "کد ملی باید دقیقاً ۱۰ رقم باشد"),
    phoneNumber: z
      .string()
      .regex(/^09\d{9}$/, "شماره همراه باید با 09 آغاز شده و ۱۱ رقم باشد"),
    age: IntegerAgeSchema,
    provinceId: z.string().uuid("شناسه استان نامعتبر است"),
    city: CitySchema.optional(),
    education: z.string().min(2, "مقطع تحصیلی الزامی است"),
    fieldOfStudy: z.string().min(2, "رشته تحصیلی الزامی است"),
    notes: z.string().optional(),
  })
  .strict();
export type CreateApplicantDto = z.infer<typeof CreateApplicantDtoSchema>;
export const ApplicantReferralSchema = z.object({
  firstName: z.string().trim().min(1).max(100),
  lastName: z.string().trim().min(1).max(100),
  phoneNumber: z.string().regex(/^09\d{9}$/),
  provinceId: z.string().uuid().optional(),
  city: CitySchema.optional(),
}).strict();
export const ApplicantIntakeSchema = z.union([
  CreateApplicantDtoSchema,
  ApplicantReferralSchema.transform(({ firstName, lastName, ...details }) => ({
    ...details, fullName: `${firstName} ${lastName}`, age: null, nationalId: "",
    education: undefined, fieldOfStudy: undefined, notes: undefined,
  })),
]);
export type ApplicantIntake = z.infer<typeof ApplicantIntakeSchema>;

export const BulkApplicantIntakeSchema = z.object({
  rows: z.array(z.object({ rowNumber: z.number().int().min(2), applicant: ApplicantIntakeSchema }).strict()).min(1, "حداقل یک ردیف لازم است").max(100, "حداکثر ۱۰۰ ردیف در هر بار ثبت مجاز است"),
}).strict();
export type BulkApplicantIntakeRequest = z.infer<typeof BulkApplicantIntakeSchema>;

export const AttachApplicantResumeSchema = z.object({ fileId: z.string().uuid() }).strict();

export const AllocateApplicantSupervisorDtoSchema = z.object({
  supervisorId: z.string().uuid("شناسه مدیر علمی نامعتبر است"),
});
export type AllocateApplicantSupervisorDto = z.infer<
  typeof AllocateApplicantSupervisorDtoSchema
>;

export const ApplicantAllocationItemDtoSchema = z.object({
  id: z.string().uuid(),
  fullName: z.string(),
  nationalId: z.string().nullable().optional(),
  phoneNumber: z.string(),
  age: z.number().int().positive(),
  provinceId: z.string().nullable().optional(),
  provinceName: z.string().nullable().optional(),
  educationLevel: z.string().nullable().optional(),
  fieldOfStudy: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
  status: z.string(),
  createdAt: z.string(),
  waitingDays: z.number().int().nonnegative().optional(),
});
export type ApplicantAllocationItemDto = z.infer<
  typeof ApplicantAllocationItemDtoSchema
>;

export const ReviewApplicantDecisionDtoSchema = z.object({
  decision: z.enum(["APPROVED", "REJECTED"]),
  reason: z.string().optional(),
  studyDocumentIds: z.array(z.string().uuid()).min(1).max(100)
    .refine((ids) => new Set(ids).size === ids.length).optional(),
});
export type ReviewApplicantDecisionDto = z.infer<
  typeof ReviewApplicantDecisionDtoSchema
>;

export const ApplicantReopenRequestDtoSchema = z.object({
  reason: z
    .string()
    .min(10, "دلیل درخواست بازگشایی باید حداقل ۱۰ کاراکتر باشد"),
});
export type ApplicantReopenRequestDto = z.infer<
  typeof ApplicantReopenRequestDtoSchema
>;

export const LoginDtoSchema = z.object({
  phoneNumber: z.string().regex(/^09\d{9}$/, "شماره همراه معتبر نیست"),
  password: z.string().min(6, "رمز عبور باید حداقل ۶ کاراکتر باشد"),
});
export type LoginDto = z.infer<typeof LoginDtoSchema>;

export const ProfileAvatarDtoSchema = z.object({
  avatarUrl: z.string().max(80_000).regex(
    /^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/,
    "تصویر پروفایل باید JPEG معتبر باشد.",
  ).nullable(),
}).strict();
export type ProfileAvatarDto = z.infer<typeof ProfileAvatarDtoSchema>;

export const UserStageSchema = z.enum(["APPRENTICE", "INTERN"]);
export type UserStage = z.infer<typeof UserStageSchema>;

export const PromoteToInternDtoSchema = z.object({
  evaluationNotes: z.string().min(5, "ثبت توضیحات ارزیابی الزامی است"),
});
export type PromoteToInternDto = z.infer<typeof PromoteToInternDtoSchema>;

export const SystemRoleSchema = z.enum([
  "APPRENTICE",
  "INTERN",
  "ACTIVIST",
  "SCIENTIFIC_SUPERVISOR",
  "PROVINCIAL_DIRECTOR",
  "SUPPORT_DIRECTOR",
  "TRACKING_DIRECTOR",
  "EXECUTIVE_DIRECTOR",
  "SYSTEM_ADMIN",
]);
export type SystemRole = z.infer<typeof SystemRoleSchema>;

export const PromoteToActivistDtoSchema = z.object({
  notes: z.string().trim().max(2000).optional(),
});
export type PromoteToActivistDto = z.infer<typeof PromoteToActivistDtoSchema>;

const trackingCapabilities = new Set(["SCIENTIFIC_SUPERVISOR", "PROVINCIAL_DIRECTOR"]);
const executiveCapabilities = new Set([
  ...trackingCapabilities, "TRACKING_DIRECTOR", "SUPPORT_DIRECTOR", "SYSTEM_ADMIN",
]);

export function hasEffectiveRole(roles: readonly string[], requiredRole: string): boolean {
  return roles.includes(requiredRole) ||
    (roles.includes("EXECUTIVE_DIRECTOR") && executiveCapabilities.has(requiredRole)) ||
    (roles.includes("TRACKING_DIRECTOR") && trackingCapabilities.has(requiredRole));
}

export const ManagerRoleSchema = z.enum([
  "TRACKING_DIRECTOR",
  "EXECUTIVE_DIRECTOR",
  "PROVINCIAL_DIRECTOR",
  "SCIENTIFIC_SUPERVISOR",
  "SUPPORT_DIRECTOR",
  "SYSTEM_ADMIN",
]);
export type ManagerRole = z.infer<typeof ManagerRoleSchema>;

export const CreateManagerDtoSchema = z.object({
  fullName: z
    .string()
    .min(3, "نام و نام خانوادگی مدیر باید حداقل ۳ کاراکتر باشد"),
  phoneNumber: z
    .string()
    .regex(/^09\d{9}$/, "شماره همراه باید با 09 آغاز شده و ۱۱ رقم باشد"),
  password: z.string().min(8, "رمز عبور اولیه باید حداقل ۸ کاراکتر باشد"),
  role: ManagerRoleSchema,
  provinceId: z.string().optional(),
  notes: z.string().optional(),
});
export type CreateManagerDto = z.infer<typeof CreateManagerDtoSchema>;

export const UpdateManagerDtoSchema = z.object({
  fullName: z
    .string()
    .min(3, "نام و نام خانوادگی مدیر باید حداقل ۳ کاراکتر باشد"),
  phoneNumber: z
    .string()
    .regex(/^09\d{9}$/, "شماره همراه باید با 09 آغاز شده و ۱۱ رقم باشد"),
  role: ManagerRoleSchema,
  password: z.string().min(8, "رمز عبور جدید باید حداقل ۸ کاراکتر باشد").optional(),
});
export type UpdateManagerDto = z.infer<typeof UpdateManagerDtoSchema>;

export const RequestStudyEvaluationDtoSchema = z
  .object({
    notes: z.string().max(2000).optional(),
  })
  .strict();
export type RequestStudyEvaluationDto = z.infer<
  typeof RequestStudyEvaluationDtoSchema
>;

export const LibraryDocumentVersionStatusSchema = z.enum([
  "DRAFT",
  "PUBLISHED",
  "ARCHIVED",
]);
export type LibraryDocumentVersionStatus = z.infer<
  typeof LibraryDocumentVersionStatusSchema
>;

export const CreateLibraryDocumentDtoSchema = z
  .object({
    title: z.string().trim().min(1).max(200),
    description: z.string().trim().max(2000),
    category: z.string().trim().min(1).max(100),
  })
  .strict();
export type CreateLibraryDocumentDto = z.infer<
  typeof CreateLibraryDocumentDtoSchema
>;

export const CreateLibraryDocumentVersionDtoSchema =
  CreateLibraryDocumentDtoSchema;
export type CreateLibraryDocumentVersionDto = CreateLibraryDocumentDto;

export const PublishLibraryDocumentVersionDtoSchema = z
  .object({
    isRequired: z.boolean(),
  })
  .strict();
export type PublishLibraryDocumentVersionDto = z.infer<
  typeof PublishLibraryDocumentVersionDtoSchema
>;

export const LibraryDocumentVersionDtoSchema = z.object({
  id: z.string().uuid(),
  version: z.number().int().positive(),
  title: z.string(),
  description: z.string(),
  category: z.string(),
  isRequired: z.boolean(),
  status: LibraryDocumentVersionStatusSchema,
  publishedAt: z.string().datetime().nullable(),
  isRead: z.boolean().optional(),
  fileName: z.string(),
  scanStatus: z.enum(["QUARANTINED", "AVAILABLE", "REJECTED"]),
});
export type LibraryDocumentVersionDto = z.infer<
  typeof LibraryDocumentVersionDtoSchema
>;

export const ManagedLibraryDocumentVersionDtoSchema =
  LibraryDocumentVersionDtoSchema.extend({
    uploadedById: z.string().uuid(),
    storedObjectId: z.string().uuid(),
  });
export type ManagedLibraryDocumentVersionDto = z.infer<
  typeof ManagedLibraryDocumentVersionDtoSchema
>;

export const PublishedLibraryDocumentDtoSchema = z.object({
  id: z.string().uuid(),
  currentVersion: LibraryDocumentVersionDtoSchema,
});
export type PublishedLibraryDocumentDto = z.infer<
  typeof PublishedLibraryDocumentDtoSchema
>;

export const LibraryDocumentDtoSchema = z.object({
  id: z.string().uuid(),
  archivedAt: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
  currentVersion: ManagedLibraryDocumentVersionDtoSchema.nullable(),
  versions: z.array(ManagedLibraryDocumentVersionDtoSchema),
});
export type LibraryDocumentDto = z.infer<typeof LibraryDocumentDtoSchema>;

export const StudyDocumentSnapshotSchema = z.object({
  documentId: z.string().uuid(),
  versionId: z.string().uuid(),
  title: z.string(),
  category: z.string(),
  version: z.number().int().positive(),
  isRequired: z.boolean(),
  readAt: z.string().datetime(),
});
export type StudyDocumentSnapshot = z.infer<typeof StudyDocumentSnapshotSchema>;

export const StudyExamQuestionSchema = z.object({
  id: z.string().min(1),
  text: z.string().trim().min(3, "متن سوال باید حداقل ۳ کاراکتر باشد").max(1000),
  type: z.enum(["MULTIPLE_CHOICE", "DESCRIPTIVE"]),
  options: z.array(z.string().trim().min(1, "متن گزینه نمی‌تواند خالی باشد").max(300)).min(2).max(6).optional(),
  correctOptionIndex: z.number().int().min(0).max(5).optional(),
}).superRefine((question, ctx) => {
  if (question.type === "MULTIPLE_CHOICE") {
    if (!question.options || question.options.length < 2) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["options"],
        message: "سوال تستی باید حداقل ۲ گزینه داشته باشد",
      });
    } else if (
      question.correctOptionIndex !== undefined &&
      question.correctOptionIndex >= question.options.length
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["correctOptionIndex"],
        message: "گزینه صحیح معتبر نیست",
      });
    }
  }
});
export type StudyExamQuestion = z.infer<typeof StudyExamQuestionSchema>;

export const SendStudyExamDtoSchema = z.object({
  title: z.string().trim().min(3, "عنوان آزمون باید حداقل ۳ کاراکتر باشد").max(200),
  instructions: z.string().trim().max(2000).optional(),
  passingScore: z.number().int().min(0).max(100).default(60),
  questions: z.array(StudyExamQuestionSchema).min(1, "حداقل یک سوال برای آزمون الزامی است").max(50),
});
export type SendStudyExamDto = z.infer<typeof SendStudyExamDtoSchema>;

export const StudyExamPayloadSchema = SendStudyExamDtoSchema.extend({
  sentAt: z.string().datetime(),
  sentById: z.string().min(1),
});
export type StudyExamPayload = z.infer<typeof StudyExamPayloadSchema>;

export const StudyExamAnswerSchema = z.object({
  questionId: z.string().min(1),
  selectedOptionIndex: z.number().int().min(0).max(5).optional(),
  textAnswer: z.string().trim().max(4000).optional(),
});
export type StudyExamAnswer = z.infer<typeof StudyExamAnswerSchema>;

export const SubmitStudyExamDtoSchema = z.object({
  answers: z.array(StudyExamAnswerSchema).min(1, "ثبت پاسخ سوالات الزامی است"),
});
export type SubmitStudyExamDto = z.infer<typeof SubmitStudyExamDtoSchema>;

export const ReviewStudyExamDtoSchema = z.object({
  passed: z.boolean(),
  score: z.number().finite().min(0).max(100).optional(),
});
export type ReviewStudyExamDto = z.infer<typeof ReviewStudyExamDtoSchema>;

export const StudyExamSubmissionSchema = z.object({
  answers: z.array(StudyExamAnswerSchema),
  autoScore: z.number().finite().min(0).max(100).nullable(),
  correctCount: z.number().int().min(0),
  gradedQuestionsCount: z.number().int().min(0),
  passed: z.boolean().nullable().optional(),
  submittedAt: z.string().datetime(),
});
export type StudyExamSubmission = z.infer<typeof StudyExamSubmissionSchema>;

export const StudyEvaluationStatusSchema = z.object({
  id: z.string().uuid(),
  userId: z.string().uuid(),
  status: z.enum(["PENDING", "APPROVED", "REVISION_REQUIRED"]),
  notes: z.string().nullable().optional(),
  feedback: z.string().nullable().optional(),
  score: z.number().finite().nonnegative().nullable().optional(),
  completedDocuments: z.array(StudyDocumentSnapshotSchema),
  examPayload: StudyExamPayloadSchema.nullable().optional(),
  examSubmission: StudyExamSubmissionSchema.nullable().optional(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type StudyEvaluationStatus = z.infer<typeof StudyEvaluationStatusSchema>;

export const EvaluateStudyDtoSchema = z.object({
  decision: z.enum(["APPROVED", "REVISION_REQUIRED"]),
  feedback: z.string().min(5, "ثبت بازخورد یا توضیحات ارزیابی الزامی است"),
  score: z.number().finite().nonnegative().optional(),
});
export type EvaluateStudyDto = z.infer<typeof EvaluateStudyDtoSchema>;

export const CreateSupportTicketDtoSchema = z.object({
  subject: z.string().min(3, "موضوع پیام پشتیبانی الزامی است"),
  description: z.string().min(10, "شرح پیام باید حداقل ۱۰ کاراکتر باشد"),
});
export type CreateSupportTicketDto = z.infer<
  typeof CreateSupportTicketDtoSchema
>;

export const ResolveSupportTicketDtoSchema = z.object({
  response: z.string().min(5, "پاسخ پشتیبانی الزامی است"),
  status: z.enum(["RESOLVED", "CLOSED"]),
});
export type ResolveSupportTicketDto = z.infer<
  typeof ResolveSupportTicketDtoSchema
>;

/**
 * ----------------------------------------------------------------------------
 * Milestone 3: Research, Assignments & Scientific Resources
 * (D-02, D-03, D-05, D-07, FR-005 - FR-012, AT-02, AT-28, AT-29, AT-30, AT-33)
 * ----------------------------------------------------------------------------
 */

export const ResearchStatusSchema = z.enum([
  "DRAFT",
  "SOURCES_STAGE",
  "EXPLANATION_STAGE",
  "PRESCRIPTION_STAGE",
  "SCENARIO_STAGE",
  "COMPLETED",
  "SUSPENDED",
  "ARCHIVED",
]);
export type ResearchStatus = z.infer<typeof ResearchStatusSchema>;

export const AssignmentRoleSchema = z.enum([
  "MAIN_SUPERVISOR",
  "COLLABORATOR_SUPERVISOR",
  "PRIMARY_RESEARCHER",
  "ASSISTANT_RESEARCHER",
]);
export type AssignmentRole = z.infer<typeof AssignmentRoleSchema>;

export const SupervisorRoleSchema = z.literal("MAIN_SUPERVISOR");
export type SupervisorRole = z.infer<typeof SupervisorRoleSchema>;

export const StageTypeSchema = z.enum([
  "SOURCES",
  "EXPLANATION",
  "PRESCRIPTION",
  "SCENARIO",
]);
export type StageType = z.infer<typeof StageTypeSchema>;

export const StageStatusSchema = z.enum([
  "PENDING",
  "IN_PROGRESS",
  "SUBMITTED",
  "REVIEW_REQUIRED",
  "APPROVED",
  "REVISION_REQUESTED",
]);
export type StageStatus = z.infer<typeof StageStatusSchema>;

export const ResourceTypeSchema = z.enum([
  "INDIVIDUAL",
  "ORGANIZATION",
  "LITERATURE",
  "DATASET",
]);
export type ResourceType = z.infer<typeof ResourceTypeSchema>;

export const ResourceStatusSchema = z.enum([
  "IDENTIFIED",
  "INTERVIEWED",
  "VALIDATED",
  "REJECTED",
]);
export type ResourceStatus = z.infer<typeof ResourceStatusSchema>;

export const InterviewStatusSchema = z.enum([
  "SCHEDULED",
  "CONDUCTED",
  "CANCELLED",
]);
export type InterviewStatus = z.infer<typeof InterviewStatusSchema>;

export const CreateResearchCaseDtoSchema = z.object({
  title: z
    .string()
    .min(3, "عنوان پرونده باید حداقل ۳ کاراکتر باشد")
    .max(255, "عنوان پرونده حداکثر ۲۵۵ کاراکتر است"),
  code: z
    .string()
    .min(2, "کد پرونده الزامی است")
    .max(50, "کد پرونده حداکثر ۵۰ کاراکتر است").optional(),
  subject: z
    .string()
    .min(2, "موضوع پژوهش الزامی است")
    .max(255, "موضوع پژوهش حداکثر ۲۵۵ کاراکتر است"),
  researcherId: z.string().uuid().optional(),
});
export type CreateResearchCaseDto = z.infer<typeof CreateResearchCaseDtoSchema>;

export const AssignSupervisorDtoSchema = z.object({
  userId: z.string().uuid("شناسه کاربر نامعتبر است"),
  role: SupervisorRoleSchema,
});
export type AssignSupervisorDto = z.infer<typeof AssignSupervisorDtoSchema>;

export const AssignScientificSupervisorToUserDtoSchema = z.object({
  supervisorId: z.string().uuid(),
});
export type AssignScientificSupervisorToUserDto = z.infer<
  typeof AssignScientificSupervisorToUserDtoSchema
>;

export const RESOURCE_PERSON_POSITIONS = ["معلم", "معاون پرورشی", "معاون آموزشی", "معاون (سایر)", "مدیر", "مشاور", "مربی"] as const;

export const CreateResourceDtoSchema = z
  .object({
    type: ResourceTypeSchema,
    title: z
      .string()
      .min(2, "عنوان منبع الزامی است")
      .max(255, "عنوان منبع حداکثر ۲۵۵ کاراکتر است"),
    description: z
      .string()
      .max(2000, "توضیحات حداکثر ۲۰۰۰ کاراکتر است")
      .optional(),
    qualitativeNotes: z.string().trim().max(2000, "ملاحظات کیفی حداکثر ۲۰۰۰ کاراکتر است").optional(),
    contactInfo: z
      .string()
      .max(255, "اطلاعات تماس حداکثر ۲۵۵ کاراکتر است")
      .optional(),
    personAge: IntegerAgeSchema.optional(),
    position: z.string().min(2).max(255).optional(),
    specialty: z.string().trim().max(255).optional(),
    provinceId: z.string().uuid("شناسه استان نامعتبر است").optional(),
    province: z.string().max(120).optional(),
    county: z.string().max(120).optional(),
    organizationName: z.string().max(255).optional(),
    organizationEducationLevel: z.string().max(120).optional(),
    organizationType: z.string().max(120).optional(),
  })
  .superRefine((resource, context) => {
    if (resource.type === "INDIVIDUAL" && resource.personAge === undefined) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["personAge"],
        message: "سن فرد الزامی است",
      });
    }
    if (resource.type === "INDIVIDUAL" && !resource.position) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["position"],
        message: "سمت یا شغل فرد الزامی است",
      });
    }
  });
export type CreateResourceDto = z.infer<typeof CreateResourceDtoSchema>;

export const UpdateResourceDtoSchema = z
  .object({
    title: z.string().min(2).max(255).optional(),
    description: z.string().max(2000).optional(),
    qualitativeNotes: z.string().trim().max(2000).optional(),
    contactInfo: z.string().max(255).optional(),
    personAge: IntegerAgeSchema.optional(),
    position: z.string().min(2).max(255).optional(),
    specialty: z.string().trim().max(255).optional(),
    provinceId: z.string().uuid("شناسه استان نامعتبر است").optional(),
    province: z.string().max(120).optional(),
    county: z.string().max(120).optional(),
  })
  .refine(
    (value) => Object.keys(value).length > 0,
    "حداقل یک فیلد برای اصلاح لازم است",
  );
export type UpdateResourceDto = z.infer<typeof UpdateResourceDtoSchema>;

export const ResourceOrganizationDtoSchema = z.object({
  name: z.string().min(2).max(255),
  educationLevel: z.string().max(120).optional(),
  organizationType: z.string().max(120).optional(),
  description: z.string().max(2000).optional(),
});
export type ResourceOrganizationDto = z.infer<
  typeof ResourceOrganizationDtoSchema
>;

export const CreateInterviewDtoSchema = z.object({
  intervieweeName: z
    .string()
    .min(2, "نام مصاحبه‌شونده الزامی است")
    .max(255, "نام مصاحبه‌شونده حداکثر ۲۵۵ کاراکتر است"),
  intervieweeAge: IntegerAgeSchema.optional(),
  conductedAt: z
    .string()
    .datetime({ message: "تاریخ و زمان مصاحبه نامعتبر است" })
    .or(z.date()),
  durationMinutes: z.number().int().positive().max(1440).optional(),
  mode: z.string().max(80).optional(),
  location: z.string().max(255).optional(),
  notes: z.string().max(4000).optional(),
});
export type CreateInterviewDto = z.infer<typeof CreateInterviewDtoSchema>;

export const UpdateInterviewDtoSchema = z
  .object({
    intervieweeName: z.string().min(2).max(255).optional(),
    intervieweeAge: IntegerAgeSchema.optional(),
    conductedAt: z.string().datetime().or(z.date()).optional(),
    durationMinutes: z.number().int().positive().max(1440).optional(),
    mode: z.string().max(80).optional(),
    location: z.string().max(255).optional(),
    notes: z.string().max(4000).optional(),
  })
  .refine(
    (value) => Object.keys(value).length > 0,
    "حداقل یک فیلد برای اصلاح لازم است",
  );
export type UpdateInterviewDto = z.infer<typeof UpdateInterviewDtoSchema>;

export const CreateInterviewReportDtoSchema = z.object({
  title: z
    .string()
    .min(2, "عنوان گزارش مصاحبه الزامی است")
    .max(255, "عنوان گزارش حداکثر ۲۵۵ کاراکتر است"),
  fileId: z.string().uuid(),
  content: z.string().max(20000).optional(),
});
export const WithdrawInterviewReportDtoSchema = z.object({
  expectedVersion: z.number().int().positive(),
});
export type CreateInterviewReportDto = z.infer<
  typeof CreateInterviewReportDtoSchema
>;

export const AdvanceStageDtoSchema = z.object({
  expectedVersion: z
    .number()
    .int()
    .positive("نسخه مورد انتظار باید عدد صحیح مثبت باشد"),
});
export type AdvanceStageDto = z.infer<typeof AdvanceStageDtoSchema>;

export const RollbackStageDtoSchema = z.object({
  targetStage: StageTypeSchema,
  reason: z
    .string()
    .min(5, "علت بازگشت مرحله باید حداقل ۵ کاراکتر باشد")
    .max(1000, "علت بازگشت مرحله حداکثر ۱۰۰۰ کاراکتر است"),
  expectedVersion: z
    .number()
    .int()
    .positive("نسخه مورد انتظار باید عدد صحیح مثبت باشد"),
});
export type RollbackStageDto = z.infer<typeof RollbackStageDtoSchema>;

export const ReviewDecisionDtoSchema = z.object({
  decision: z.enum(["APPROVED", "REVISION_REQUESTED", "REJECTED"]),
  notes: z
    .string()
    .max(2000, "توضیحات داوری حداکثر ۲۰۰۰ کاراکتر است")
    .optional(),
  expectedVersion: z
    .number()
    .int()
    .positive("نسخه مورد انتظار باید عدد صحیح مثبت باشد"),
});
export type ReviewDecisionDto = z.infer<typeof ReviewDecisionDtoSchema>;

/**
 * ----------------------------------------------------------------------------
 * Milestone 4: Scientific Review, Stage Submissions & Scenarios
 * (D-02, D-03, D-05, FR-016 - FR-023, FR-040, FR-057, FR-061, AT-05 - AT-08, AT-16, AT-29, AT-33)
 * ----------------------------------------------------------------------------
 */

export const SubmissionStatusSchema = z.enum([
  "SUBMITTED",
  "APPROVED",
  "REJECTED",
  "REVISION_REQUIRED",
]);
export type SubmissionStatus = z.infer<typeof SubmissionStatusSchema>;

export const CreateStageSubmissionDtoSchema = z.object({
  content: z.string().min(5, "توضیحات ارسال الزامی است").max(50000),
  fileId: z.string().uuid().optional(),
  expectedVersion: z
    .number()
    .int()
    .positive("نسخه مورد انتظار باید عدد صحیح مثبت باشد"),
});
export type CreateStageSubmissionDto = z.infer<
  typeof CreateStageSubmissionDtoSchema
>;

export const SubmitReviewDecisionDtoSchema = z.object({
  decision: z.enum(["APPROVED", "CHANGES_REQUESTED"]),
  reason: z
    .string()
    .min(5, "علت داوری حداقل ۵ کاراکتر است")
    .max(2000, "علت داوری حداکثر ۲۰۰۰ کاراکتر است"),
  expectedVersion: z
    .number()
    .int()
    .positive("نسخه مورد انتظار باید عدد صحیح مثبت باشد"),
  caseVersion: z.number().int().positive("نسخه پرونده باید عدد صحیح مثبت باشد"),
  feedbackFileId: z.string().uuid().optional(),
  idempotencyKey: z
    .string()
    .min(10, "کلید یکتایی حداقل ۱۰ کاراکتر است")
    .max(100, "کلید یکتایی حداکثر ۱۰۰ کاراکتر است"),
});
export type SubmitReviewDecisionDto = z.infer<
  typeof SubmitReviewDecisionDtoSchema
>;

export const ScenarioStatusSchema = z.enum([
  "DRAFT",
  "UNDER_REVIEW",
  "PENDING_EXECUTIVE_APPROVAL",
  "APPROVED_INTERNAL",
  "ARCHIVED",
]);
export type ScenarioStatus = z.infer<typeof ScenarioStatusSchema>;

export const ScenarioAudienceSchema = z.enum([
  "TEACHER",
  "STUDENT",
  "MENTOR",
  "COUNSELOR",
  "OTHER",
]);
export type ScenarioAudience = z.infer<typeof ScenarioAudienceSchema>;

export const ScenarioStructuredContentSchema = z.object({
  audience: ScenarioAudienceSchema,
  fileId: z.string().uuid().optional(),
  fileName: z.string().max(255).optional(),
  province: z.string().min(2).max(120),
  category: z.string().min(2).max(120),
  keywords: z.array(z.string().min(2).max(80)).min(1).max(30).optional(),
  implementationSteps: z.array(z.string().min(5).max(3000)).min(1).max(30).optional(),
}).superRefine((data, context) => {
  // Existing versions can still be read and reviewed.
  if (data.keywords && data.implementationSteps) return;
  if (!data.fileId) context.addIssue({ code: z.ZodIssueCode.custom, path: ["fileId"], message: "فایل سناریو الزامی است" });
  if (!["درسی", "تربیتی", "انتخاب رشته"].includes(data.category)) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["category"], message: "دسته‌بندی سناریو معتبر نیست" });
  }
});

export type ScenarioStructuredContent = z.infer<
  typeof ScenarioStructuredContentSchema
>;

const ScenarioContentJsonSchema = z
  .string()
  .min(20)
  .max(50000)
  .superRefine((value, context) => {
    try {
      ScenarioStructuredContentSchema.parse(JSON.parse(value));
    } catch {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          "اطلاعات سناریو یا فایل پیوست معتبر نیست",
      });
    }
  });

export const CreateScenarioDtoSchema = z.object({
  title: z
    .string()
    .min(3, "عنوان سناریو باید حداقل ۳ کاراکتر باشد")
    .max(255, "عنوان سناریو حداکثر ۲۵۵ کاراکتر است"),
  summary: z
    .string()
    .min(10, "چکیده سناریو باید حداقل ۱۰ کاراکتر باشد")
    .max(2000, "چکیده سناریو حداکثر ۲۰۰۰ کاراکتر است"),
  content: ScenarioContentJsonSchema,
});
export type CreateScenarioDto = z.infer<typeof CreateScenarioDtoSchema>;

export const UpdateScenarioDtoSchema = z.object({
  title: z
    .string()
    .min(3, "عنوان سناریو باید حداقل ۳ کاراکتر باشد")
    .max(255, "عنوان سناریو حداکثر ۲۵۵ کاراکتر است")
    .optional(),
  summary: z
    .string()
    .min(10, "چکیده سناریو باید حداقل ۱۰ کاراکتر باشد")
    .max(2000, "چکیده سناریو حداکثر ۲۰۰۰ کاراکتر است")
    .optional(),
  content: ScenarioContentJsonSchema.optional(),
  expectedVersion: z
    .number()
    .int()
    .positive("نسخه مورد انتظار باید عدد صحیح مثبت باشد"),
});
export type UpdateScenarioDto = z.infer<typeof UpdateScenarioDtoSchema>;

export const SubmitScenarioDtoSchema = z.object({
  expectedVersion: z
    .number()
    .int()
    .positive("نسخه مورد انتظار باید عدد صحیح مثبت باشد"),
});
export type SubmitScenarioDto = z.infer<typeof SubmitScenarioDtoSchema>;

export const ReviewScenarioDtoSchema = z.object({
  feedbackFileId: z.string().uuid().optional(),
  decision: z.enum(["APPROVED", "CHANGES_REQUESTED"]),
  reason: z
    .string()
    .min(5, "علت داوری حداقل ۵ کاراکتر است")
    .max(2000, "علت داوری حداکثر ۲۰۰۰ کاراکتر است"),
  expectedVersion: z
    .number()
    .int()
    .positive("نسخه مورد انتظار باید عدد صحیح مثبت باشد"),
  caseVersion: z.number().int().positive("نسخه پرونده باید عدد صحیح مثبت باشد"),
  idempotencyKey: z
    .string()
    .min(10, "کلید یکتایی حداقل ۱۰ کاراکتر است")
    .max(100, "کلید یکتایی حداکثر ۱۰۰ کاراکتر است"),
});
export type ReviewScenarioDto = z.infer<typeof ReviewScenarioDtoSchema>;

export const ApproveScenarioExecutiveDtoSchema = ReviewScenarioDtoSchema.pick({
  reason: true, expectedVersion: true, idempotencyKey: true,
}).strict();
export type ApproveScenarioExecutiveDto = z.infer<typeof ApproveScenarioExecutiveDtoSchema>;

export const ScenarioBankQuerySchema = z.object({
  query: z.string().max(255).optional(),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
export type ScenarioBankQuery = z.infer<typeof ScenarioBankQuerySchema>;

/**
 * ----------------------------------------------------------------------------
 * Milestone 5: Management, Communications, Audit, Archival, Reporting & Settings
 * (D-04, FR-024 - FR-031, FR-035, FR-039, FR-052, FR-060, AT-09 - AT-15, AT-21, AT-24, AT-25, AT-27, AT-31, AT-32, AT-34, BR-16 - BR-19)
 * ----------------------------------------------------------------------------
 */

// 1. Identity Suspension (AT-12, BR-18)
export const SuspendUserDtoSchema = z.object({
  reason: z
    .string()
    .min(5, "علت تعلیق باید حداقل ۵ کاراکتر باشد")
    .max(1000, "علت تعلیق حداکثر ۱۰۰۰ کاراکتر است"),
});
export type SuspendUserDto = z.infer<typeof SuspendUserDtoSchema>;

export const ReactivateUserDtoSchema = z.object({
  reason: z
    .string()
    .min(5, "علت فعال‌سازی باید حداقل ۵ کاراکتر باشد")
    .max(1000, "علت فعال‌سازی حداکثر ۱۰۰۰ کاراکتر است")
    .optional(),
});
export type ReactivateUserDto = z.infer<typeof ReactivateUserDtoSchema>;

// 2. Messaging (1:1 Direct Chat - AT-10, AT-14, BR-16)
export const ConversationTypeSchema = z.enum([
  "DIRECT_SUPERVISOR_TRAINEE",
  "RESEARCH_TEAM_INTERNAL",
]);
export type ConversationType = z.infer<typeof ConversationTypeSchema>;

export const CreateConversationDtoSchema = z.object({
  participantId: z.string().uuid("شناسه مخاطب نامعتبر است"),
  type: ConversationTypeSchema.default("DIRECT_SUPERVISOR_TRAINEE"),
  researchCaseId: z.string().uuid("شناسه پژوهش نامعتبر است").optional(),
});
export type CreateConversationDto = z.input<typeof CreateConversationDtoSchema>;

export const SendMessageDtoSchema = z.object({
  content: z
    .string()
    .trim()
    .max(5000, "متن پیام حداکثر ۵۰۰۰ کاراکتر است"),
  attachmentId: z.string().uuid("شناسه پیوست نامعتبر است").optional(),
}).refine(({ content, attachmentId }) => !!content || !!attachmentId, "متن پیام یا پیوست الزامی است");
export type SendMessageDto = z.infer<typeof SendMessageDtoSchema>;

export const MessageDtoSchema = z.object({
  id: z.string().uuid(),
  conversationId: z.string().uuid(),
  senderId: z.string().uuid(),
  content: z.string(),
  attachmentId: z.string().nullable().optional(),
  createdAt: z.date().or(z.string()),
});
export type MessageDto = z.infer<typeof MessageDtoSchema>;

export const ConversationDtoSchema = z.object({
  id: z.string().uuid(),
  type: ConversationTypeSchema,
  researchCaseId: z.string().nullable().optional(),
  createdAt: z.date().or(z.string()),
  updatedAt: z.date().or(z.string()),
});
export type ConversationDto = z.infer<typeof ConversationDtoSchema>;

// 3. Notifications (D-04, AT-31, AT-32, BR-17)
export const CreateNotificationDtoSchema = z.object({
  userId: z.string().uuid("شناسه کاربر نامعتبر است"),
  type: z.string().min(2, "نوع اعلان الزامی است").max(100),
  title: z.string().min(2, "عنوان اعلان الزامی است").max(255),
  body: z.string().min(2, "متن اعلان الزامی است").max(5000),
  isCritical: z.boolean().default(false), // D-04: Only critical triggers immediate push
});
export type CreateNotificationDto = z.input<typeof CreateNotificationDtoSchema>;

export const NotificationQuerySchema = z.object({
  unreadOnly: z.coerce.boolean().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.string().optional(),
});
export type NotificationQuery = z.input<typeof NotificationQuerySchema>;

export const MarkNotificationReadDtoSchema = z.object({
  isRead: z.boolean().default(true),
});
export type MarkNotificationReadDto = z.infer<
  typeof MarkNotificationReadDtoSchema
>;

export const NotificationDtoSchema = z.object({
  id: z.string().uuid(),
  userId: z.string().uuid(),
  type: z.string(),
  title: z.string(),
  body: z.string(),
  isRead: z.boolean(),
  isCritical: z.boolean(),
  createdAt: z.date().or(z.string()),
});
export type NotificationDto = z.infer<typeof NotificationDtoSchema>;

// 4. Audit Log (D-04, AT-25, AT-31, AT-32)
export const CreateAuditEventDtoSchema = z.object({
  aggregateType: z.string().min(2).max(100),
  aggregateId: z.string().min(1).max(100),
  action: z.string().min(2).max(100),
  actorId: z.string().uuid().optional(),
  ipAddress: z.string().max(45).optional(),
  payload: z.record(z.unknown()).optional(),
});
export type CreateAuditEventDto = z.infer<typeof CreateAuditEventDtoSchema>;

export const AuditQueryFilterSchema = z.object({
  aggregateType: z.string().optional(),
  aggregateId: z.string().optional(),
  actorId: z.string().uuid().optional(),
  action: z.string().optional(),
  q: z.string().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  cursor: z.string().optional(),
});
export type AuditQueryFilter = z.input<typeof AuditQueryFilterSchema>;

export const AuditEventDtoSchema = z.object({
  id: z.string().uuid(),
  aggregateType: z.string(),
  aggregateId: z.string(),
  action: z.string(),
  actorId: z.string().nullable().optional(),
  ipAddress: z.string().nullable().optional(),
  payload: z.unknown().optional(),
  createdAt: z.date().or(z.string()),
});
export type AuditEventDto = z.infer<typeof AuditEventDtoSchema>;

// 5. Archival (AT-14, AT-27, BR-19)
export const ArchiveTargetTypeSchema = z.enum([
  "RESEARCH_CASE",
  "CONVERSATION",
  "APPLICANT",
]);
export type ArchiveTargetType = z.infer<typeof ArchiveTargetTypeSchema>;

export const ArchiveJobStatusSchema = z.enum([
  "QUEUED",
  "RUNNING",
  "COMPLETED",
  "FAILED",
]);
export type ArchiveJobStatus = z.infer<typeof ArchiveJobStatusSchema>;

export const CreateArchiveJobDtoSchema = z.object({
  targetType: ArchiveTargetTypeSchema,
  targetId: z.string().uuid("شناسه هدف نامعتبر است"),
});
export type CreateArchiveJobDto = z.infer<typeof CreateArchiveJobDtoSchema>;

export const ArchiveJobDtoSchema = z.object({
  id: z.string().uuid(),
  targetType: ArchiveTargetTypeSchema,
  targetId: z.string().uuid(),
  status: ArchiveJobStatusSchema,
  storageLocation: z.string().nullable().optional(),
  createdAt: z.date().or(z.string()),
  completedAt: z.date().or(z.string()).nullable().optional(),
});
export type ArchiveJobDto = z.infer<typeof ArchiveJobDtoSchema>;

// 6. Reporting & Dashboards (AT-09, AT-11, AT-15, AT-21, AT-24)
export const ProvincialDirectorMetricsSchema = z.object({
  provinceId: z.string().optional(),
  totalApplicants: z.number().int().nonnegative(),
  applicantsByStatus: z.record(z.number().int().nonnegative()),
  pendingSupervisorAllocation: z.number().int().nonnegative(),
  approvedApplicants: z.number().int().nonnegative(),
  totalApprentices: z.number().int().nonnegative(),
  totalInterns: z.number().int().nonnegative(),
  activeResearchCases: z.number().int().nonnegative(),
});
export type ProvincialDirectorMetrics = z.infer<
  typeof ProvincialDirectorMetricsSchema
>;

export const ProvincialCoverageSchema = z.object({
  registeredPeople: z.number().int().nonnegative(),
  submittedPeople: z.number().int().nonnegative(),
  reviewingPeople: z.number().int().nonnegative(),
  activeResearchCases: z.number().int().nonnegative(),
});
export type ProvincialCoverage = z.infer<typeof ProvincialCoverageSchema>;

const ProvincialRequestSchema = z.object({
  id: z.string(),
  title: z.string(),
  status: z.string(),
  createdAt: z.string(),
});
export type ProvincialDashboardRequest = z.infer<typeof ProvincialRequestSchema> & {
  applicantId: string;
  fullName: string;
};

export type ProvincialDirectoryCase = {
  id: string;
  code: string;
  title: string;
  status: string;
  stages: { stageType: string; status: string }[];
};

export type TrackingWorklistPerson = {
  id: string;
  fullName: string | null;
  phoneNumber: string;
  kind: "account" | "applicant";
  role: SystemRole | null;
  scientificManager: string | null;
  provincialManager: string | null;
  pendingCount: number;
  oldestPendingAt: string | null;
  cases?: ProvincialDirectoryCase[];
};

export function summarizePendingWork(dates: readonly string[], overdueAsOf?: number) {
  const cutoff = overdueAsOf === undefined ? undefined : overdueAsOf - 72 * 60 * 60 * 1000;
  const pending = dates.filter((date) => cutoff === undefined || Date.parse(date) <= cutoff);
  return { pendingCount: pending.length, oldestPendingAt: pending.sort()[0] || null };
}

const provincialStageLabels: Record<string, string> = {
  SOURCES: "منابع", EXPLANATION: "تبیین", PRESCRIPTION: "تجویز", SCENARIO: "سناریو",
};

export function provincialStageFollowUps(
  research: {
    title: string;
    status: string;
    updatedAt: string;
    stages: readonly { id: string; stageType: string; status: string; updatedAt?: string }[];
  },
): z.infer<typeof ProvincialRequestSchema>[] {
  if (research.status === "ARCHIVED" || research.status === "COMPLETED") return [];
  return research.stages
    .filter(({ status }) => ["SUBMITTED", "REVISION_REQUESTED", "REVIEW_REQUIRED"].includes(status))
    .map((stage) => ({
      id: stage.id,
      title: `${provincialStageLabels[stage.stageType] ?? stage.stageType} · ${research.title}`,
      status: stage.status,
      createdAt: stage.updatedAt ?? research.updatedAt,
    }));
}

export const ProvincialPersonActivitySchema = z.object({
  supervisorName: z.string().nullable().optional(),
  requests: z.array(ProvincialRequestSchema).optional(),
  admission: z.array(z.object({
    action: z.string(),
    occurredAt: z.string(),
  })),
  account: z.object({
    city: z.string().nullable().optional(),
    stage: z.enum(["APPRENTICE", "INTERN"]),
    isActive: z.boolean(),
    researcherScore: z.number().finite().min(0).max(20).nullable().optional(),
  }).nullable(),
  research: z.array(z.object({
    id: z.string(),
    title: z.string(),
    status: z.string(),
    updatedAt: z.string(),
    stages: z.array(z.object({ stageType: z.string(), status: z.string() })).optional(),
    history: z.array(z.object({ action: z.string(), occurredAt: z.string() })).optional(),
    snapshot: ResearchCaseSnapshotSchema.optional(),
  })),
});
export type ProvincialPersonActivity = z.infer<typeof ProvincialPersonActivitySchema>;

export const SupervisorWorklistItemSchema = z.object({
  caseId: z.string().uuid(),
  caseCode: z.string(),
  caseSubject: z.string(),
  stage: z.string(),
  pendingItemType: z.enum(["STAGE_SUBMISSION", "SCENARIO"]),
  pendingItemId: z.string().uuid(),
  submittedAt: z.date().or(z.string()),
});
export type SupervisorWorklistItem = z.infer<
  typeof SupervisorWorklistItemSchema
>;

export const SupervisorWorklistSchema = z.object({
  supervisorId: z.string().uuid(),
  pendingStageSubmissions: z.number().int().nonnegative(),
  pendingScenarioReviews: z.number().int().nonnegative(),
  totalSupervisedCases: z.number().int().nonnegative(),
  items: z.array(SupervisorWorklistItemSchema),
});
export type SupervisorWorklist = z.infer<typeof SupervisorWorklistSchema>;

export const TrackingDirectorBacklogItemSchema = z.object({
  caseId: z.string().uuid(),
  caseCode: z.string(),
  subject: z.string(),
  currentStage: z.string(),
  status: z.string(),
  daysInCurrentStage: z.number().int().nonnegative(),
});
export type TrackingDirectorBacklogItem = z.infer<
  typeof TrackingDirectorBacklogItemSchema
>;

export const TrackingDirectorBacklogSchema = z.object({
  delayedCasesCount: z.number().int().nonnegative(),
  reviewRequiredCasesCount: z.number().int().nonnegative(),
  unassignedCasesCount: z.number().int().nonnegative(),
  backlogItems: z.array(TrackingDirectorBacklogItemSchema),
});
export type TrackingDirectorBacklog = z.infer<
  typeof TrackingDirectorBacklogSchema
>;

export const GeneralDirectorSummarySchema = z.object({
  totalUsers: z.number().int().nonnegative(),
  totalApplicants: z.number().int().nonnegative(),
  totalResearchCases: z.number().int().nonnegative(),
  casesByStage: z.record(z.number().int().nonnegative()),
  completedScenariosCount: z.number().int().nonnegative(),
  activeSupervisorsCount: z.number().int().nonnegative(),
});
export type GeneralDirectorSummary = z.infer<
  typeof GeneralDirectorSummarySchema
>;

export const WorkflowMetricsSchema = z.object({
  rollbackFrequencyByStage: z.record(z.number().int().nonnegative()),
});
export type WorkflowMetrics = z.infer<typeof WorkflowMetricsSchema>;

export const SupervisorHealthIssueSchema = z.object({
  type: z.enum([
    "SUPERVISOR_INACTIVE_OR_ROLE_REMOVED",
    "SUPERVISOR_ASSIGNMENT_REVOKED",
    "LEGACY_COLLABORATOR_ASSIGNMENT",
    "CASE_OWNER_MISSING",
    "CASE_SUPERVISOR_MISSING",
    "CASE_MULTIPLE_MAIN_SUPERVISORS",
    "CASE_SUPERVISOR_MISMATCH",
  ]),
  entityId: z.string(),
  relatedId: z.string().optional(),
  caseCode: z.string().optional(),
});
export type SupervisorHealthIssue = z.infer<typeof SupervisorHealthIssueSchema>;

export const SupervisorHealthSchema = z.object({
  inactiveSupervisorAssignmentsCount: z.number().int().nonnegative(),
  revokedSupervisorAssignmentsCount: z.number().int().nonnegative(),
  legacyCollaboratorAssignmentsCount: z.number().int().nonnegative(),
  caseSupervisorMismatchCount: z.number().int().nonnegative(),
  issues: z.array(SupervisorHealthIssueSchema),
});
export type SupervisorHealth = z.infer<typeof SupervisorHealthSchema>;

// 7. Runtime System Settings (FR-052, AT-34)
export const SystemSettingSchema = z.object({
  key: z.string().min(2, "کلید تنظیمات حداقل ۲ کاراکتر است").max(100),
  value: z.string(),
  description: z.string().nullable().optional(),
  updatedBy: z.string().nullable().optional(),
  updatedAt: z.date().or(z.string()),
});
export type SystemSetting = z.infer<typeof SystemSettingSchema>;

export const UpdateSystemSettingDtoSchema = z.object({
  value: z.string().min(1, "مقدار تنظیمات الزامی است"),
  description: z.string().max(1000).optional(),
});
export type UpdateSystemSettingDto = z.infer<
  typeof UpdateSystemSettingDtoSchema
>;

/**
 * ----------------------------------------------------------------------------
 * Milestone 6: Transactional Outbox, Background Worker & Async Events
 * (D-04, FR-025, FR-039, FR-060, FR-061, AT-11, AT-14, AT-24, AT-27, AT-31, AT-32)
 * ----------------------------------------------------------------------------
 */

export const OutboxStatusSchema = z.enum(["PENDING", "PROCESSED", "FAILED"]);
export type OutboxStatus = z.infer<typeof OutboxStatusSchema>;

export const OutboxEventTypeSchema = z.enum([
  "NOTIFICATION_EVENT",
  "AUDIT_EVENT",
  "ARCHIVAL_SNAPSHOT_EVENT",
  "STAGE_DEADLINE_CHECK",
]);
export type OutboxEventType = z.infer<typeof OutboxEventTypeSchema>;

export const NotificationEventPayloadSchema = z.object({
  userId: z.string().uuid("شناسه کاربر نامعتبر است"),
  type: z.string().min(2, "نوع اعلان الزامی است"),
  title: z.string().min(2, "عنوان اعلان الزامی است"),
  body: z.string().min(2, "متن اعلان الزامی است"),
  isCritical: z.boolean().default(false),
});
export type CreateNotificationEventPayload = z.input<
  typeof NotificationEventPayloadSchema
>;
export type NotificationEventPayload = z.infer<
  typeof NotificationEventPayloadSchema
>;

export const AuditEventPayloadSchema = z.object({
  aggregateType: z.string().min(2),
  aggregateId: z.string().min(1),
  action: z.string().min(2),
  actorId: z.string().uuid().optional(),
  ipAddress: z.string().max(45).optional(),
  payload: z.record(z.unknown()).optional(),
});
export type AuditEventPayload = z.infer<typeof AuditEventPayloadSchema>;

export const ArchivalSnapshotEventPayloadSchema = z.object({
  jobId: z.string().uuid(),
  targetType: z.enum(["RESEARCH_CASE", "CONVERSATION", "APPLICANT"]),
  targetId: z.string().uuid(),
});
export type ArchivalSnapshotEventPayload = z.infer<
  typeof ArchivalSnapshotEventPayloadSchema
>;

export const StageDeadlineCheckPayloadSchema = z.object({
  checkTimestamp: z.string().datetime().or(z.date()),
  thresholdDays: z.number().int().positive().default(45),
});
export type CreateStageDeadlineCheckPayload = z.input<
  typeof StageDeadlineCheckPayloadSchema
>;
export type StageDeadlineCheckPayload = z.infer<
  typeof StageDeadlineCheckPayloadSchema
>;

export const OutboxEventDtoSchema = z.object({
  id: z.string().uuid(),
  eventType: z.string(),
  payload: z.unknown(),
  status: OutboxStatusSchema,
  retryCount: z.number().int().nonnegative(),
  createdAt: z.date().or(z.string()),
  processedAt: z.date().or(z.string()).nullable().optional(),
});
export type OutboxEventDto = z.infer<typeof OutboxEventDtoSchema>;

export const CreateOutboxEventDtoSchema = z.object({
  eventType: z.string().min(2).max(100),
  payload: z.record(z.unknown()),
});
export type CreateOutboxEventDto = z.infer<typeof CreateOutboxEventDtoSchema>;

export const ScenarioVersionDtoSchema = z.object({
  version: z.number().int().positive(),
  title: z.string(),
  summary: z.string(),
  content: z.string(),
  status: ScenarioStatusSchema,
  createdById: z.string().nullable().optional(),
  createdAt: z.string(),
});
export type ScenarioVersionDto = z.infer<typeof ScenarioVersionDtoSchema>;

export const ScenarioDecisionDtoSchema = z.object({
  phase: z.enum(["SCIENTIFIC", "EXECUTIVE"]).optional(),
  contentVersion: z.number().int().positive().nullable().optional(),
  id: z.string(),
  reviewerId: z.string(),
  reviewerName: z.string().nullable().optional(),
  feedbackFileId: z.string().uuid().nullable().optional(),
  decision: z.enum(["APPROVED", "CHANGES_REQUESTED"]),
  expectedVersion: z.number().int().positive(),
  actualVersion: z.number().int().positive(),
  reason: z.string(),
  decidedAt: z.string(),
});
export type ScenarioDecisionDto = z.infer<typeof ScenarioDecisionDtoSchema>;

export const ConversationContactDtoSchema = z.object({
  id: z.string().uuid(),
  fullName: z.string(),
  phoneNumber: z.string(),
  stage: UserStageSchema,
  role: SystemRoleSchema,
});
export type ConversationContactDto = z.infer<
  typeof ConversationContactDtoSchema
>;

const normalizeDigits = (value: string) =>
  value
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));

export const AccountProfileDetailsSchema = z.object({
  reportedNationalId: z.preprocess(
    (val) => (typeof val === "string" ? normalizeDigits(val).trim() : val),
    z.union([z.literal(""), z.string().regex(/^\d{10}$/, "کد ملی باید ۱۰ رقم باشد")]),
  ).default(""),
  firstName: z.string().trim().min(1, "نام الزامی است").max(100),
  lastName: z.string().trim().min(1, "نام خانوادگی الزامی است").max(100),
  birthDate: z.union([z.literal(""), z.string().date()]),
  maritalStatus: z.enum(["", "SINGLE", "MARRIED", "OTHER"]),
  gender: z.enum(["", "FEMALE", "MALE", "OTHER"]),
  birthPlace: z.string().trim().max(150),
  city: z.preprocess(
    (val) => (typeof val === "string" && val.trim() === "" ? undefined : val),
    CitySchema.optional(),
  ),
  landline: z.preprocess(
    (val) => (typeof val === "string" ? normalizeDigits(val).trim() : val),
    z.string().regex(/^[0-9+ ()-]{0,25}$/, "شماره تلفن معتبر نیست"),
  ),
  address: z.string().trim().max(500),
  childrenCount: z.preprocess(
    (val) => (typeof val === "number" && Number.isNaN(val) ? null : val),
    z.number().int().min(0).max(99).nullable(),
  ),
  education: z.string().trim().max(500),
  experience: z.string().trim().max(3000),
  skills: z.string().trim().max(2000),
}).strict();
export type AccountProfileDetails = z.infer<typeof AccountProfileDetailsSchema>;

export function getMissingAccountProfileFields(profile: AccountProfile): string[] {
  const missing: string[] = [];
  if (!profile.firstName?.trim()) missing.push("نام");
  if (!profile.lastName?.trim()) missing.push("نام خانوادگی");
  if (!profile.birthPlace?.trim()) missing.push("محل تولد");
  if (!profile.birthDate) missing.push("تاریخ تولد");
  if (!profile.maritalStatus) missing.push("وضعیت تأهل");
  if (!profile.gender) missing.push("جنسیت");
  if (!(profile.nationalId?.trim() || profile.reportedNationalId?.trim())) missing.push("کد ملی");
  if (!profile.address?.trim()) missing.push("آدرس");
  if (!profile.education?.trim()) missing.push("تحصیلات");
  return missing;
}

export function isAccountProfileComplete(profile: AccountProfile): boolean {
  return getMissingAccountProfileFields(profile).length === 0;
}
export interface AccountProfile extends AccountProfileDetails {
  nationalId: string | null;
}

export type SupervisorTraineeProfile = import("./workflow.js").SupervisorWorkspaceUser & {
  accountDetails?: AccountProfileDetails | null;
  pendingStudyEvaluation?: {
    id: string;
    notes?: string | null;
    createdAt: string;
    examPayload?: StudyExamPayload | null;
    examSubmission?: StudyExamSubmission | null;
  } | null;
};

export const DirectoryUserDtoSchema = z.object({
  userCode: z.string().regex(/^\d{13}$/).nullable().optional(),
  id: z.string().uuid(),
  fullName: z.string(),
  phoneNumber: z.string(),
  stage: UserStageSchema,
  role: SystemRoleSchema,
  roles: z.array(SystemRoleSchema),
  isActive: z.boolean(),
  provinceId: z.string().nullable().optional(),
  createdAt: z.string(),
});
export type DirectoryUserDto = z.infer<typeof DirectoryUserDtoSchema>;

export const ReplaceMainSupervisorDtoSchema = z.object({
  supervisorId: z.string().uuid("شناسه مدیر علمی جایگزین نامعتبر است"),
});
export type ReplaceMainSupervisorDto = z.infer<
  typeof ReplaceMainSupervisorDtoSchema
>;

export const CaseSupervisorDtoSchema = z.object({
  id: z.string().uuid(),
  researchCaseId: z.string().uuid(),
  userId: z.string().uuid(),
  fullName: z.string(),
  phoneNumber: z.string(),
  role: SupervisorRoleSchema,
  isActive: z.boolean(),
  assignedAt: z.string(),
});
export type CaseSupervisorDto = z.infer<typeof CaseSupervisorDtoSchema>;

export const ChangePasswordDtoSchema = z.object({
  currentPassword: z.string().min(6, "رمز عبور فعلی معتبر نیست").optional(),
  newPassword: z.string().min(8, "رمز عبور جدید باید حداقل ۸ کاراکتر باشد"),
});
export type ChangePasswordDto = z.infer<typeof ChangePasswordDtoSchema>;

export const UserCredentialsDtoSchema = z.object({
  id: z.string().uuid(),
  fullName: z.string(),
  phoneNumber: z.string(),
  userCode: z.string().nullable().optional(),
  role: SystemRoleSchema,
  initialPassword: z.string().nullable(),
  mustChangePassword: z.boolean(),
});
export type UserCredentialsDto = z.infer<typeof UserCredentialsDtoSchema>;

const REGULAR_USER_ROLES = new Set(["APPRENTICE", "INTERN", "ACTIVIST"]);
const TRACKING_CREDENTIAL_TARGETS = new Set([
  "APPRENTICE",
  "INTERN",
  "ACTIVIST",
  "SCIENTIFIC_SUPERVISOR",
  "PROVINCIAL_DIRECTOR",
]);
const EXECUTIVE_CREDENTIAL_TARGETS = new Set([
  "APPRENTICE",
  "INTERN",
  "ACTIVIST",
  "SCIENTIFIC_SUPERVISOR",
  "PROVINCIAL_DIRECTOR",
  "SUPPORT_DIRECTOR",
  "TRACKING_DIRECTOR",
]);

export function canViewUserCredentials(
  viewerRoles: readonly string[],
  targetRoles: readonly string[],
): boolean {
  const effectiveTargets = targetRoles.length > 0 ? targetRoles : ["APPRENTICE"];
  if (viewerRoles.includes("SYSTEM_ADMIN")) {
    return true;
  }
  if (viewerRoles.includes("EXECUTIVE_DIRECTOR")) {
    return effectiveTargets.every((role) => EXECUTIVE_CREDENTIAL_TARGETS.has(role));
  }
  if (viewerRoles.includes("TRACKING_DIRECTOR")) {
    return effectiveTargets.every((role) => TRACKING_CREDENTIAL_TARGETS.has(role));
  }
  if (viewerRoles.includes("PROVINCIAL_DIRECTOR")) {
    return effectiveTargets.every((role) => REGULAR_USER_ROLES.has(role));
  }
  return false;
}
