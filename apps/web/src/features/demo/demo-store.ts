import { hasEffectiveRole, isAccountProfileComplete } from "@tstaff/contracts";
import type { AccountProfileDetails, SystemRole } from "@tstaff/contracts";
import { CreateResearchCaseDtoSchema, CreateStageSubmissionDtoSchema, RollbackStageDtoSchema, SubmitReviewDecisionDtoSchema } from "@tstaff/contracts";
import {
  IRAN_PROVINCES,
  provinceNameFromId,
  type ApplicantStatus,
  type NotificationDto,
  type ApplicantIntake,
  type PublishedLibraryDocumentDto,
  type ResearchChangeRequestDto,
  type ResourceBankItem,
  type StudyEvaluationStatus,
  type SupervisorWorkspaceUser,
} from "@tstaff/contracts";
import type { ApplicantItem, CurrentUser, ResearchCaseItem, ResourceItem } from "../../shared/types.js";
import { safeStorage } from "../../shared/storage.js";
import {
  DEMO_APPLICANTS,
  DEMO_SUPERVISOR_ID,
  DEMO_ARCHIVE_JOBS,
  DEMO_AUDIT_EVENTS,
  DEMO_CASE_RESOURCES,
  DEMO_CASE_SCENARIOS,
  DEMO_CHANGE_REQUESTS,
  DEMO_CONVERSATIONS,
  DEMO_DOCUMENT_SEEDS,
  DEMO_MANAGED_DOCUMENTS,
  DEMO_MESSAGES,
  DEMO_PENDING_EVALUATION,
  DEMO_PERSONAS,
  DEMO_PROVINCIAL_ID,
  DEMO_PUBLISHED_DOCUMENTS,
  DEMO_RESEARCH_CASES,
  DEMO_SCIENTIFIC_CASES,
  DEMO_SCIENTIFIC_EVALUATIONS,
  DEMO_RESOURCE_BANK,
  DEMO_SCOPES,
  DEMO_SETTINGS,
  DEMO_STAGE_SUBMISSIONS,
  DEMO_SUPERVISOR_HISTORY,
  getDemoAdmissionHistory,
  DEMO_SUPPORT_TICKETS,
  type DemoApplicant,
} from "./demo-seed.js";

const STORE_KEY = "tstaff-demo-state-v2";

export interface DemoSupportTicket {
  id: string;
  userId: string;
  subject: string;
  description: string;
  status: "OPEN" | "IN_PROGRESS" | "RESOLVED" | "CLOSED";
  response?: string;
  createdAt: string;
  updatedAt: string;
  userFullName?: string;
  userPhone?: string;
}

export interface DemoConversation {
  id: string;
  type: string;
  researchCaseId?: string | null;
  updatedAt: string;
  participantIds: string[];
}

export interface DemoProvincialManagerAssignment {
  managerId: string;
  assignedById: string;
  assignedAt: string;
}

export interface DemoState {
  caseScenarios?: typeof DEMO_CASE_SCENARIOS;
  stageReports?: Record<string, {
    id: string; version: number; content: string; status: string; submittedAt: string; fileName: string;
    decisions?: { id: string; decision: string; reason: string; decidedAt: string; feedbackFileId?: string }[];
  }[]>;
  sourceResources?: ResourceItem[];
  sourceReportHistory?: Record<string, NonNullable<NonNullable<ResourceItem["interview"]>["latestReport"]>[]>;
  sourceHistory?: Record<string, { id: string; action: string; occurredAt: string; decision?: string; notes?: string }[]>;
  accountProfiles?: Record<string, AccountProfileDetails>;
  version: 2;
  sessionUserId: string | null;
  users: CurrentUser[];
  readVersions: Record<string, string[]>;
  studyDocumentIdsByUser?: Record<string, string[]>;
  evaluations: StudyEvaluationStatus[];
  notifications: NotificationDto[];
  applicants: DemoApplicant[];
  archivedDocumentIds: string[];
  researchCases: ResearchCaseItem[];
  changeRequests: ResearchChangeRequestDto[];
  resourceBank: ResourceBankItem[];
  supportTickets: DemoSupportTicket[];
  conversations: DemoConversation[];
  messages: typeof DEMO_MESSAGES;
  settings: typeof DEMO_SETTINGS;
  archiveJobs: typeof DEMO_ARCHIVE_JOBS;
  scopes: typeof DEMO_SCOPES;
  provincialManagerAssignments: Record<string, DemoProvincialManagerAssignment>;
}

function resetLegacyDemoAdmission(applicant: DemoApplicant): DemoApplicant {
  if (applicant.studyDocumentIds || !["PENDING", "IN_REVIEW", "REOPEN_REQUESTED"].includes(applicant.status) ||
    !applicant.initialSupervisorId) return { ...applicant };
  return {
    ...applicant,
    status: applicant.status === "IN_REVIEW" ? "PENDING" : applicant.status,
    initialSupervisorId: null,
  };
}

function initialState(): DemoState {
  return {
    version: 2,
    sessionUserId: null,
    users: DEMO_PERSONAS.map(({ user }) => ({ ...user, roles: [...(user.roles ?? [])] })),
    readVersions: {
      ...Object.fromEntries(DEMO_SCIENTIFIC_EVALUATIONS.map(({ userId, completedDocuments }) =>
        [userId, completedDocuments.map(({ versionId }) => versionId)])),
      "20000000-0000-4000-8000-000000000001": ["41000000-0000-4000-8000-000000000001"],
      "20000000-0000-4000-8000-000000000002": DEMO_DOCUMENT_SEEDS.map(({ versionId }) => versionId),
    },
    evaluations: structuredClone([DEMO_PENDING_EVALUATION, ...DEMO_SCIENTIFIC_EVALUATIONS]),
    notifications: [{
      id: "87000000-0000-4000-8000-000000000091",
      userId: DEMO_SUPERVISOR_ID, type: "STUDY_EVALUATION_REQUESTED", title: "درخواست ارزیابی مطالعه",
      body: "درخواست کارآموز در کارتابل ارزیابی آمادهٔ بررسی است.", isRead: false,
      isCritical: false, createdAt: DEMO_PENDING_EVALUATION.createdAt,
    }],
    applicants: DEMO_APPLICANTS.map(resetLegacyDemoAdmission),
    archivedDocumentIds: [],
    researchCases: DEMO_RESEARCH_CASES.map((c) => ({ ...c, stages: c.stages.map((s) => ({ ...s })), supervisors: c.supervisors?.map((s) => ({ ...s })) })),
    changeRequests: DEMO_CHANGE_REQUESTS.map((r) => ({ ...r })),
    resourceBank: DEMO_RESOURCE_BANK.map((r) => ({ ...r, referrals: [...r.referrals] })),
    supportTickets: DEMO_SUPPORT_TICKETS.map((t) => ({ ...t })),
    conversations: DEMO_CONVERSATIONS.map((c) => ({ ...c, participantIds: [...c.participantIds] })),
    messages: DEMO_MESSAGES.map((m) => ({ ...m })),
    settings: DEMO_SETTINGS.map((s) => ({ ...s })),
    archiveJobs: DEMO_ARCHIVE_JOBS.map((j) => ({ ...j })),
    scopes: DEMO_SCOPES.map((s) => ({ ...s })),
    provincialManagerAssignments: Object.fromEntries(
      DEMO_PERSONAS
        .filter(({ user }) => user.role === "APPRENTICE" || user.role === "INTERN")
        .map(({ user }) => [user.id, {
          managerId: DEMO_PROVINCIAL_ID,
          assignedById: DEMO_PROVINCIAL_ID,
          assignedAt: "2026-11-01T09:00:00.000Z",
        }]),
    ),
  };
}

export function readDemoState(): DemoState {
  const raw = safeStorage.getItem(STORE_KEY);
  if (!raw) return initialState();
  try {
    const parsed = JSON.parse(raw) as Partial<DemoState>;
    if (!parsed || typeof parsed !== "object" || parsed.version !== 2) return initialState();
    const seed = initialState();
    const sampleUserIds = new Set(DEMO_SCIENTIFIC_CASES.map(({ researcherId }) => researcherId));
    const addMissing = <T extends { id: string }>(saved: T[], samples: T[]) => [
      ...saved, ...samples.filter(({ id }) => !saved.some((item) => item.id === id)),
    ];
    return {
      ...seed,
      ...parsed,
      readVersions: { ...seed.readVersions, ...parsed.readVersions },
      users: Array.isArray(parsed.users) ? addMissing(parsed.users.map((user) => ({
        ...user, userCode: user.userCode ?? seed.users.find(({ id }) => id === user.id)?.userCode,
        createdAt: user.createdAt ?? seed.users.find(({ id }) => id === user.id)?.createdAt,
      })), seed.users.filter(({ id, role }) => sampleUserIds.has(id) || role === "EXECUTIVE_DIRECTOR")) : seed.users,
      applicants: Array.isArray(parsed.applicants)
        ? addMissing(parsed.applicants.map((item) => resetLegacyDemoAdmission({ ...seed.applicants.find(({ id }) => id === item.id), ...item })),
          seed.applicants.filter(({ phoneNumber }) => seed.users.some((u) => sampleUserIds.has(u.id) && u.phoneNumber === phoneNumber)))
        : seed.applicants,
      evaluations: Array.isArray(parsed.evaluations) ? addMissing(parsed.evaluations, DEMO_SCIENTIFIC_EVALUATIONS) : seed.evaluations,
      sourceResources: parsed.sourceResources
        ? addMissing(parsed.sourceResources.map((resource) => {
          const report = resource.interview?.latestReport;
          const seedReport = DEMO_CASE_RESOURCES.find(({ id }) => id === resource.id)?.interview?.latestReport;
          return resource.interview?.hasReport && report && report.id === seedReport?.id && !report.storedObjectId && seedReport.storedObjectId
            ? { ...resource, interview: { ...resource.interview, latestReport: { ...report, storedObjectId: seedReport.storedObjectId } } }
            : resource;
        }), DEMO_CASE_RESOURCES.filter(({ researchCaseId }) => DEMO_SCIENTIFIC_CASES.some(({ id }) => id === researchCaseId)))
        : undefined,
      researchCases: Array.isArray(parsed.researchCases) ? [
        ...parsed.researchCases.map((item) => ({
          ...item,
          supervisors: item.supervisors ?? seed.researchCases.find((sample) =>
            sample.id === item.id && sample.researcherId === item.researcherId)?.supervisors,
          code: item.code === "TS-DEMO-001" || item.code === "20000000-0000-4000-8000-0000000000031"
            ? seed.researchCases.find(({ id }) => id === item.id)?.code ?? item.code : item.code,
          stages: item.stages.map((stage) => {
            if (stage.status !== "REVIEW_REQUIRED") return stage;
            const hasPriorOutput = stage.stageType === "SOURCES"
              ? (parsed.sourceResources ?? DEMO_CASE_RESOURCES).some((resource) => resource.researchCaseId === item.id)
              : stage.stageType === "SCENARIO"
                ? (parsed.caseScenarios ?? DEMO_CASE_SCENARIOS).some((scenario) => scenario.researchCaseId === item.id)
                : Boolean(parsed.stageReports?.[stage.id]?.length || DEMO_STAGE_SUBMISSIONS[stage.id]?.length);
            return hasPriorOutput ? stage : { ...stage, status: "PENDING" as const };
          }),
        })),
        ...seed.researchCases.filter((item) => (item.status === "ARCHIVED" || sampleUserIds.has(item.researcherId)) &&
          !parsed.researchCases!.some(({ id }) => id === item.id)),
      ] : seed.researchCases,
      changeRequests: Array.isArray(parsed.changeRequests) ? parsed.changeRequests : seed.changeRequests,
      resourceBank: Array.isArray(parsed.resourceBank) ? parsed.resourceBank : seed.resourceBank,
      supportTickets: Array.isArray(parsed.supportTickets) ? parsed.supportTickets : seed.supportTickets,
      conversations: Array.isArray(parsed.conversations) ? parsed.conversations : seed.conversations,
      messages: Array.isArray(parsed.messages) ? parsed.messages : seed.messages,
      settings: Array.isArray(parsed.settings) ? parsed.settings : seed.settings,
      scopes: Array.isArray(parsed.scopes) ? parsed.scopes : seed.scopes,
      provincialManagerAssignments:
        parsed.provincialManagerAssignments && typeof parsed.provincialManagerAssignments === "object"
          ? { ...seed.provincialManagerAssignments, ...parsed.provincialManagerAssignments }
          : seed.provincialManagerAssignments,
      version: 2,
    };
  } catch {
    return initialState();
  }
}

export function updateDemoState<T>(update: (state: DemoState) => { state: DemoState; result: T }): T {
  const next = update(readDemoState());
  safeStorage.setItem(STORE_KEY, JSON.stringify(next.state));
  return next.result;
}

export function addDemoNotification(state: DemoState, userId: string, type: string, title: string, body: string): DemoState {
  return { ...state, notifications: [{
    id: crypto.randomUUID(), userId, type, title, body, isRead: false, isCritical: false, createdAt: new Date().toISOString(),
  }, ...state.notifications] };
}

export function requireDemoSession(state: DemoState): CurrentUser {
  const user = state.users.find((item) => item.id === state.sessionUserId);
  if (!user) throw new Error("برای ادامه ابتدا یک حساب نمایشی انتخاب کنید.");
  return user;
}

export function getDemoPersonas() {
  const state = readDemoState();
  const seeded = DEMO_PERSONAS.flatMap((persona) => {
    const user = state.users.find((item) => item.id === persona.user.id);
    if (!user) return [];
    const promoted = persona.id === "apprentice-pending" && user.role === "INTERN";
    return [{
      ...persona,
      status: promoted ? "کارورز · ارتقایافته" : persona.status,
      summary: promoted ? "پس از تأیید مدیر علمی به کارورز ارتقا یافته است." : persona.summary,
      user: { ...user, roles: [...(user.roles ?? [])] },
    }];
  });
  const applicantUsers = state.users.flatMap((user) => {
    const applicant = state.applicants.find((item) => item.phoneNumber === user.phoneNumber && item.status === "APPROVED");
    if (!applicant || DEMO_PERSONAS.some((persona) => persona.user.id === user.id)) return [];
    return [{
      id: `applicant:${applicant.id}`,
      label: applicant.fullName,
      status: "کارآموز · تأییدشده",
      summary: "حساب نمونه پس از تأیید علمی پرونده ساخته شده است.",
      user: { ...user, roles: [...(user.roles ?? [])] },
    }];
  });
  return [...seeded, ...applicantUsers];
}

export function loginDemoPersona(personaId: string): CurrentUser {
  return updateDemoState((state) => {
    const persona = DEMO_PERSONAS.find((item) => item.id === personaId);
    const applicantId = personaId.startsWith("applicant:") ? personaId.slice("applicant:".length) : null;
    const applicant = applicantId && state.applicants.find((item) => item.id === applicantId && item.status === "APPROVED");
    const user = persona
      ? state.users.find((item) => item.id === persona.user.id)
      : applicant ? state.users.find((item) => item.phoneNumber === applicant.phoneNumber) : undefined;
    if ((!persona && !applicant) || !user || user.isSuspended) throw new Error("حساب نمونه انتخاب‌شده در دسترس نیست.");
    return { state: { ...state, sessionUserId: user.id }, result: { ...user, roles: [...(user.roles ?? [])] } };
  });
}

export function getDemoSession(): CurrentUser | null {
  const state = readDemoState();
  const user = state.users.find((item) => item.id === state.sessionUserId);
  return user ? { ...user, roles: [...(user.roles ?? [])] } : null;
}

export function logoutDemo(): void {
  updateDemoState((state) => ({ state: { ...state, sessionUserId: null }, result: undefined }));
}

export function getDemoPublishedDocuments(): PublishedLibraryDocumentDto[] {
  const state = readDemoState();
  const user = requireDemoSession(state);
  const read = new Set(state.readVersions[user.id] ?? []);
  return DEMO_PUBLISHED_DOCUMENTS
    .filter((doc) => !state.archivedDocumentIds.includes(doc.id))
    .map((doc) => ({ ...doc, currentVersion: { ...doc.currentVersion, isRead: read.has(doc.currentVersion.id) } }));
}

export function getDemoPublishedDocument(documentId: string): PublishedLibraryDocumentDto {
  const found = getDemoPublishedDocuments().find((d) => d.id === documentId);
  if (!found) throw new Error("سند مورد نظر یافت نشد.");
  return found;
}

export function getDemoManagedDocuments() {
  const state = readDemoState();
  if (!hasEffectiveRole([requireDemoSession(state).role], "SCIENTIFIC_SUPERVISOR")) throw new Error("دسترسی به مدیریت کتابخانه مجاز نیست.");
  return DEMO_MANAGED_DOCUMENTS.map((doc) => ({
    ...doc,
    archivedAt: state.archivedDocumentIds.includes(doc.id) ? "2026-11-08T09:00:00.000Z" : null,
    currentVersion: doc.currentVersion ? { ...doc.currentVersion } : null,
    versions: doc.versions.map((v) => ({ ...v })),
  }));
}

export function markDemoDocumentRead(documentId: string, versionId: string): void {
  updateDemoState((state) => {
    const user = requireDemoSession(state);
    const seed = DEMO_DOCUMENT_SEEDS.find((d) => d.documentId === documentId && d.versionId === versionId);
    if (user.role !== "APPRENTICE" || !seed || state.archivedDocumentIds.includes(documentId)) {
      throw new Error("این حساب اجازه ثبت مطالعه سند را ندارد.");
    }
    const read = new Set(state.readVersions[user.id] ?? []);
    read.add(versionId);
    return { state: { ...state, readVersions: { ...state.readVersions, [user.id]: [...read] } }, result: undefined };
  });
}

export function getDemoStudyEvaluation(): StudyEvaluationStatus | null {
  const state = readDemoState();
  const user = requireDemoSession(state);
  return state.evaluations.find((e) => e.userId === user.id) ?? null;
}

export function requestDemoStudyEvaluation(notes?: string): StudyEvaluationStatus {
  return updateDemoState((state) => {
    const user = requireDemoSession(state);
    if (user.role !== "APPRENTICE") throw new Error("فقط کارآموز می‌تواند درخواست ارزیابی ثبت کند.");
    const existing = state.evaluations.find((e) => e.userId === user.id);
    if (existing?.status === "PENDING" || existing?.status === "APPROVED") return { state, result: existing };
    const profile = state.accountProfiles?.[user.id];
    const applicant = state.applicants.find((item) => item.phoneNumber === user.phoneNumber && item.status === "APPROVED");
    if (!profile || !isAccountProfileComplete({ ...profile, nationalId: applicant?.nationalId || null })) {
      throw new Error("پیش از درخواست ارتقا، اطلاعات حساب من را تکمیل کنید.");
    }
    const reads = new Set(state.readVersions[user.id] ?? []);
    const assigned = state.studyDocumentIdsByUser?.[user.id];
    const required = DEMO_DOCUMENT_SEEDS.filter((d) => assigned ? assigned.includes(d.documentId) : d.isRequired);
    if (required.length === 0 || required.some((d) => !reads.has(d.versionId))) {
      throw new Error("ابتدا همه نسخه‌های جاری اسناد الزامی را مطالعه کنید.");
    }
    const now = new Date().toISOString();
    const evaluation: StudyEvaluationStatus = {
      id: globalThis.crypto?.randomUUID?.() ?? `50000000-0000-4000-8000-${Date.now().toString(16).padStart(12, "0").slice(-12)}`,
      userId: user.id,
      status: "PENDING",
      notes: notes?.trim() || null,
      completedDocuments: DEMO_DOCUMENT_SEEDS.filter((d) => reads.has(d.versionId)).map((d) => ({
        documentId: d.documentId, versionId: d.versionId, title: d.title, category: d.category, version: 1, isRequired: d.isRequired, readAt: now,
      })),
      createdAt: now,
      updatedAt: now,
    };
    const next = { ...state, evaluations: [...state.evaluations.filter((i) => i.userId !== user.id), evaluation] };
    const supervisor = assignedDemoSupervisor(state, user);
    return { state: supervisor ? addDemoNotification(next, supervisor.id, "STUDY_EVALUATION_REQUESTED",
      "درخواست ارزیابی مطالعه", "درخواست کارآموز در کارتابل ارزیابی آمادهٔ بررسی است.") : next, result: evaluation };
  });
}

export function getDemoPendingEvaluations() {
  const state = readDemoState();
  const reviewer = requireDemoSession(state);
  const delegated = hasEffectiveRole([reviewer.role], "TRACKING_DIRECTOR");
  if (!hasEffectiveRole([reviewer.role], "SCIENTIFIC_SUPERVISOR")) throw new Error("دسترسی به کارتابل ارزیابی مجاز نیست.");
  return state.evaluations.filter((e) => e.status === "PENDING").flatMap((e) => {
    const user = state.users.find((i) => i.id === e.userId);
    if (!user || (!delegated && assignedDemoSupervisor(state, user)?.id !== reviewer.id)) return [];
    return [{
      ...e,
      completedDocuments: e.completedDocuments.map((d) => ({ ...d })),
      userFullName: user?.fullName ?? "کارآموز نمونه",
      userPhone: user?.phoneNumber ?? "",
      user: { id: user.id, fullName: user.fullName, phoneNumber: user.phoneNumber },
    }];
  });
}

export function decideDemoEvaluation(evaluationId: string, decision: "APPROVED" | "REVISION_REQUIRED", feedback: string, score?: number): void {
  updateDemoState((state) => {
    const reviewer = requireDemoSession(state);
    const existing = state.evaluations.find((i) => i.id === evaluationId && i.status === "PENDING");
    const apprentice = state.users.find((item) => item.id === existing?.userId);
    if (!existing || !apprentice || !(hasEffectiveRole([reviewer.role], "TRACKING_DIRECTOR") ||
      assignedDemoSupervisor(state, apprentice)?.id === reviewer.id)) {
      throw new Error("این درخواست در کارتابل ارزیابی شما در دسترس نیست.");
    }
    const evaluation = { ...existing, status: decision, feedback, ...(score === undefined ? {} : { score }), updatedAt: new Date().toISOString() };
    const users = decision === "APPROVED"
      ? state.users.map((u) => (u.id === existing.userId ? { ...u, role: "INTERN" as const, roles: ["INTERN" as const], stage: "INTERN" as const } : u))
      : state.users;
    const next = { ...state, users, evaluations: state.evaluations.map((i) => (i.id === evaluationId ? evaluation : i)) };
    return { state: addDemoNotification(next, apprentice.id, "STUDY_EVALUATION_DECIDED", "نتیجهٔ ارزیابی مطالعه",
      decision === "APPROVED" ? "ارتقای شما به کارورز تأیید شد." : "بازخورد ارزیابی را در منابع آموزشی ببینید."), result: undefined };
  });
}

function assignedDemoSupervisor(state: DemoState, user: CurrentUser): CurrentUser | undefined {
  const applicant = state.applicants.find((item) => item.phoneNumber === user.phoneNumber && item.status === "APPROVED");
  const assignmentId = applicant?.initialSupervisorId ?? state.researchCases
    .filter((item) => item.researcherId === user.id)
    .flatMap((item) => item.supervisors ?? [])
    .find((item) => item.isActive && item.role === "MAIN_SUPERVISOR")?.userId;
  return state.users.find((item) => item.id === assignmentId && item.role === "SCIENTIFIC_SUPERVISOR" && !item.isSuspended);
}

export function createDemoResearchCase(body: unknown): ResearchCaseItem {
  const dto = CreateResearchCaseDtoSchema.parse(body);
  return updateDemoState((state) => {
    const actor = requireDemoSession(state);
    const trainee = state.users.find((user) => user.id === dto.researcherId && user.role === "INTERN" && !user.isSuspended);
    const supervisor = trainee && assignedDemoSupervisor(state, trainee);
    if (!trainee || !supervisor ||
      !(supervisor.id === actor.id || hasEffectiveRole([actor.role], "TRACKING_DIRECTOR"))) {
      throw new Error("تعریف پژوهش برای این کارورز مجاز نیست.");
    }
    const now = new Date().toISOString();
    const prefix = trainee.userCode ?? "P-DEMO-";
    const nextNumber = state.researchCases.filter((item) => item.researcherId === trainee.id).length + 1;
    const project: ResearchCaseItem = {
      id: crypto.randomUUID(), code: `${prefix}${nextNumber}`, title: dto.title, subject: dto.subject,
      researcherId: trainee.id, status: "DRAFT", version: 1, createdAt: now, updatedAt: now,
      supervisors: [{ id: crypto.randomUUID(), userId: supervisor.id, role: "MAIN_SUPERVISOR", isActive: true }],
      stages: (["SOURCES", "EXPLANATION", "PRESCRIPTION", "SCENARIO"] as const).map((stageType) => ({
        id: crypto.randomUUID(), stageType, status: stageType === "SOURCES" ? "IN_PROGRESS" : "PENDING", version: 1,
      })),
    };
    return { state: { ...state, researchCases: [...state.researchCases, project] }, result: project };
  });
}

export function rollbackDemoResearchCase(caseId: string, body: unknown): ResearchCaseItem {
  const dto = RollbackStageDtoSchema.parse(body);
  return updateDemoState((state) => {
    const actor = requireDemoSession(state);
    const project = state.researchCases.find((item) => item.id === caseId);
    if (!project || !(hasEffectiveRole([actor.role], "TRACKING_DIRECTOR") ||
      (actor.role === "SCIENTIFIC_SUPERVISOR" && project.supervisors?.some((item) => item.isActive && item.userId === actor.id)))) {
      throw new Error("بازگشت مرحله برای این حساب مجاز نیست.");
    }
    const order = ["SOURCES", "EXPLANATION", "PRESCRIPTION", "SCENARIO"];
    const target = order.indexOf(dto.targetStage);
    const activeStatus = project.stages.find((stage) => stage.status === "IN_PROGRESS")?.stageType ?? project.status.replace("_STAGE", "");
    const current = order.indexOf(activeStatus);
    if (dto.expectedVersion !== project.version || (current >= 0 && target >= current)) {
      throw new Error("نسخه یا مرحلهٔ مقصد معتبر نیست.");
    }
    const updated: ResearchCaseItem = {
      ...project, status: `${dto.targetStage}_STAGE`, version: project.version + 1, updatedAt: new Date().toISOString(),
      stages: project.stages.map((stage) => {
        const index = order.indexOf(stage.stageType);
        if (index === target) return { ...stage, version: stage.version + 1, status: "IN_PROGRESS" };
        if (index > target && stage.status !== "PENDING") return { ...stage, version: stage.version + 1, status: "REVIEW_REQUIRED" };
        return stage;
      }),
    };
    return {
      state: { ...state, researchCases: state.researchCases.map((item) => item.id === caseId ? updated : item) },
      result: updated,
    };
  });
}

function buildWorkspaceUsers(state: DemoState): SupervisorWorkspaceUser[] {
  const supervisor = requireDemoSession(state);
  if (!hasEffectiveRole([supervisor.role], "SCIENTIFIC_SUPERVISOR")) throw new Error("دسترسی به کارتابل علمی مجاز نیست.");
  const delegated = hasEffectiveRole([supervisor.role], "TRACKING_DIRECTOR");
  const trainees = state.users.filter((u) => ["APPRENTICE", "INTERN"].includes(u.role) &&
    (delegated || assignedDemoSupervisor(state, u)?.id === supervisor.id));
  const users: SupervisorWorkspaceUser[] = trainees.map((u) => {
    const evalRow = state.evaluations.find((e) => e.userId === u.id && e.status === "PENDING");
    const cases = state.researchCases.filter(
      (c) => c.researcherId === u.id && (delegated || c.supervisors?.some((s) => s.userId === supervisor.id && s.isActive)),
    );
    const pendingReqs = state.changeRequests.filter((r) => r.status === "PENDING" && cases.some((c) => c.id === r.researchCaseId));
    const submittedStagesCount = cases.reduce((acc, c) => acc + c.stages.filter((s) => s.status === "SUBMITTED").length, 0);
    const pendingCount = (evalRow ? 1 : 0) + pendingReqs.length + submittedStagesCount;
    const dates: string[] = [];
    if (evalRow) dates.push(evalRow.createdAt);
    pendingReqs.forEach((r) => dates.push(r.createdAt));
    cases.forEach((c) => { if (c.updatedAt && c.stages.some((s) => s.status === "SUBMITTED")) dates.push(c.updatedAt); });
    const oldestPendingAt = dates.sort()[0] ?? null;
    const applicantMatch = state.applicants.find((a) => a.phoneNumber === u.phoneNumber);
    return {
      id: u.id,
      fullName: u.fullName,
      phoneNumber: u.phoneNumber,
      stage: u.stage,
      city: state.accountProfiles?.[u.id]?.city ?? applicantMatch?.city ?? null,
      avatarUrl: u.avatarUrl ?? null,
      scientificSupervisorName: assignedDemoSupervisor(state, u)?.fullName ?? null,
      apprenticeshipStartedAt: u.createdAt ?? applicantMatch?.updatedAt ?? null,
      apprenticeshipScore: state.evaluations.find((item) => item.userId === u.id)?.score ?? null,
      nationalId: applicantMatch?.nationalId ?? "0012345678",
      age: applicantMatch?.age ?? 25,
      provinceId: u.provinceId ?? IRAN_PROVINCES[27]!.id,
      provinceName: provinceNameFromId(u.provinceId ?? IRAN_PROVINCES[27]!.id) ?? "مرکزی",
      education: applicantMatch?.education ?? "کارشناسی ارشد",
      fieldOfStudy: applicantMatch?.fieldOfStudy ?? "علوم اجتماعی",
      cases: cases.map((c) => ({
        id: c.id,
        code: c.code,
        title: c.title,
        subject: c.subject,
        status: c.status,
        version: c.version,
        researcherId: c.researcherId ?? null,
        stages: c.stages.map((s) => ({ ...s })),
        canReview: true,
      })),
      pendingCount,
      oldestPendingAt,
      pendingStudyEvaluationId: evalRow?.id ?? null,
      changeRequests: pendingReqs,
      canCreateResearch: Boolean(assignedDemoSupervisor(state, u)),
      isActivist: u.roles?.includes("ACTIVIST") ?? false,
      history: [
        ...DEMO_SUPERVISOR_HISTORY.filter(({ aggregateId }) => cases.some(({ id }) => id === aggregateId)),
        ...(applicantMatch && DEMO_SCIENTIFIC_EVALUATIONS.some(({ userId }) => userId === u.id)
          ? getDemoAdmissionHistory(applicantMatch.id, u.id) : []),
      ],
    };
  });
  return users.sort((a, b) => {
    if ((a.pendingCount > 0) !== (b.pendingCount > 0)) return a.pendingCount > 0 ? -1 : 1;
    if (a.oldestPendingAt && b.oldestPendingAt) return a.oldestPendingAt.localeCompare(b.oldestPendingAt);
    return a.fullName.localeCompare(b.fullName, "fa");
  });
}

export function getDemoSupervisorWorkspace() {
  const users = buildWorkspaceUsers(readDemoState());
  return { users, total: users.length };
}

export function getDemoSupervisorTraineeProfile(userId: string) {
  const state = readDemoState();
  const user = buildWorkspaceUsers(state).find((u) => u.id === userId);
  if (!user) throw new Error("پروفایل کاربر در محدوده دسترسی یافت نشد.");
  return { ...user, accountDetails: user.canCreateResearch ? state.accountProfiles?.[userId] ?? null : null };
}

export function promoteDemoUserToActivist(userId: string): CurrentUser {
  return updateDemoState((state) => {
    const actor = requireDemoSession(state);
    if (!hasEffectiveRole([actor.role], "SCIENTIFIC_SUPERVISOR")) {
      throw new Error("دسترسی به ارتقای کاربر مجاز نیست.");
    }
    const user = state.users.find((item) => item.id === userId);
    if (!user || (!hasEffectiveRole([actor.role], "TRACKING_DIRECTOR") &&
      assignedDemoSupervisor(state, user)?.id !== actor.id)) {
      throw new Error("کاربر در محدودهٔ دسترسی یافت نشد.");
    }
    if (user.isSuspended || user.stage !== "INTERN" || user.roles?.includes("ACTIVIST")) {
      throw new Error("این حساب شرایط ارتقا به کنشگر را ندارد.");
    }
    const promoted: CurrentUser = {
      ...user,
      roles: [...new Set<SystemRole>([...(user.roles ?? [user.role]), "INTERN", "ACTIVIST"])],
    };
    const next = {
      ...state,
      users: state.users.map((item) => item.id === userId ? promoted : item),
    };
    return {
      state: addDemoNotification(next, userId, "USER_PROMOTED_ACTIVIST",
        "ارتقا به نقش کنشگر", "اکنون می‌توانید بین پنل پژوهشگر و کنشگر جابه‌جا شوید."),
      result: promoted,
    };
  });
}

export function getDemoTrainees() {
  return buildWorkspaceUsers(readDemoState()).map(({ id, fullName, phoneNumber, stage }) => ({ id, fullName, phoneNumber, stage }));
}

export function getDemoSupervisorReviews() {
  const state = readDemoState();
  const supervisor = requireDemoSession(state);
  if (!hasEffectiveRole([supervisor.role], "SCIENTIFIC_SUPERVISOR")) return [];
  return state.researchCases.flatMap((c) => {
    if (!hasEffectiveRole([supervisor.role], "TRACKING_DIRECTOR") && !c.supervisors?.some(({ userId, isActive }) => userId === supervisor.id && isActive)) return [];
    const researcher = state.users.find((u) => u.id === c.researcherId);
    return c.stages
      .filter((s) => s.status === "SUBMITTED" && s.stageType !== "SCENARIO")
      .map((s) => ({
        id: s.id,
        kind: s.stageType === "SOURCES" ? ("SOURCE_STAGE" as const) : ("SUBMISSION" as const),
        caseId: c.id,
        caseCode: c.code,
        caseTitle: c.title,
        researcherId: c.researcherId ?? "",
        internName: researcher?.fullName ?? "پژوهشگر",
        stageId: s.id,
        stageType: s.stageType,
        stageName: s.stageType,
        caseVersion: c.version,
        submittedAt: c.updatedAt ?? "2026-11-07T11:30:00.000Z",
        summary: "مرحله ارسال‌شده جهت بررسی مدیر علمی (حالت نمایشی).",
      }));
  });
}

export function getDemoSupervisorScenarios() {
  const state = readDemoState();
  const supervisor = requireDemoSession(state);
  if (!hasEffectiveRole([supervisor.role], "SCIENTIFIC_SUPERVISOR")) return [];
  return (state.caseScenarios ?? DEMO_CASE_SCENARIOS).filter((sc) => sc.status === "UNDER_REVIEW" && (hasEffectiveRole([supervisor.role], "TRACKING_DIRECTOR") ||
    state.researchCases.some((item) => item.id === sc.researchCaseId && item.supervisors?.some(({ userId, isActive }) => userId === supervisor.id && isActive)))).map((sc) => {
    const researchCase = state.researchCases.find((c) => c.id === sc.researchCaseId);
    const intern = state.users.find((u) => u.id === researchCase?.researcherId);
    return {
      id: sc.id,
      version: sc.version,
      createdAt: sc.versions.find(({ version }) => version === sc.version)?.createdAt,
      caseVersion: researchCase?.version ?? 1,
      title: sc.title,
      summary: sc.summary,
      content: sc.content,
      caseId: sc.researchCaseId,
      caseCode: researchCase?.code ?? "TS-DEMO",
      caseTitle: researchCase?.title ?? "پژوهش نمونه",
      internName: intern?.fullName ?? "پژوهشگر نمونه",
    };
  });
}

export function getDemoApplicants(): ApplicantItem[] {
  const state = readDemoState();
  const user = requireDemoSession(state);
  if (!["PROVINCIAL_DIRECTOR", "TRACKING_DIRECTOR", "EXECUTIVE_DIRECTOR", "SYSTEM_ADMIN"].includes(user.role)) {
    throw new Error("فهرست پذیرش در دسترس این نقش نیست.");
  }
  return state.applicants
    .filter((applicant) => user.role !== "PROVINCIAL_DIRECTOR" || state.scopes.some((scope) => scope.managerId === user.id && !scope.revokedAt && scope.provinceId === applicant.provinceId))
    .map((applicant) => ({ ...applicant }));
}

export function getDemoApplicant(id: string): ApplicantItem {
  const found = getDemoApplicants().find((a) => a.id === id);
  if (!found) throw new Error("پرونده متقاضی پیدا نشد.");
  return found;
}

export function createDemoApplicant(input: ApplicantIntake): ApplicantItem {
  return updateDemoState((state) => {
    const user = requireDemoSession(state);
    const scopes = state.scopes.filter((scope) => scope.managerId === user.id && !scope.revokedAt);
    const provinceId = input.provinceId ?? (scopes.length === 1 ? scopes[0]?.provinceId : undefined);
    const allowed = ["TRACKING_DIRECTOR", "EXECUTIVE_DIRECTOR", "SYSTEM_ADMIN"].includes(user.role)
      ? IRAN_PROVINCES.some(({ id }) => id === provinceId)
      : user.role === "PROVINCIAL_DIRECTOR" && scopes.some((scope) => scope.provinceId === provinceId);
    if (!allowed || !provinceId) throw new Error("ثبت پرونده در این استان مجاز نیست.");
    if (state.applicants.some((item) => item.phoneNumber === input.phoneNumber || (!!input.nationalId && item.nationalId === input.nationalId))) {
      throw new Error("پرونده‌ای با این شماره تماس یا کد ملی ثبت شده است.");
    }
    const now = new Date().toISOString();
    const applicant: DemoApplicant = {
      ...input,
      fieldOfStudy: input.fieldOfStudy ?? "",
      id: crypto.randomUUID(),
      provinceId,
      nationalId: input.nationalId,
      createdById: user.id,
      status: "PENDING",
      createdAt: now,
      updatedAt: now,
    };
    return { state: { ...state, applicants: [applicant, ...state.applicants] }, result: applicant };
  });
}

export function updateDemoApplicantStatus(id: string, status: ApplicantStatus, reason?: string, studyDocumentIds?: string[]): void {
  updateDemoState((state) => {
    const actor = requireDemoSession(state);
    const target = state.applicants.find((applicant) => applicant.id === id);
    if (!target) throw new Error("پرونده نمونه پیدا نشد.");
    const canReview = hasEffectiveRole([actor.role], "TRACKING_DIRECTOR");
    const scopedProvince = state.scopes.some((scope) => scope.managerId === actor.id && !scope.revokedAt && scope.provinceId === target.provinceId);
    const canReopen = canReview || actor.role === "SYSTEM_ADMIN" || (actor.role === "PROVINCIAL_DIRECTOR" && scopedProvince);
    const valid =
      (status === "IN_REVIEW" && canReview && ["PENDING", "REOPEN_REQUESTED"].includes(target.status)) ||
      (["APPROVED", "REJECTED"].includes(status) && canReview && target.status === "IN_REVIEW") ||
      (status === "REOPEN_REQUESTED" && canReopen && target.status === "REJECTED");
    if (!valid) throw new Error("تغییر وضعیت پذیرش در این مرحله مجاز نیست.");
    const now = new Date().toISOString();
    const next: DemoApplicant = {
      ...target, updatedAt: now,
      status: status === "APPROVED" ? "APPROVED_PENDING_ASSIGNMENT" : status,
      ...(status === "IN_REVIEW" ? { submittedForReviewAt: now } : {}),
      ...(status === "APPROVED" ? { studyDocumentIds: [...(studyDocumentIds ?? [])] } : {}),
      ...(status === "REJECTED" ? { rejectionReason: reason, archivedAt: now } : {}),
      ...(status === "REOPEN_REQUESTED" ? { archivedAt: null, rejectionReason: reason } : {}),
    };
    return { state: { ...state, applicants: state.applicants.map((item) => item.id === id ? next : item) }, result: undefined };
  });
}

export function getDemoAssetPath(documentId: string): string | null {
  const state = readDemoState();
  requireDemoSession(state);
  if (state.archivedDocumentIds.includes(documentId)) return null;
  return DEMO_DOCUMENT_SEEDS.find((d) => d.documentId === documentId)?.assetPath ?? null;
}

function accessibleDemoCase(state: DemoState, caseId: string) {
  const user = requireDemoSession(state);
  const rc = state.researchCases.find((item) => item.id === caseId);
  if (!rc) return null;
  if (rc.researcherId === user.id || ["TRACKING_DIRECTOR", "EXECUTIVE_DIRECTOR", "SYSTEM_ADMIN"].includes(user.role)) return rc;
  if (user.role === "SCIENTIFIC_SUPERVISOR" && rc.supervisors?.some((s) => s.userId === user.id && s.isActive)) return rc;
  if (user.role === "PROVINCIAL_DIRECTOR") {
    const owner = state.users.find(({ id }) => id === rc.researcherId);
    const hasScopedApplicant = owner && state.applicants.some((applicant) =>
      applicant.status === "APPROVED" && applicant.phoneNumber === owner.phoneNumber &&
      applicant.createdById === user.id && state.scopes.some(({ managerId, provinceId, revokedAt }) =>
        managerId === user.id && provinceId === applicant.provinceId && !revokedAt,
      ),
    );
    if (hasScopedApplicant) return rc;
  }
  return null;
}

export function getDemoResearchCases(researcherId?: string | null) {
  const state = readDemoState();
  const user = requireDemoSession(state);
  if (hasEffectiveRole([user.role], "TRACKING_DIRECTOR")) {
    return state.researchCases.filter((item) => !researcherId || item.researcherId === researcherId).map((item) => ({ ...item, canReview: true }));
  }
  if (user.role === "INTERN" || user.role === "APPRENTICE") {
    return state.researchCases.filter((rc) => rc.researcherId === user.id && (!researcherId || researcherId === user.id));
  }
  if (user.role === "SCIENTIFIC_SUPERVISOR") {
    return state.researchCases.filter(
      (rc) => (!researcherId || rc.researcherId === researcherId) && rc.supervisors?.some((s) => s.userId === user.id && s.isActive),
    ).map((rc) => ({ ...rc, canReview: true }));
  }
  return [];
}

export function getDemoResearchCase(caseId: string) {
  const state = readDemoState();
  const user = requireDemoSession(state);
  const rc = accessibleDemoCase(state, caseId);
  if (!rc) throw new Error("پرونده در این حساب نمایشی قابل مشاهده نیست.");
  return {
    ...rc,
    canReview: hasEffectiveRole([user.role], "TRACKING_DIRECTOR") || (user.role === "SCIENTIFIC_SUPERVISOR" &&
      Boolean(rc.supervisors?.some(({ userId, isActive }) => userId === user.id && isActive))),
  };
}

export function getDemoCaseResources(caseId: string) {
  if (!accessibleDemoCase(readDemoState(), caseId)) throw new Error("پرونده در این حساب نمایشی قابل مشاهده نیست.");
  return (readDemoState().sourceResources ?? DEMO_CASE_RESOURCES).filter((r) => r.researchCaseId === caseId);
}

export function getDemoStageSubmissions(stageId: string) {
  const state = readDemoState();
  const rc = state.researchCases.find((item) => item.stages.some((s) => s.id === stageId));
  if (!rc || !accessibleDemoCase(state, rc.id)) throw new Error("مرحله در این حساب نمایشی قابل مشاهده نیست.");
  const seeded = (DEMO_STAGE_SUBMISSIONS[stageId] ?? []).map((item) => ({
    ...item,
    decisions: item.status === "APPROVED" || item.reviewReason ? [{
      id: `${item.id}-review`,
      decision: item.reviewReason ? "REVISION_REQUIRED" : "APPROVED",
      reason: item.reviewReason ?? "بازخورد نمونه: گزارش بررسی و تأیید شد.",
      decidedAt: new Date(Date.parse(item.submittedAt) + 3600000).toISOString(),
    }] : [],
  }));
  const dynamic = state.stageReports?.[stageId] ?? [];
  const dynamicIds = new Set(dynamic.map(({ id }) => id));
  return [...dynamic, ...seeded.filter(({ id }) => !dynamicIds.has(id))];
}

export async function uploadDemoStageFeedback(file: File) {
  if (!/\.(pdf|docx)$/i.test(file.name) || !file.size || file.size > 25 * 1024 * 1024) {
    throw new Error("فایل باید PDF یا DOCX و حداکثر ۲۵ مگابایت باشد.");
  }
  const user = requireDemoSession(readDemoState());
  if (!hasEffectiveRole([user.role], "SCIENTIFIC_SUPERVISOR") && user.role !== "SYSTEM_ADMIN") {
    throw new Error("بارگذاری پیوست بازخورد برای این حساب مجاز نیست.");
  }
  const id = crypto.randomUUID();
  const cache = await caches.open("tstaff-demo-stage-feedback");
  await cache.put(`/demo-stage-feedback-files/${id}`, new Response(file));
  return { id, originalName: file.name, scanStatus: "AVAILABLE" as const };
}

export function submitDemoStageReview(submissionId: string, input: unknown) {
  const dto = SubmitReviewDecisionDtoSchema.parse(input);
  updateDemoState((state) => {
    const user = requireDemoSession(state);
    if (!hasEffectiveRole([user.role], "SCIENTIFIC_SUPERVISOR") && user.role !== "SYSTEM_ADMIN") {
      throw new Error("ثبت بازخورد برای این حساب مجاز نیست.");
    }
    const candidate = Object.entries(state.stageReports ?? {}).flatMap(([stageId, reports]) =>
      (reports ?? []).filter(({ id }) => id === submissionId).map((report) => ({ stageId, report })),
    )[0] ?? Object.entries(DEMO_STAGE_SUBMISSIONS).flatMap(([stageId, reports]) =>
      (reports ?? []).filter(({ id }) => id === submissionId).map((report) => ({
        stageId,
        report: { ...report, fileName: "" },
      })),
    )[0];
    if (!candidate) throw new Error("گزارش برای بررسی پیدا نشد.");
    const project = state.researchCases.find((item) => item.stages.some(({ id }) => id === candidate.stageId));
    const stage = project?.stages.find(({ id }) => id === candidate.stageId);
    const assigned = hasEffectiveRole([user.role], "TRACKING_DIRECTOR") || project?.supervisors?.some(({ userId, isActive }) => userId === user.id && isActive);
    if (!project || !stage || !assigned || !["EXPLANATION", "PRESCRIPTION"].includes(stage.stageType) ||
        stage.status !== "SUBMITTED" || candidate.report.status !== "SUBMITTED") {
      throw new Error("این گزارش برای این مدیر علمی قابل داوری نیست.");
    }
    if (project.version !== dto.caseVersion || candidate.report.version !== dto.expectedVersion) {
      throw new Error("نسخه پرونده یا گزارش تغییر کرده است. صفحه را تازه‌سازی کنید.");
    }
    const decidedAt = new Date().toISOString();
    const nextStatus = dto.decision === "APPROVED" ? "APPROVED" : "REVISION_REQUIRED";
    const stageStatus = dto.decision === "APPROVED" ? "APPROVED" : "REVISION_REQUESTED";
    const stageOrder = ["SOURCES", "EXPLANATION", "PRESCRIPTION", "SCENARIO"];
    const currentIndex = stageOrder.indexOf(stage.stageType);
    const nextStageType = stageOrder[currentIndex + 1];
    const storedReports = state.stageReports?.[candidate.stageId] ?? [];
    const reviewReports = storedReports.some(({ id }) => id === submissionId)
      ? storedReports
      : [...storedReports, candidate.report];
    return {
      state: {
        ...state,
        stageReports: {
          ...state.stageReports,
          [candidate.stageId]: reviewReports.map((report) => report.id !== submissionId ? report : {
              ...report,
              status: nextStatus,
              decisions: [{ id: crypto.randomUUID(), decision: dto.decision, reason: dto.reason, decidedAt,
                ...(dto.feedbackFileId ? { feedbackFileId: dto.feedbackFileId } : {}) }, ...(report.decisions ?? [])],
            }),
        },
        researchCases: state.researchCases.map((item) => item.id !== project.id ? item : {
          ...item,
          version: item.version + 1,
          updatedAt: decidedAt,
          status: dto.decision === "APPROVED" ? `${nextStageType}_STAGE` : item.status,
          stages: item.stages.map((current) => current.id === stage.id
            ? { ...current, status: stageStatus }
            : dto.decision === "APPROVED" && current.stageType === nextStageType && current.status === "PENDING"
              ? { ...current, status: "IN_PROGRESS" }
              : current),
        }),
      },
      result: undefined,
    };
  });
}

export async function submitDemoStageReport(stageId: string, input: { content: string; expectedVersion: number }, file: File) {
  if (!/\.(pdf|docx)$/i.test(file.name) || !file.size || file.size > 25 * 1024 * 1024) {
    throw new Error("فایل باید PDF یا DOCX و حداکثر ۲۵ مگابایت باشد.");
  }
  const id = crypto.randomUUID();
  const data = CreateStageSubmissionDtoSchema.parse({ ...input, fileId: id });
  const cache = await caches.open("tstaff-demo-stage-reports");
  const filePath = `/demo-stage-files/${id}`;
  await cache.put(filePath, new Response(file));
  try {
    updateDemoState((state) => {
      const user = requireDemoSession(state);
      const project = state.researchCases.find((item) => item.stages.some((stage) => stage.id === stageId));
      const stage = project?.stages.find((item) => item.id === stageId);
      if (!project || !stage || project.researcherId !== user.id ||
          (stage.stageType !== "EXPLANATION" && stage.stageType !== "PRESCRIPTION") ||
          !["APPROVED", "PENDING", "IN_PROGRESS", "REVIEW_REQUIRED", "REVISION_REQUESTED"].includes(stage.status)) {
        throw new Error("ارسال گزارش برای این مرحله مجاز نیست.");
      }
      if (project.version !== data.expectedVersion) throw new Error("نسخه پرونده تغییر کرده است.");
      const reports = state.stageReports?.[stageId] ?? [];
      const version = Math.max(0, ...reports.map((item) => item.version), ...(DEMO_STAGE_SUBMISSIONS[stageId] ?? []).map((item) => item.version)) + 1;
      const order = ["SOURCES", "EXPLANATION", "PRESCRIPTION", "SCENARIO"];
      const replacing = stage.status === "APPROVED";
      return {
        state: {
          ...state,
          stageReports: { ...state.stageReports, [stageId]: [
            { id, version, content: data.content, status: "SUBMITTED", submittedAt: new Date().toISOString(), fileName: file.name },
            ...reports,
          ] },
          researchCases: state.researchCases.map((item) => item.id !== project.id ? item : {
            ...item, version: data.expectedVersion + 1,
            status: replacing || item.status === "ARCHIVED" ? `${stage.stageType}_STAGE` : item.status,
            stages: item.stages.map((current) => current.id === stageId
              ? { ...current, status: "SUBMITTED" }
              : replacing && current.status !== "PENDING" && order.indexOf(current.stageType) > order.indexOf(stage.stageType)
                ? { ...current, status: "REVIEW_REQUIRED" }
                : current),
          }),
        },
        result: undefined,
      };
    });
  } catch (error) {
    await cache.delete(filePath);
    throw error;
  }

}

export function getDemoCaseScenarios(caseId: string) {
  const state = readDemoState();
  if (!accessibleDemoCase(state, caseId)) throw new Error("پرونده در این حساب نمایشی قابل مشاهده نیست.");
  return (state.caseScenarios ?? DEMO_CASE_SCENARIOS).filter((s) => s.researchCaseId === caseId);
}

export function getDemoCaseChangeRequests(caseId: string) {
  const state = readDemoState();
  if (!accessibleDemoCase(state, caseId)) throw new Error("پرونده در این حساب نمایشی قابل مشاهده نیست.");
  return state.changeRequests.filter((r) => r.researchCaseId === caseId);
}

export { DEMO_AUDIT_EVENTS };
