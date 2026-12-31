import { DEMO_CASE_RESOURCES } from "./demo-seed.js";
import { demoScenarioRequest, getDemoScenarioAttachment } from "./demo-scenarios.js";
import { getDemoTrackingWorklist } from "./demo-tracking-worklist.js";
import { assertDemoChatAttachment, downloadDemoChatAttachment } from "./demo-chat-attachments.js";
import { AccountProfileDetailsSchema, EvaluateStudyDtoSchema, SendMessageDtoSchema } from "@tstaff/contracts";
import { demoSources } from "./demo-sources.js";
import { ApplicantIntakeSchema, ProfileAvatarDtoSchema, ReviewApplicantDecisionDtoSchema } from "@tstaff/contracts";
import { getDemoProvincialCoverage, getDemoProvincialPeople, getDemoProvincialPerson, getDemoProvincialRequests } from "./demo-provincial.js";
import {
  demoAllocationQueue,
  assignDemoProvincialManager,
  assignDemoSupervisor,
  demoSupervisorHealth,
  createDemoConversation,
  createDemoSupportTicket,
  getDemoArchiveJobs,
  getDemoAuditEvents,
  getDemoConversationContacts,
  getDemoConversationMessages,
  getDemoConversations,
  getDemoEligibleProvincialManagers,
  getDemoDirectoryUsers,
  getDemoGeneralSummary,
  getDemoHealth,
  getDemoOrganizationScopes,
  getDemoProvincialManagerAssignment,
  getDemoProvincialMetrics,
  getDemoResourceBankItem,
  getDemoResourceBankPage,
  getDemoSettings,
  getDemoSupportTickets,
  getDemoTrackingBacklog,
  getDemoWorkflowMetrics,
  IRAN_PROVINCES,
  resolveDemoSupportTicket,
  sendDemoMessage,
  updateDemoSetting,
} from "./demo-admin-store.js";
import {
  createDemoApplicant,
  createDemoResearchCase,
  decideDemoEvaluation,
  getDemoApplicant,
  getDemoApplicants,
  getDemoAssetPath,
  getDemoCaseChangeRequests,
  getDemoCaseResources,
  getDemoCaseScenarios,
  getDemoManagedDocuments,
  getDemoPendingEvaluations,
  getDemoPublishedDocument,
  getDemoPublishedDocuments,
  getDemoResearchCase,
  getDemoResearchCases,
  getDemoSession,
  requireDemoSession,
  readDemoState,
  updateDemoState,
  getDemoStageSubmissions,
  submitDemoStageReview,
  getDemoStudyEvaluation,
  getDemoSupervisorReviews,
  getDemoSupervisorScenarios,
  getDemoSupervisorTraineeProfile,
  promoteDemoUserToActivist,
  getDemoSupervisorWorkspace,
  getDemoTrainees,
  loginDemoPersona,
  logoutDemo,
  markDemoDocumentRead,
  requestDemoStudyEvaluation,
  rollbackDemoResearchCase,
  updateDemoApplicantStatus,
} from "./demo-store.js";

function pathname(endpoint: string): string {
  return endpoint.split("?", 1)[0] ?? endpoint;
}

function queryOf(endpoint: string): URLSearchParams {
  const idx = endpoint.indexOf("?");
  return idx >= 0
    ? new URLSearchParams(endpoint.slice(idx + 1))
    : new URLSearchParams();
}

function bodyOf(options: RequestInit): Record<string, unknown> {
  if (typeof options.body !== "string") return {};
  try {
    const value: unknown = JSON.parse(options.body);
    return value && typeof value === "object"
      ? (value as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

export async function requestDemo<T>(
  endpoint: string,
  options: RequestInit = {},
): Promise<T> {
  const method = (options.method ?? "GET").toUpperCase();
  const path = pathname(endpoint);
  const query = queryOf(endpoint);
  const body = bodyOf(options);
  const scenarioRequest = demoScenarioRequest(method, path, body);
  if (scenarioRequest) return scenarioRequest.value as T;
  let result: unknown;
  const sources = demoSources(method, path, body);
  if (sources) return sources.value as T;

  if (path === "/auth/profile" && (method === "GET" || method === "PATCH")) {
    const profile = (state: ReturnType<typeof readDemoState>) => {
      const me = requireDemoSession(state);
      const [firstName = "", ...surname] = me.fullName.trim().split(/\s+/);
      const applicant = state.applicants.find((item) => item.phoneNumber === me.phoneNumber && item.status === "APPROVED");
      return {
        reportedNationalId: "", firstName, lastName: surname.join(" "), birthDate: "", maritalStatus: "", gender: "",
        birthPlace: "", landline: "", address: "", childrenCount: null, experience: "", skills: "",
        education: applicant?.educationLevel ?? "", ...(applicant?.city ? { city: applicant.city } : {}), ...state.accountProfiles?.[me.id],
        nationalId: applicant?.nationalId ?? null,
      };
    };
    if (method === "GET") return profile(readDemoState()) as T;
    const details = AccountProfileDetailsSchema.parse(body);
    return updateDemoState((state) => {
      const me = requireDemoSession(state);
      const next = {
        ...state,
        accountProfiles: { ...state.accountProfiles, [me.id]: details },
        users: state.users.map((user) => user.id === me.id
          ? { ...user, fullName: `${details.firstName} ${details.lastName}` } : user),
      };
      return { state: next, result: profile(next) as T };
    });
  }

  if (method === "GET" && path === "/auth/session") {
    result = { user: getDemoSession() };
  } else if (method === "POST" && path === "/auth/avatar") {
    const { avatarUrl } = ProfileAvatarDtoSchema.parse(body);
    result = updateDemoState((state) => {
      const user = requireDemoSession(state);
      return {
        state: { ...state, users: state.users.map((item) => item.id === user.id ? { ...item, avatarUrl } : item) },
        result: { avatarUrl },
      };
    });
  } else if (method === "POST" && path === "/demo/login") {
    result = { user: loginDemoPersona(String(body.personaId ?? "")) };
  } else if (method === "POST" && path === "/auth/logout") {
    logoutDemo();
    result = {};
  } else if (method === "GET" && (path === "/notifications" || path === "/notifications/unread-count")) {
    const state = readDemoState();
    const user = requireDemoSession(state);
    const rows = state.notifications.filter(({ userId }) => userId === user.id);
    const cursor = queryOf(endpoint).get("cursor");
    const cursorIndex = cursor ? rows.findIndex(({ id }) => id === cursor) : -1;
    const limit = Math.min(100, Math.max(1, Number(queryOf(endpoint).get("limit")) || 20));
    result = path.endsWith("unread-count") ? { unreadCount: rows.filter(({ isRead }) => !isRead).length }
      : cursor && cursorIndex < 0 ? [] : rows.slice(cursorIndex + 1, cursorIndex + 1 + limit);
  } else if (method === "PATCH" && /^\/notifications\/[^/]+\/read$/.test(path)) {
    const id = path.split("/")[2];
    result = updateDemoState((state) => {
      const user = requireDemoSession(state);
      const item = state.notifications.find((row) => row.id === id && row.userId === user.id);
      if (!item) throw new Error("اعلان در دسترس نیست.");
      const read = { ...item, isRead: true };
      return { state: { ...state, notifications: state.notifications.map((row) => row.id === id ? read : row) }, result: read };
    });
  } else if (method === "GET" && path === "/documents") {
    result = getDemoPublishedDocuments();
  } else if (method === "GET" && path === "/users/study-documents") {
    const state = readDemoState();
    const user = requireDemoSession(state);
    if (user.role !== "APPRENTICE") throw new Error("منابع مطالعه فقط برای کارآموز است.");
    const assigned = state.studyDocumentIdsByUser?.[user.id];
    result = getDemoPublishedDocuments().filter(({ id, currentVersion }) =>
      assigned ? assigned.includes(id) : currentVersion.isRequired);
  } else if (method === "GET" && path === "/documents/management") {
    result = getDemoManagedDocuments();
  } else if (
    method === "GET" &&
    path === "/users/study-evaluations/my-status"
  ) {
    result = getDemoStudyEvaluation();
  } else if (method === "POST" && path === "/users/study-evaluations/request") {
    result = requestDemoStudyEvaluation(
      typeof body.notes === "string" ? body.notes : undefined,
    );
  } else if (method === "GET" && path === "/users/study-evaluations/pending") {
    result = getDemoPendingEvaluations();
  } else if (
    method === "GET" &&
    path === "/scientific-supervisors/me/workspace"
  ) {
    result = getDemoSupervisorWorkspace();
  } else if (
    method === "GET" &&
    path === "/scientific-supervisors/me/trainees"
  ) {
    result = getDemoTrainees();
  } else if (
    method === "GET" &&
    path === "/scientific-supervisors/me/reviews"
  ) {
    result = getDemoSupervisorReviews();
  } else if (
    method === "GET" &&
    path === "/scientific-supervisors/me/scenarios"
  ) {
    result = getDemoSupervisorScenarios();
  } else if (method === "GET" && path === "/reporting/supervisor-health") {
    result = demoSupervisorHealth();
  } else if (
    method === "GET" &&
    path === "/applicants/pending-supervisor-allocation"
  ) {
    result = demoAllocationQueue();
  } else if (
    method === "POST" &&
    /^\/applicants\/[^/]+\/assign-supervisor$/.test(path)
  ) {
    result = assignDemoSupervisor(
      path.split("/")[2]!,
      String(body.supervisorId ?? ""),
    );
  } else if (method === "GET" && path === "/applicants") {
    result = getDemoApplicants();
  } else if (method === "POST" && path === "/applicants") {
    result = createDemoApplicant(ApplicantIntakeSchema.parse(body));
  } else if (method === "GET" && path === "/reporting/provincial-coverage") {
    result = getDemoProvincialCoverage();
  } else if (method === "GET" && path === "/reporting/tracking-worklist") {
    result = getDemoTrackingWorklist();
  } else if (method === "GET" && path === "/reporting/executive-overdue-worklist") {
    result = getDemoTrackingWorklist(Date.now());
  } else if (method === "GET" && path === "/reporting/provincial-people") {
    result = getDemoProvincialPeople();
  } else if (method === "GET" && path === "/reporting/provincial-requests") {
    result = getDemoProvincialRequests();
  } else if (method === "GET" && /^\/reporting\/provincial-people\/[^/]+$/.test(path)) {
    result = getDemoProvincialPerson(decodeURIComponent(path.split("/").at(-1)!));
  } else if (method === "POST" && /^\/research-cases\/[^/]+\/rollback-stage$/.test(path)) {
    result = rollbackDemoResearchCase(decodeURIComponent(path.split("/")[2]!), body);
  } else if (method === "POST" && path === "/research-cases") {
    result = createDemoResearchCase(body);
  } else if (method === "GET" && path === "/research-cases") {
    result = getDemoResearchCases(query.get("researcherId"));
  } else if (method === "GET" && path === "/research-cases/directory") {
    result = getDemoResearchCases(null);
  } else if (method === "GET" && path === "/resource-bank") {
    result = getDemoResourceBankPage(
      query.get("q"),
      query.get("provinceId"),
      Number(query.get("page") || 1),
      Number(query.get("limit") || 12),
    );
  } else if (method === "GET" && path === "/organization/provinces") {
    result = IRAN_PROVINCES;
  } else if (method === "GET" && path === "/organization/scopes") {
    result = getDemoOrganizationScopes();
  } else if (method === "GET" && path === "/organization/provincial-manager") {
    result = getDemoProvincialManagerAssignment(query.get("userId") ?? "");
  } else if (method === "GET" && path === "/organization/provincial-managers/eligible") {
    result = getDemoEligibleProvincialManagers(query.get("userId") ?? "");
  } else if (method === "PUT" && path === "/organization/provincial-manager") {
    result = assignDemoProvincialManager(String(body.userId ?? ""), String(body.managerId ?? ""));
  } else if (method === "GET" && path === "/organization/user-grants") {
    result = [];
  } else if (method === "GET" && path === "/users") {
    result = getDemoDirectoryUsers(false);
  } else if (method === "GET" && path === "/users/managers") {
    result = getDemoDirectoryUsers(true);
  } else if (method === "GET" && path === "/users/support-tickets") {
    result = getDemoSupportTickets();
  } else if (method === "POST" && path === "/users/support-tickets") {
    result = createDemoSupportTicket(
      String(body.subject ?? ""),
      String(body.description ?? ""),
    );
  } else if (method === "GET" && path === "/conversations") {
    result = getDemoConversations();
  } else if (method === "GET" && path === "/conversations/contacts") {
    result = getDemoConversationContacts();
  } else if (method === "POST" && path === "/conversations") {
    result = createDemoConversation(
      String(body.participantId ?? ""),
      String(body.type ?? "DIRECT_SUPERVISOR_TRAINEE"),
    );
  } else if (method === "GET" && path === "/reporting/provincial-director") {
    result = getDemoProvincialMetrics(query.get("provinceId"));
  } else if (
    method === "GET" &&
    path === "/reporting/general-director-summary"
  ) {
    result = getDemoGeneralSummary();
  } else if (
    method === "GET" &&
    path === "/reporting/tracking-director-backlog"
  ) {
    result = getDemoTrackingBacklog();
  } else if (method === "GET" && path === "/reporting/workflow-metrics") {
    result = getDemoWorkflowMetrics();
  } else if (method === "GET" && path === "/audit-events") {
    result = getDemoAuditEvents(query.get("q"));
  } else if (method === "GET" && path === "/settings") {
    result = getDemoSettings();
  } else if (method === "GET" && path === "/archives/jobs") {
    result = getDemoArchiveJobs();
  } else if (method === "GET" && path === "/health") {
    result = getDemoHealth();
  } else {
    const docDetailMatch = path.match(/^\/documents\/([^/]+)$/);
    const readMatch = path.match(
      /^\/documents\/([^/]+)\/versions\/([^/]+)\/read$/,
    );
    const traineeProfileMatch = path.match(
      /^\/scientific-supervisors\/me\/trainees\/([^/]+)$/,
    );
    const activistPromotionMatch = path.match(/^\/users\/([^/]+)\/promote-activist$/);
    const decisionMatch = path.match(
      /^\/users\/study-evaluations\/([^/]+)\/decide$/,
    );
    const ticketResolveMatch = path.match(
      /^\/users\/support-tickets\/([^/]+)\/resolve$/,
    );
    const applicantDetailMatch = path.match(/^\/applicants\/([^/]+)$/);
    const applicantSubmitMatch = path.match(/^\/applicants\/([^/]+)\/submit$/);
    const applicantDecisionMatch = path.match(
      /^\/applicants\/([^/]+)\/decisions$/,
    );
    const applicantReopenMatch = path.match(/^\/applicants\/([^/]+)\/reopen$/);
    const resourceBankItemMatch = path.match(/^\/resource-bank\/([^/]+)$/);
    const caseDetailMatch = path.match(/^\/research-cases\/([^/]+)$/);
    const resourcesMatch = path.match(/^\/research-cases\/([^/]+)\/resources$/);
    const stageSubmissionsMatch = path.match(
      /^\/stages\/([^/]+)\/submissions$/,
    );
    const stageReviewMatch = path.match(/^\/submissions\/([^/]+)\/review$/);
    const caseScenariosMatch = path.match(
      /^\/research-cases\/([^/]+)\/scenarios$/,
    );
    const caseChangeReqsMatch = path.match(
      /^\/research-cases\/([^/]+)\/change-requests$/,
    );
    const convMessagesMatch = path.match(
      /^\/conversations\/([^/]+)\/messages$/,
    );
    const settingPutMatch = path.match(/^\/settings\/([^/]+)$/);

    if (method === "GET" && docDetailMatch) {
      result = getDemoPublishedDocument(docDetailMatch[1]!);
    } else if (method === "GET" && traineeProfileMatch) {
      result = getDemoSupervisorTraineeProfile(traineeProfileMatch[1]!);
    } else if (method === "GET" && applicantDetailMatch) {
      result = getDemoApplicant(applicantDetailMatch[1]!);
    } else if (method === "GET" && resourceBankItemMatch) {
      result = getDemoResourceBankItem(resourceBankItemMatch[1]!);
    } else if (method === "GET" && caseDetailMatch) {
      result = getDemoResearchCase(caseDetailMatch[1]!);
    } else if (method === "GET" && resourcesMatch) {
      result = getDemoCaseResources(resourcesMatch[1]!);
    } else if (method === "GET" && stageSubmissionsMatch) {
      result = getDemoStageSubmissions(stageSubmissionsMatch[1]!);
    } else if (method === "POST" && stageReviewMatch) {
      result = submitDemoStageReview(stageReviewMatch[1]!, body);
    } else if (method === "GET" && caseScenariosMatch) {
      result = getDemoCaseScenarios(caseScenariosMatch[1]!);
    } else if (method === "GET" && caseChangeReqsMatch) {
      result = getDemoCaseChangeRequests(caseChangeReqsMatch[1]!);
    } else if (method === "GET" && convMessagesMatch) {
      result = getDemoConversationMessages(convMessagesMatch[1]!);
    } else if (method === "POST" && convMessagesMatch) {
      const { content, attachmentId } = SendMessageDtoSchema.parse(body);
      if (attachmentId) await assertDemoChatAttachment(convMessagesMatch[1]!, attachmentId);
      result = sendDemoMessage(convMessagesMatch[1]!, content, attachmentId);
    } else if (method === "POST" && readMatch) {
      markDemoDocumentRead(readMatch[1]!, readMatch[2]!);
      result = {};
    } else if (method === "POST" && decisionMatch) {
      if (
        (body.decision !== "APPROVED" &&
          body.decision !== "REVISION_REQUIRED") ||
        typeof body.feedback !== "string" ||
        body.feedback.trim().length < 5
      ) {
        throw new Error("تصمیم ارزیابی نمونه معتبر نیست.");
      }
      decideDemoEvaluation(
        decisionMatch[1]!,
        body.decision,
        body.feedback.trim(),
        EvaluateStudyDtoSchema.parse(body).score,
      );
      result = {};
    } else if (method === "POST" && ticketResolveMatch) {
      const status = body.status === "CLOSED" ? "CLOSED" : "RESOLVED";
      result = resolveDemoSupportTicket(
        ticketResolveMatch[1]!,
        status,
        String(body.response ?? ""),
      );
    } else if (method === "POST" && activistPromotionMatch) {
      result = promoteDemoUserToActivist(decodeURIComponent(activistPromotionMatch[1]!));
    } else if (method === "POST" && applicantSubmitMatch) {
      updateDemoApplicantStatus(applicantSubmitMatch[1]!, "IN_REVIEW");
      result = {};
    } else if (method === "POST" && applicantDecisionMatch) {
      const { decision, studyDocumentIds, reason } = ReviewApplicantDecisionDtoSchema.parse(body);
      if (decision === "APPROVED" && (!studyDocumentIds?.length ||
        studyDocumentIds.some((id) => !getDemoPublishedDocuments().some((document) => document.id === id)))) {
        throw new Error("حداقل یک سند منتشرشده برای مطالعه انتخاب کنید.");
      }
      updateDemoApplicantStatus(
        applicantDecisionMatch[1]!,
        decision,
        reason,
        studyDocumentIds,
      );
      result = {};
    } else if (method === "POST" && applicantReopenMatch) {
      updateDemoApplicantStatus(applicantReopenMatch[1]!, "REOPEN_REQUESTED");
      result = {};
    } else if (method === "PUT" && settingPutMatch) {
      result = updateDemoSetting(
        decodeURIComponent(settingPutMatch[1]!),
        String(body.value ?? ""),
        typeof body.description === "string" ? body.description : undefined,
      );
    } else {
      throw new Error("این عملیات در نسخه نمایشی بدون API فعال نیست.");
    }
  }

  return result as T;
}

export async function downloadDemo(
  endpoint: string,
  filename: string,
): Promise<void> {
  const path = pathname(endpoint);
  const sample = path.match(/^\/stages\/([^/]+)\/submissions\/([^/]+)\/sample-download$/);
  const scenario = path.match(/^\/scenarios\/([^/]+)\/file$/);
  const bankReport = path.match(/^\/resource-bank\/([^/]+)\/report$/);
  const sourceFile = path.match(/^\/files\/([^/]+)\/download$/);
  if (bankReport) {
    const item = getDemoResourceBankItem(bankReport[1]!);
    const resource = (readDemoState().sourceResources ?? DEMO_CASE_RESOURCES).find(({ id }) => id === item.id);
    const fileId = resource?.interview?.latestReport?.storedObjectId;
    if (!item.canDownloadReport || !fileId) throw new Error("دریافت گزارش در محدوده دسترسی نیست.");
    return downloadDemo(`/files/${fileId}/download`, filename);
  }
  const chatAttachment = path.match(/^\/conversations\/([^/]+)\/messages\/([^/]+)\/attachment$/);
  let file: Blob;
  if (chatAttachment) {
    const attachment = await downloadDemoChatAttachment(chatAttachment[1]!, chatAttachment[2]!);
    file = attachment.file;
    filename = attachment.name;
  } else if (scenario) {
    const version = new URLSearchParams(endpoint.split("?")[1]).get("version");
    file = await getDemoScenarioAttachment(scenario[1]!, version === null ? undefined : Number(version));
  } else if (sourceFile) {
    const state = readDemoState();
    const id = sourceFile[1];
    const resource = (state.sourceResources ?? DEMO_CASE_RESOURCES).find((item) =>
      item.interview?.latestReport?.storedObjectId === id ||
      state.sourceReportHistory?.[item.id]?.some((report) => report.storedObjectId === id));
    const stageAttachment = Object.entries(state.stageReports ?? []).flatMap(([stageId, reports]) =>
      (reports ?? []).flatMap((report) => (report.decisions ?? []).filter(({ feedbackFileId }) => feedbackFileId === id)
        .map(() => ({ stageId, report }))),
    )[0];
    const scenarioCase = state.caseScenarios?.find((item) =>
      item.decisions.some(({ feedbackFileId }) => feedbackFileId === id));
    let response: Response | undefined;
    if (resource) {
      getDemoResearchCase(resource.researchCaseId);
      const sampleReport = DEMO_CASE_RESOURCES.find(({ id: resourceId }) => resourceId === resource.id)?.interview?.latestReport;
      response = sampleReport?.storedObjectId === id
        ? await fetch("/demo-documents/sample-interview-report.pdf")
        : await (await caches.open("tstaff-demo-source-reports")).match(`/demo-source-files/${id}`);
    } else if (stageAttachment || scenarioCase) {
      const caseId = scenarioCase?.researchCaseId ?? state.researchCases.find((item) =>
        item.stages.some(({ id: stageId }) => stageId === stageAttachment?.stageId))?.id;
      if (!caseId) throw new Error("پرونده پیوست بازخورد پیدا نشد.");
      getDemoResearchCase(caseId);
      response = await (await caches.open("tstaff-demo-stage-feedback")).match(`/demo-stage-feedback-files/${id}`);
    } else {
      throw new Error("فایل گزارش یافت نشد.");
    }
    if (!response) throw new Error("فایل گزارش در دسترس نیست.");
    file = await response.blob();
  } else if (sample) {
    const item = getDemoStageSubmissions(sample[1]!).find(({ id }) => id === sample[2]);
    if (!item) throw new Error("متن نمونه پیدا نشد.");
    const response = "fileName" in item
      ? await (await caches.open("tstaff-demo-stage-reports")).match(`/demo-stage-files/${item.id}`)
      : await fetch(`/demo-documents/${encodeURIComponent(item.id)}.docx`, { credentials: "omit" });
    if (!response?.ok) throw new Error("فایل پیوست در دسترس نیست.");
    file = await response.blob();
  } else {
    const match = path.match(/^\/documents\/([^/]+)\/download$/);
    if (!match) throw new Error("این فایل در نسخه نمایشی در دسترس نیست.");
    const assetPath = getDemoAssetPath(match[1]!);
    if (!assetPath) throw new Error("فایل نمونه پیدا نشد.");
    const response = await fetch(assetPath, { credentials: "omit" });
    if (!response.ok) throw new Error("فایل نمونه در دسترس نیست.");
    file = await response.blob();
  }
  const objectUrl = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = file.type === "application/pdf" && !filename.toLowerCase().endsWith(".pdf") ? filename + ".pdf" : filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}
