import {
  IRAN_PROVINCES,
  type ResourceBankItem,
  type ResourceBankPage,
} from "@tstaff/contracts";
import {
  DEMO_AUDIT_EVENTS,
  DEMO_CASE_RESOURCES,
  DEMO_CONTACTS,
  DEMO_DIRECTORY_USERS,
} from "./demo-seed.js";
import {
  readDemoState,
  requireDemoSession,
  getDemoResearchCase,
  addDemoNotification,
  updateDemoState,
} from "./demo-store.js";
import { canDemoUsersChat } from "./demo-provincial.js";

export function getDemoResourceBankPage(
  q: string | null,
  provinceId: string | null,
  page: number,
  limit: number,
): ResourceBankPage {
  const state = readDemoState();
  const user = requireDemoSession(state);
  if (!["TRACKING_DIRECTOR", "EXECUTIVE_DIRECTOR", "PROVINCIAL_DIRECTOR"].includes(user.role)) {
    throw new Error("دسترسی به بانک منابع مجاز نیست.");
  }
  const activeScopes = state.scopes
    .filter((s) => s.managerId === user.id && !s.revokedAt)
    .map((s) => s.provinceId);
  const needle = (q ?? "").trim().toLowerCase();
  const sources = state.sourceResources ?? DEMO_CASE_RESOURCES;
  const bankById = new Map(state.resourceBank.map((item) => [item.id, item]));
  for (const source of sources) {
    const original = bankById.get(source.id);
    bankById.set(source.id, {
      id: source.id, fullName: source.title, age: source.personAge ?? null, position: source.position ?? null,
      specialty: source.specialty ?? null, description: source.description ?? null, contactInfo: source.contactInfo ?? null,
      qualitativeNotes: source.qualitativeNotes ?? null,
      provinceId: source.provinceId ?? null, province: source.province ?? null, county: source.county ?? null,
      organization: source.organization ? {
        name: source.organization.name, educationLevel: source.organization.educationLevel ?? null,
        organizationType: source.organization.organizationType ?? null, description: source.organization.description ?? null,
      } : null,
      referrals: original?.referrals ?? [],
      createdAt: source.createdAt ?? original?.createdAt ?? "",
    });
  }
  const visible = [...bankById.values()].filter((item) => {
    const scopeAllowed =
      ["TRACKING_DIRECTOR", "EXECUTIVE_DIRECTOR"].includes(user.role) ||
      (item.provinceId && activeScopes.includes(item.provinceId)) ||
      item.referrals.some(
        (r) => r.recipientId === user.id && r.status !== "REVOKED",
      );
    if (!scopeAllowed) return false;
    if (provinceId && item.provinceId !== provinceId) return false;
    if (!needle) return true;
    return `${item.fullName} ${item.position ?? ""} ${item.specialty ?? ""} ${item.province ?? ""} ${item.county ?? ""} ${item.organization?.name ?? ""}`
      .toLowerCase()
      .includes(needle);
  });
  const start = (page - 1) * limit;
  return {
    items: visible.slice(start, start + limit).map((item) => {
      const source = sources.find(({ id }) => id === item.id);
      if (!source?.interview?.latestReport?.storedObjectId) return item;
      try {
        getDemoResearchCase(source.researchCaseId);
        return { ...item, canDownloadReport: true };
      } catch {
        return item;
      }
    }),
    total: visible.length,
    page,
    limit,
  };
}

export function getDemoResourceBankItem(id: string): ResourceBankItem {
  const page = getDemoResourceBankPage(null, null, 1, 100);
  const found = page.items.find((item) => item.id === id);
  if (!found) throw new Error("منبع مورد نظر در محدوده دسترسی یافت نشد.");
  return found;
}

export function getDemoOrganizationScopes() {
  const state = readDemoState();
  const user = requireDemoSession(state);
  if (["TRACKING_DIRECTOR", "EXECUTIVE_DIRECTOR"].includes(user.role))
    return state.scopes.filter((s) => !s.revokedAt);
  return state.scopes.filter((s) => s.managerId === user.id && !s.revokedAt);
}

export function getDemoDirectoryUsers(managersOnly = false) {
  const state = readDemoState();
  requireDemoSession(state);
  const list = state.users.map((u) => {
    const seeded = DEMO_DIRECTORY_USERS.find((d) => d.id === u.id);
    return {
      id: u.id,
      fullName: u.fullName,
      phoneNumber: u.phoneNumber,
      stage: u.stage,
      role: u.role,
      roles: u.roles ?? [u.role],
      isActive: !u.isSuspended,
      provinceId: u.provinceId ?? null,
      createdAt: seeded?.createdAt ?? "2026-11-01T09:00:00.000Z",
    };
  });
  return managersOnly
    ? list.filter((u) => !["APPRENTICE", "INTERN"].includes(u.role))
    : list;
}

export function getDemoSupportTickets() {
  const state = readDemoState();
  requireDemoSession(state);
  return state.supportTickets.map((t) => ({ ...t }));
}

export function createDemoSupportTicket(subject: string, description: string) {
  return updateDemoState((state) => {
    const user = requireDemoSession(state);
    const now = new Date().toISOString();
    const ticket = {
      id:
        globalThis.crypto?.randomUUID?.() ??
        `71000000-0000-4000-8000-${Date.now().toString(16).padStart(12, "0").slice(-12)}`,
      userId: user.id,
      subject,
      description,
      status: "OPEN" as const,
      createdAt: now,
      updatedAt: now,
      userFullName: user.fullName,
      userPhone: user.phoneNumber,
    };
    const next = state.users.filter((item) => item.role === "SUPPORT_DIRECTOR" && item.id !== user.id)
      .reduce((current, manager) => addDemoNotification(current, manager.id, "SUPPORT_TICKET_CREATED",
        "درخواست پشتیبانی جدید", "یک درخواست تازه در کارتابل پشتیبانی ثبت شد."),
      { ...state, supportTickets: [ticket, ...state.supportTickets] });
    return {
      state: next,
      result: ticket,
    };
  });
}

export function resolveDemoSupportTicket(
  id: string,
  status: "RESOLVED" | "CLOSED",
  response: string,
) {
  return updateDemoState((state) => {
    requireDemoSession(state);
    const now = new Date().toISOString();
    const tickets = state.supportTickets.map((t) =>
      t.id === id ? { ...t, status, response, updatedAt: now } : t,
    );
    const ticket = tickets.find((item) => item.id === id);
    const next = { ...state, supportTickets: tickets };
    return { state: ticket ? addDemoNotification(next, ticket.userId, "SUPPORT_TICKET_UPDATED",
      "به‌روزرسانی درخواست پشتیبانی", "نتیجهٔ درخواست خود را در بخش پشتیبانی ببینید.") : next, result: {} };
  });
}

export function getDemoConversations() {
  const state = readDemoState();
  const me = requireDemoSession(state);
  return state.conversations
    .flatMap((c) => {
      if (!c.participantIds.includes(me.id)) return [];
      const otherId = c.participantIds.find((pid) => pid !== me.id);
      const other = state.users.find((u) => u.id === otherId);
      if (!other || !canDemoUsersChat(state, me, other)) return [];
      const msgs = state.messages.filter((m) => m.conversationId === c.id);
      return [{
        id: c.id,
        type: c.type,
        researchCaseId: c.researchCaseId ?? null,
        updatedAt: c.updatedAt,
        otherParticipant: {
          id: other.id,
          fullName: other.fullName,
          phoneNumber: other.phoneNumber,
          role: other.role,
          stage: other.stage,
        },
        lastMessage: msgs.at(-1) ?? null,
      }];
    }).sort((first, second) => second.updatedAt.localeCompare(first.updatedAt));
}

export function getDemoConversationContacts() {
  const state = readDemoState();
  const me = requireDemoSession(state);
  return state.users
    .filter((user) => canDemoUsersChat(state, me, user)
      && (me.role === "APPRENTICE" || me.role === "INTERN" || user.role === "SUPPORT_DIRECTOR" || me.role === "PROVINCIAL_DIRECTOR" || user.role === "PROVINCIAL_DIRECTOR"
        || (me.role === "EXECUTIVE_DIRECTOR" && user.role === "TRACKING_DIRECTOR")
        || (me.role === "TRACKING_DIRECTOR" && user.role === "EXECUTIVE_DIRECTOR")
        || DEMO_CONTACTS.some(({ id }) => id === user.id)))
    .map(({ id, fullName, phoneNumber, role, stage }) => ({ id, fullName, phoneNumber, role, stage }));
}

export function getDemoProvincialManagerAssignment(userId: string) {
  const state = readDemoState();
  const current = requireDemoSession(state);
  if (!["TRACKING_DIRECTOR", "EXECUTIVE_DIRECTOR"].includes(current.role)) throw new Error("تغییر انتساب فقط برای مدیر پیگیری مجاز است.");
  const trainee = state.users.find(({ id, role }) => id === userId && (role === "APPRENTICE" || role === "INTERN"));
  if (!trainee) throw new Error("کارآموز یا کارورز پیدا نشد.");
  const assignment = state.provincialManagerAssignments[userId];
  const manager = assignment && state.users.find(({ id }) => id === assignment.managerId);
  if (!assignment || !manager) return null;
  return {
    userId,
    managerId: manager.id,
    managerName: manager.fullName,
    phoneNumber: manager.phoneNumber,
    assignedById: assignment.assignedById,
    assignedAt: assignment.assignedAt,
  };
}

export function getDemoEligibleProvincialManagers(userId: string) {
  const state = readDemoState();
  const current = requireDemoSession(state);
  if (!["TRACKING_DIRECTOR", "EXECUTIVE_DIRECTOR"].includes(current.role)) throw new Error("تغییر انتساب فقط برای مدیر پیگیری مجاز است.");
  const trainee = state.users.find(({ id, role }) => id === userId && (role === "APPRENTICE" || role === "INTERN"));
  if (!trainee?.provinceId) throw new Error("استان کاربر مشخص نیست.");
  const scopedIds = new Set(state.scopes.filter(({ provinceId, revokedAt }) => provinceId === trainee.provinceId && !revokedAt).map(({ managerId }) => managerId));
  return state.users
    .filter(({ id, role, isSuspended }) => role === "PROVINCIAL_DIRECTOR" && !isSuspended && scopedIds.has(id))
    .map(({ id, fullName, phoneNumber }) => ({ id, fullName, phoneNumber }));
}

export function assignDemoProvincialManager(userId: string, managerId: string) {
  return updateDemoState((state) => {
    const actor = requireDemoSession(state);
    if (!["TRACKING_DIRECTOR", "EXECUTIVE_DIRECTOR"].includes(actor.role)) throw new Error("تغییر انتساب فقط برای مدیر پیگیری مجاز است.");
    const trainee = state.users.find(({ id, role }) => id === userId && (role === "APPRENTICE" || role === "INTERN"));
    const eligible = trainee && getEligibleProvincialManagersFromState(state, trainee.provinceId);
    if (!trainee || !eligible?.some(({ id }) => id === managerId)) throw new Error("مدیر استانی برای استان کاربر مجاز نیست.");
    const assignment = { managerId, assignedById: actor.id, assignedAt: new Date().toISOString() };
    return {
      state: { ...state, provincialManagerAssignments: { ...state.provincialManagerAssignments, [userId]: assignment } },
      result: { status: "ASSIGNED", userId, managerId },
    };
  });
}

function getEligibleProvincialManagersFromState(state: ReturnType<typeof readDemoState>, provinceId?: string | null) {
  if (!provinceId) return [];
  const scopedIds = new Set(state.scopes.filter(({ provinceId: id, revokedAt }) => id === provinceId && !revokedAt).map(({ managerId }) => managerId));
  return state.users.filter(({ id, role, isSuspended }) => role === "PROVINCIAL_DIRECTOR" && !isSuspended && scopedIds.has(id));
}

export function createDemoConversation(participantId: string, type: string) {
  return updateDemoState((state) => {
    const me = requireDemoSession(state);
    const peer = state.users.find(({ id }) => id === participantId);
    if (!peer || !canDemoUsersChat(state, me, peer)) throw new Error("این مخاطب در دسترس نیست.");
    const existing = state.conversations.find(
      (c) =>
        c.participantIds.includes(me.id) &&
        c.participantIds.includes(participantId),
    );
    if (existing) return { state, result: existing };
    const created = {
      id:
        globalThis.crypto?.randomUUID?.() ??
        `72000000-0000-4000-8000-${Date.now().toString(16).padStart(12, "0").slice(-12)}`,
      type,
      researchCaseId: null,
      updatedAt: new Date().toISOString(),
      participantIds: [me.id, participantId],
    };
    return {
      state: { ...state, conversations: [created, ...state.conversations] },
      result: created,
    };
  });
}

export function getDemoConversationMessages(conversationId: string) {
  const state = readDemoState();
  const me = requireDemoSession(state);
  const conv = state.conversations.find(
    (c) => c.id === conversationId && c.participantIds.includes(me.id),
  );
  const otherId = conv?.participantIds.find((id) => id !== me.id);
  const peer = state.users.find(({ id }) => id === otherId);
  if (!peer || !canDemoUsersChat(state, me, peer)) throw new Error("گفت‌وگو در دسترس نیست.");
  return state.messages.filter((m) => m.conversationId === conversationId).slice(-100);
}

export function sendDemoMessage(conversationId: string, content: string, attachmentId?: string) {
  return updateDemoState((state) => {
    const me = requireDemoSession(state);
    const conversation = state.conversations.find((c) => c.id === conversationId && c.participantIds.includes(me.id));
    const otherId = conversation?.participantIds.find((id) => id !== me.id);
    const peer = state.users.find(({ id }) => id === otherId);
    if (!peer || !canDemoUsersChat(state, me, peer)) throw new Error("گفت‌وگو در دسترس نیست.");
    const now = new Date().toISOString();
    const message = {
      id:
        globalThis.crypto?.randomUUID?.() ??
        `73000000-0000-4000-8000-${Date.now().toString(16).padStart(12, "0").slice(-12)}`,
      conversationId,
      senderId: me.id,
      content,
      attachmentId: attachmentId ?? null,
      createdAt: now,
    };
    const conversations = state.conversations.map((c) =>
      c.id === conversationId ? { ...c, updatedAt: now } : c,
    );
    return {
      state: addDemoNotification({ ...state, conversations, messages: [...state.messages, message] },
        peer.id, "PRIVATE_MESSAGE", "پیام خصوصی جدید", "در بخش گفت‌وگوها پیام تازه‌ای دارید."),
      result: message,
    };
  });
}

export function getDemoProvincialMetrics(provinceId?: string | null) {
  const state = readDemoState();
  requireDemoSession(state);
  const apps = provinceId
    ? state.applicants.filter((a) => a.provinceId === provinceId)
    : state.applicants;
  const users = provinceId
    ? state.users.filter((u) => u.provinceId === provinceId)
    : state.users;
  return {
    ...(provinceId ? { provinceId } : {}),
    totalApplicants: apps.length,
    applicantsByStatus: Object.fromEntries(
      ["PENDING", "IN_REVIEW", "APPROVED_PENDING_ASSIGNMENT", "APPROVED", "REJECTED", "REOPEN_REQUESTED"].map(
        (status) => [
          status,
          apps.filter((applicant) => applicant.status === status).length,
        ],
      ),
    ),
    pendingSupervisorAllocation: apps.filter(
      (applicant) =>
        applicant.status === "APPROVED_PENDING_ASSIGNMENT" && !applicant.initialSupervisorId,
    ).length,
    approvedApplicants: apps.filter((a) => a.status === "APPROVED").length,
    totalApprentices: users.filter((u) => u.role === "APPRENTICE").length,
    totalInterns: users.filter((u) => u.role === "INTERN").length,
    activeResearchCases: state.researchCases.length,
  };
}

export function getDemoGeneralSummary() {
  const state = readDemoState();
  requireDemoSession(state);
  return {
    totalUsers: state.users.length,
    totalApplicants: state.applicants.length,
    totalResearchCases: state.researchCases.length,
    casesByStage: {
      SOURCES: 0,
      EXPLANATION: 0,
      PRESCRIPTION: 0,
      SCENARIO: state.researchCases.length,
    },
    completedScenariosCount: 0,
    activeSupervisorsCount: state.users.filter(
      (u) => u.role === "SCIENTIFIC_SUPERVISOR" && !u.isSuspended,
    ).length,
  };
}

export function getDemoTrackingBacklog() {
  const state = readDemoState();
  requireDemoSession(state);
  return {
    delayedCasesCount: 0,
    reviewRequiredCasesCount: 0,
    unassignedCasesCount: 0,
    backlogItems: [],
  };
}

export function getDemoWorkflowMetrics() {
  requireDemoSession(readDemoState());
  return {
    rollbackFrequencyByStage: {
      SOURCES: 0,
      EXPLANATION: 0,
      PRESCRIPTION: 0,
      SCENARIO: 0,
    },
  };
}

export function getDemoAuditEvents(q?: string | null) {
  requireDemoSession(readDemoState());
  const needle = (q ?? "").trim().toLowerCase();
  return DEMO_AUDIT_EVENTS.filter(
    (e) =>
      !needle ||
      `${e.action} ${e.aggregateType} ${e.aggregateId}`
        .toLowerCase()
        .includes(needle),
  );
}

export function getDemoSettings() {
  return readDemoState().settings.map((s) => ({ ...s }));
}

export function updateDemoSetting(
  key: string,
  value: string,
  description?: string,
) {
  return updateDemoState((state) => {
    requireDemoSession(state);
    const now = new Date().toISOString();
    const exists = state.settings.some((s) => s.key === key);
    const settings = exists
      ? state.settings.map((s) =>
          s.key === key
            ? {
                ...s,
                value,
                ...(description ? { description } : {}),
                updatedAt: now,
              }
            : s,
        )
      : [
          ...state.settings,
          { key, value, description: description ?? null, updatedAt: now },
        ];
    return { state: { ...state, settings }, result: {} };
  });
}

export function getDemoArchiveJobs() {
  return readDemoState().archiveJobs.map((j) => ({ ...j }));
}

function allocationState() {
  const state = readDemoState();
  const actor = requireDemoSession(state);
  if (!["TRACKING_DIRECTOR", "SYSTEM_ADMIN", "EXECUTIVE_DIRECTOR"].includes(actor.role))
    throw new Error("دسترسی به انتساب مجاز نیست.");
  return state;
}

export function demoAllocationQueue() {
  return allocationState()
    .applicants.filter((a) => a.status === "APPROVED_PENDING_ASSIGNMENT" && !a.initialSupervisorId)
    .map((a) => ({
      ...a,
      waitingDays: a.createdAt
        ? Math.max(
            0,
            Math.floor((Date.now() - Date.parse(a.createdAt)) / 86400000),
          )
        : 0,
    }));
}

export function assignDemoSupervisor(id: string, supervisorId: string) {
  const state = allocationState();
  if (
    !demoAllocationQueue().some((a) => a.id === id) ||
    !state.users.some(
      (u) =>
        u.id === supervisorId &&
        !u.isSuspended &&
        (u.roles ?? [u.role]).includes("SCIENTIFIC_SUPERVISOR"),
    )
  )
    throw new Error("این تخصیص امکان‌پذیر نیست.");
  return updateDemoState((current) => {
    const applicant = current.applicants.find((item) => item.id === id && item.status === "APPROVED_PENDING_ASSIGNMENT");
    if (!applicant || current.users.some((user) => user.phoneNumber === applicant.phoneNumber)) {
      throw new Error("این پرونده برای ساخت حساب در دسترس نیست.");
    }
    const now = new Date().toISOString();
    const user = {
      id: crypto.randomUUID(), phoneNumber: applicant.phoneNumber, fullName: applicant.fullName,
      role: "APPRENTICE" as const, roles: ["APPRENTICE" as const], stage: "APPRENTICE" as const,
      isSuspended: false, provinceId: applicant.provinceId, createdAt: now,
    };
    const assigned = { ...applicant, status: "APPROVED" as const, initialSupervisorId: supervisorId, updatedAt: now };
    const managerId = current.users.find((item) => item.id === applicant.createdById && item.role === "PROVINCIAL_DIRECTOR")?.id;
    return {
      state: {
        ...current, users: [...current.users, user],
        applicants: current.applicants.map((item) => item.id === id ? assigned : item),
        studyDocumentIdsByUser: { ...current.studyDocumentIdsByUser, [user.id]: applicant.studyDocumentIds ?? [] },
        provincialManagerAssignments: managerId ? {
          ...current.provincialManagerAssignments,
          [user.id]: { managerId, assignedById: managerId, assignedAt: now },
        } : current.provincialManagerAssignments,
      },
      result: assigned,
    };
  });
}

export function demoSupervisorHealth() {
  const state = allocationState();
  const issues: import("@tstaff/contracts").SupervisorHealthIssue[] = [];
  for (const c of state.researchCases) {
    const assigned = c.supervisors ?? [];
    const main = assigned.filter(
      (s) => s.role === "MAIN_SUPERVISOR" && s.isActive,
    );
    if (!c.researcherId)
      issues.push({
        type: "CASE_OWNER_MISSING",
        entityId: c.id,
        caseCode: c.code,
      });
    if (!main.length || main.length > 1)
      issues.push({
        type: main.length
          ? "CASE_MULTIPLE_MAIN_SUPERVISORS"
          : "CASE_SUPERVISOR_MISSING",
        entityId: c.id,
        caseCode: c.code,
      });
    if (assigned.some((s) => String(s.role) === "COLLABORATOR_SUPERVISOR"))
      issues.push({
        type: "LEGACY_COLLABORATOR_ASSIGNMENT",
        entityId: c.id,
        caseCode: c.code,
      });
    if (
      main.some(
        (s) =>
          !state.users.some(
            (u) =>
              u.id === s.userId &&
              !u.isSuspended &&
              (u.roles ?? [u.role]).includes("SCIENTIFIC_SUPERVISOR"),
          ),
      ) &&
      c.researcherId
    )
      issues.push({
        type: "SUPERVISOR_INACTIVE_OR_ROLE_REMOVED",
        entityId: c.researcherId,
      });
  }
  return {
    issues,
    inactiveSupervisorAssignmentsCount: issues.filter(
      (i) => i.type === "SUPERVISOR_INACTIVE_OR_ROLE_REMOVED",
    ).length,
    revokedSupervisorAssignmentsCount: 0,
    legacyCollaboratorAssignmentsCount: issues.filter(
      (i) => i.type === "LEGACY_COLLABORATOR_ASSIGNMENT",
    ).length,
    caseSupervisorMismatchCount: issues.filter((i) =>
      i.type.startsWith("CASE_"),
    ).length,
  };
}
export function getDemoHealth() {
  return {
    status: "ok",
    timestamp: new Date().toISOString(),
    uptime: 1200,
    version: "0.1.0-demo",
    database: "connected",
  };
}

export { IRAN_PROVINCES };
