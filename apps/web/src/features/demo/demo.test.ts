import { describe, it, expect, beforeEach } from "vitest";
import { IRAN_PROVINCES, type ConversationContactDto, type ProvincialCoverage, type ResourceBankPage, type SupervisorWorkspaceUser } from "@tstaff/contracts";
import { requestDemo } from "./demo-api.js";
import { DEMO_PERSONAS, DEMO_RESEARCH_CASES } from "./demo-seed.js";
import { updateDemoState } from "./demo-store.js";

function installMemoryStorage() {
  const store = new Map<string, string>();
  (globalThis as Record<string, unknown>).window = {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => { store.set(k, v); },
      removeItem: (k: string) => { store.delete(k); },
    },
  };
}

describe("Demo Mode Store & Contract Parity", () => {
  beforeEach(() => {
    installMemoryStorage();
  });

  it("persists activist access for a researcher without replacing their researcher role", async () => {
    const login = (personaId: string) => requestDemo("/demo/login", {
      method: "POST",
      body: JSON.stringify({ personaId }),
    });
    const user = DEMO_PERSONAS.find(({ id }) => id === "intern-active")!.user;
    const promote = () => requestDemo(`/users/${user.id}/promote-activist`, { method: "POST" });

    await login("intern-active");
    await expect(promote()).rejects.toThrow();
    await login("tracking-director");
    await expect(promote()).resolves.toMatchObject({ role: "INTERN", roles: ["INTERN", "ACTIVIST"] });
    await expect(requestDemo(`/scientific-supervisors/me/trainees/${user.id}`)).resolves.toMatchObject({ isActivist: true });
    await expect(promote()).rejects.toThrow();
    await expect(login("intern-active")).resolves.toMatchObject({
      user: { role: "INTERN", roles: ["INTERN", "ACTIVIST"] },
    });
  });

  it("allows executive and tracking directors to use the management library and contact each other (FR-024, FR-048, AT-10, AT-35)", async () => {
    const login = (personaId: string) => requestDemo("/demo/login", {
      method: "POST", body: JSON.stringify({ personaId }),
    });
    for (const [persona, peerRole] of [
      ["executive-director", "TRACKING_DIRECTOR"],
      ["tracking-director", "EXECUTIVE_DIRECTOR"],
    ]) {
      await login(persona!);
      expect(await requestDemo("/documents/management")).toEqual(expect.any(Array));
      const contacts = await requestDemo<ConversationContactDto[]>("/conversations/contacts");
      const peer = contacts.find(({ role }) => role === peerRole);
      expect(peer).toBeDefined();
      await expect(requestDemo("/conversations", {
        method: "POST", body: JSON.stringify({ participantId: peer!.id }),
      })).resolves.toMatchObject({ participantIds: expect.arrayContaining([peer!.id]) });
    }
    await login("provincial-director");
    await expect(requestDemo("/documents/management")).rejects.toThrow();
  });

  it("counts a source review submitted from a legacy Sara case in the scientific queue (FR-027, FR-045, AT-24, AT-39)", async () => {
    const login = (personaId: string) => requestDemo("/demo/login", {
      method: "POST", body: JSON.stringify({ personaId }),
    });
    const caseId = "80000000-0000-4000-8000-000000000004";
    await login("intern-active");
    updateDemoState((state) => ({
      state: {
        ...state,
        researchCases: state.researchCases.map((item) => item.id === caseId ? {
          ...item, supervisors: undefined, status: "SOURCES_STAGE",
          stages: item.stages.map((stage) => stage.stageType === "SOURCES" ? { ...stage, status: "IN_PROGRESS" } : stage),
        } : item),
        sourceResources: [{
          id: "resource", researchCaseId: caseId, type: "INDIVIDUAL", title: "منبع نمونه",
          interview: { id: "interview", resourceId: "resource", intervieweeName: "فرد نمونه",
            conductedAt: "2026-11-07T10:00:00Z", hasReport: true },
        }],
      },
      result: undefined,
    }));
    await requestDemo(`/research-cases/${caseId}/resources/complete`, {
      method: "POST", body: JSON.stringify({ expectedVersion: 1 }),
    });
    await login("scientific-supervisor");
    const workspace = await requestDemo<{ users: SupervisorWorkspaceUser[] }>("/scientific-supervisors/me/workspace");
    expect(workspace.users.find(({ fullName }) => fullName === "سارا کریمی")?.pendingCount).toBe(2);
    const queue = await requestDemo<Array<{ caseId: string }>>("/scientific-supervisors/me/reviews");
    expect(queue).toContainEqual(expect.objectContaining({ caseId }));
  });

  it("lets the assigned supervisor approve sources or request corrections with feedback (AT-29)", async () => {
    const login = (personaId: string) => requestDemo("/demo/login", {
      method: "POST", body: JSON.stringify({ personaId }),
    });
    const caseId = "80000000-0000-4000-8000-000000000004";
    await login("scientific-supervisor");
    updateDemoState((state) => ({
      state: {
        ...state,
        researchCases: state.researchCases.map((item) => item.id === caseId ? {
          ...item,
          status: "SOURCES_STAGE",
          version: 9,
          stages: item.stages.map((stage) => stage.stageType === "SOURCES" ? { ...stage, status: "SUBMITTED" } : stage),
        } : item),
      },
      result: undefined,
    }));

    await requestDemo(`/research-cases/${caseId}/stages/SOURCES/review`, {
      method: "POST",
      body: JSON.stringify({ decision: "REVISION_REQUESTED", notes: "گزارش مصاحبه را بازبینی کنید.", expectedVersion: 9 }),
    });

    const research = await requestDemo<{ canReview: boolean; stages: Array<{ stageType: string; status: string }> }>(`/research-cases/${caseId}`);
    expect(research.canReview).toBe(true);
    expect(research.stages.find(({ stageType }) => stageType === "SOURCES")?.status).toBe("REVISION_REQUESTED");
    const cases = await requestDemo<Array<{ id: string; canReview?: boolean }>>(`/research-cases?researcherId=20000000-0000-4000-8000-000000000003`);
    expect(cases.find(({ id }) => id === caseId)?.canReview).toBe(true);
    const history = await requestDemo<Array<{ decision?: string; notes?: string }>>(`/research-cases/${caseId}/sources-history`);
    expect(history[0]).toMatchObject({ decision: "REVISION_REQUESTED", notes: "گزارش مصاحبه را بازبینی کنید." });
  });

  it("records assigned supervisor feedback and an attachment on a stage submission (FR-016, FR-019, AT-29)", async () => {
    const login = (personaId: string) => requestDemo("/demo/login", {
      method: "POST", body: JSON.stringify({ personaId }),
    });
    const caseId = "80000000-0000-4000-8000-000000000004";
    const submissionId = "submission-for-stage-review";
    const currentCase = DEMO_RESEARCH_CASES.find(({ id }) => id === caseId)!;
    const stage = currentCase.stages.find(({ stageType }) => stageType === "EXPLANATION")!;
    await login("scientific-supervisor");
    updateDemoState((state) => ({
      state: {
        ...state,
        researchCases: state.researchCases.map((item) => item.id === caseId ? {
          ...item,
          version: 3,
          status: "EXPLANATION_STAGE",
          stages: item.stages.map((current) => current.id === stage.id ? { ...current, status: "SUBMITTED" } : current),
        } : item),
        stageReports: {
          ...state.stageReports,
          [stage.id]: [{ id: submissionId, version: 2, content: "گزارش مرحله برای بررسی ارسال شد.", status: "SUBMITTED", submittedAt: "2026-12-01T10:00:00.000Z", fileName: "report.docx" }],
        },
      },
      result: undefined,
    }));

    await login("intern-active");
    await expect(requestDemo(`/submissions/${submissionId}/review`, {
      method: "POST",
      body: JSON.stringify({
        decision: "CHANGES_REQUESTED",
        reason: "این اقدام باید برای کارورز مسدود باشد.",
        expectedVersion: 2,
        caseVersion: 3,
        idempotencyKey: "blocked-review-request-123",
      }),
    })).rejects.toThrow("ثبت بازخورد برای این حساب مجاز نیست.");
    await login("scientific-supervisor");

    await requestDemo(`/submissions/${submissionId}/review`, {
      method: "POST",
      body: JSON.stringify({
        decision: "CHANGES_REQUESTED",
        reason: "بخش روش پژوهش را دقیق‌تر توضیح دهید.",
        feedbackFileId: "86000000-0000-4000-8000-000000000001",
        expectedVersion: 2,
        caseVersion: 3,
        idempotencyKey: "review-request-123456",
      }),
    });

    const submissions = await requestDemo<Array<{ id: string; status: string; decisions?: Array<{ reason: string; feedbackFileId?: string }> }>>(`/stages/${stage.id}/submissions`);
    expect(submissions.find(({ id }) => id === submissionId)).toMatchObject({
      status: "REVISION_REQUIRED",
      decisions: [{ reason: "بخش روش پژوهش را دقیق‌تر توضیح دهید.", feedbackFileId: "86000000-0000-4000-8000-000000000001" }],
    });
    const reviewedCase = await requestDemo<{ stages: Array<{ id: string; status: string }> }>(`/research-cases/${caseId}`);
    expect(reviewedCase.stages.find(({ id }) => id === stage.id)?.status).toBe("REVISION_REQUESTED");
  });

  it("creates an apprentice at assignment, after tracking accepts the applicant (D-11, FR-001, FR-002, AT-01)", async () => {
    const login = (personaId: string) => requestDemo("/demo/login", {
      method: "POST", body: JSON.stringify({ personaId }),
    });
    const workspace = () => requestDemo<{ users: SupervisorWorkspaceUser[] }>("/scientific-supervisors/me/workspace");
    const applicantId = "60000000-0000-4000-8000-000000000002";
    const submit = () => requestDemo(`/applicants/${applicantId}/submit`, { method: "POST" });
    await login("scientific-supervisor");
    await expect(requestDemo("/applicants")).rejects.toThrow();
    await expect(submit()).rejects.toThrow();
    expect((await workspace()).users.some(({ phoneNumber }) => phoneNumber === "09000000016")).toBe(false);

    await login("tracking-director");
    const assign = () => requestDemo(`/applicants/${applicantId}/assign-supervisor`, {
      method: "POST", body: JSON.stringify({ supervisorId: "10000000-0000-4000-8000-000000000001" }),
    });
    await expect(assign()).rejects.toThrow();
    await submit();
    const [document] = await requestDemo<Array<{ id: string }>>("/documents");
    await requestDemo(`/applicants/${applicantId}/decisions`, {
      method: "POST", body: JSON.stringify({ decision: "APPROVED", studyDocumentIds: [document!.id] }),
    });
    expect(await requestDemo(`/applicants/${applicantId}`)).toMatchObject({ status: "APPROVED_PENDING_ASSIGNMENT" });
    await login("scientific-supervisor");
    expect((await workspace()).users.some(({ phoneNumber }) => phoneNumber === "09000000016")).toBe(false);
    await login("executive-director");
    await assign();
    await login("scientific-supervisor");
    expect((await workspace()).users).toContainEqual(expect.objectContaining({
      phoneNumber: "09000000016", stage: "APPRENTICE",
    }));
  });

  it("uses valid canonical province UUIDs and covers all 8 system roles in personas", () => {
    const roles = new Set(DEMO_PERSONAS.map((p) => p.user.role));
    for (const r of [
      "APPRENTICE",
      "INTERN",
      "SCIENTIFIC_SUPERVISOR",
      "PROVINCIAL_DIRECTOR",
      "TRACKING_DIRECTOR",
      "EXECUTIVE_DIRECTOR",
      "SUPPORT_DIRECTOR",
      "SYSTEM_ADMIN",
    ] as const) {
      expect(roles.has(r)).toBe(true);
    }

    const validIds = new Set(IRAN_PROVINCES.map((ir) => ir.id));
    for (const p of DEMO_PERSONAS) {
      if (p.user.provinceId) {
        expect(validIds.has(p.user.provinceId)).toBe(true);
      }
    }
  });

  it("publishes a scenario only after the executive records two separate decisions (D-11, FR-040, AT-16)", async () => {
    const login = (personaId: string) => requestDemo("/demo/login", { method: "POST", body: JSON.stringify({ personaId }) });
    const post = (path: string, body: unknown) => requestDemo(path, { method: "POST", body: JSON.stringify(body) });
    await login("executive-director");
    const [scenario] = await requestDemo<Array<{ id: string; version: number; caseVersion: number }>>("/scientific-supervisors/me/scenarios");
    const pending = await post(`/scenarios/${scenario!.id}/review`, {
      decision: "APPROVED", expectedVersion: scenario!.version, caseVersion: scenario!.caseVersion,
      reason: "تأیید علمی سناریوی نمونه", idempotencyKey: "demo-scientific-approval-1",
      feedbackFileId: "86000000-0000-4000-8000-000000000001",
    }) as { version: number; submittedContentVersion: number; status: string };
    expect(pending.status).toBe("PENDING_EXECUTIVE_APPROVAL");
    expect(await requestDemo("/executive/scenarios/bank")).toEqual([]);
    const approve = () => post(`/scenarios/${scenario!.id}/executive-approval`, {
      expectedVersion: pending.version, reason: "تأیید اجرایی برای انتشار", idempotencyKey: "demo-executive-approval-1",
    });
    await login("tracking-director");
    await expect(approve()).rejects.toThrow();
    await login("executive-director");
    const published = await approve();
    expect(published).toMatchObject({ status: "APPROVED_INTERNAL", decisions: [
      { phase: "EXECUTIVE", contentVersion: pending.submittedContentVersion },
      { phase: "SCIENTIFIC", contentVersion: pending.submittedContentVersion,
        feedbackFileId: "86000000-0000-4000-8000-000000000001" },
    ] });
    expect(await requestDemo("/executive/scenarios/bank"))
      .toContainEqual(expect.objectContaining({ id: scenario!.id }));
  });

  it("orders supervisor workspace pending-first, blocks bank for supervisor, and scopes bank for directors", async () => {
    await requestDemo("/demo/login", {
      method: "POST",
      body: JSON.stringify({ personaId: "scientific-supervisor" }),
    });

    const ws = await requestDemo<{ users: SupervisorWorkspaceUser[]; total: number }>(
      "/scientific-supervisors/me/workspace",
    );
    expect(ws.total).toBeGreaterThanOrEqual(2);
    expect(ws.users[0]!.pendingCount).toBeGreaterThan(0);

    const detail = await requestDemo<{ id: string; cases: unknown[]; pendingItems: unknown[] }>(
      `/scientific-supervisors/me/trainees/${ws.users[0]!.id}`,
    );
    expect(detail.id).toBe(ws.users[0]!.id);

    const caseId = DEMO_RESEARCH_CASES[0]!.id;
    const singleCase = await requestDemo<{ id: string; stages: unknown[] }>(`/research-cases/${caseId}`);
    expect(singleCase.id).toBe(caseId);
    expect(singleCase.stages.length).toBeGreaterThanOrEqual(4);

    // Negative authorization: SCIENTIFIC_SUPERVISOR cannot access /resource-bank
    await expect(requestDemo("/resource-bank")).rejects.toThrow();

    // TRACKING_DIRECTOR sees nationwide bank; PROVINCIAL_DIRECTOR sees scoped bank
    await requestDemo("/demo/login", {
      method: "POST",
      body: JSON.stringify({ personaId: "tracking-director" }),
    });
    const nationwideBank = await requestDemo<ResourceBankPage>("/resource-bank");
    expect(nationwideBank.items.length).toBeGreaterThanOrEqual(2);
    const worklist = await requestDemo<unknown[]>("/reporting/tracking-worklist");
    expect(worklist).toEqual(expect.arrayContaining([
      expect.objectContaining({ fullName: "سارا کریمی", scientificManager: "دکتر مریم موسوی", provincialManager: "دکتر علی رضایی", pendingCount: 1 }),
      expect.objectContaining({ fullName: "هستی مرادی", kind: "applicant", scientificManager: null, pendingCount: 1 }),
    ]));
    const existing = await requestDemo<Array<{ provinceId: string }>>("/applicants");
    const draft = await requestDemo<{ status: string }>("/applicants", {
      method: "POST",
      body: JSON.stringify({
        fullName: "متقاضی ثبت‌شده توسط مدیر پیگیری", nationalId: "1234567890", phoneNumber: "09000000095",
        age: 25, provinceId: existing[0]!.provinceId, education: "کارشناسی", fieldOfStudy: "تاریخ",
      }),
    });
    expect(draft.status).toBe("PENDING");

    await requestDemo("/demo/login", {
      method: "POST",
      body: JSON.stringify({ personaId: "provincial-director" }),
    });
    const scopedBank = await requestDemo<ResourceBankPage>("/resource-bank");
    await expect(requestDemo("/reporting/tracking-worklist")).rejects.toThrow();
    expect(scopedBank.items.length).toBeGreaterThanOrEqual(1);
    expect(scopedBank.items.length).toBeLessThanOrEqual(nationwideBank.items.length);
  });

  it("shows a private message notification only to the recipient and clears its unread count (FR-060, AT-32)", async () => {
    const login = (personaId: string) => requestDemo("/demo/login", {
      method: "POST", body: JSON.stringify({ personaId }),
    });
    await login("scientific-supervisor");
    const [conversation] = await requestDemo<Array<{ id: string }>>("/conversations");
    await requestDemo(`/conversations/${conversation!.id}/messages`, {
      method: "POST", body: JSON.stringify({ content: "private notification test text" }),
    });
    expect(await requestDemo("/notifications")).not.toContainEqual(expect.objectContaining({ type: "PRIVATE_MESSAGE" }));
    await login("intern-active");
    const rows = await requestDemo<Array<{ id: string; type: string; body: string }>>("/notifications");
    const notification = rows.find(({ type }) => type === "PRIVATE_MESSAGE")!;
    expect(notification.body).not.toContain("private notification test text");
    expect(await requestDemo("/notifications/unread-count")).toEqual({ unreadCount: 1 });
    await requestDemo(`/notifications/${notification.id}/read`, { method: "PATCH" });
    expect(await requestDemo("/notifications/unread-count")).toEqual({ unreadCount: 0 });
  });

  it("handles support tickets, direct conversations, settings, archives, and health endpoints", async () => {
    await requestDemo("/demo/login", {
      method: "POST",
      body: JSON.stringify({ personaId: "support-director" }),
    });

    const ticket = await requestDemo<{ id: string; status: string }>("/users/support-tickets", {
      method: "POST",
      body: JSON.stringify({ subject: "تیکت تست", description: "شرح آزمایشی" }),
    });
    expect(ticket.status).toBe("OPEN");

    await requestDemo(`/users/support-tickets/${ticket.id}/resolve`, {
      method: "POST",
      body: JSON.stringify({ status: "RESOLVED", response: "پاسخ ثبت شد" }),
    });
    const tickets = await requestDemo<Array<{ id: string; status: string }>>("/users/support-tickets");
    expect(tickets.find((t) => t.id === ticket.id)?.status).toBe("RESOLVED");

    await requestDemo("/demo/login", {
      method: "POST",
      body: JSON.stringify({ personaId: "scientific-supervisor" }),
    });
    const convs = await requestDemo<Array<{ id: string }>>("/conversations");
    expect(convs.length).toBeGreaterThanOrEqual(1);
    const msgs = await requestDemo<Array<{ id: string }>>(`/conversations/${convs[0]!.id}/messages`);
    expect(msgs.length).toBeGreaterThanOrEqual(1);

    const sent = await requestDemo<{ content: string }>(`/conversations/${convs[0]!.id}/messages`, {
      method: "POST",
      body: JSON.stringify({ content: "پیام آزمایشی" }),
    });
    expect(sent.content).toBe("پیام آزمایشی");

    await requestDemo("/demo/login", {
      method: "POST",
      body: JSON.stringify({ personaId: "system-admin" }),
    });
    await requestDemo("/settings/deadline_days.SOURCES", {
      method: "PUT",
      body: JSON.stringify({ value: "18" }),
    });
    const settings = await requestDemo<Array<{ key: string; value: string }>>("/settings");
    expect(settings.find((s) => s.key === "deadline_days.SOURCES")?.value).toBe("18");

    const health = await requestDemo<{ status: string }>("/health");
    expect(health.status).toBe("ok");
  });

  it("shows all four linked scientific cases and isolates intern access (FR-001, FR-041, AT-01, AT-20, AT-29)", async () => {
    const login = (personaId: string) => requestDemo("/demo/login", {
      method: "POST", body: JSON.stringify({ personaId }),
    });
    await login("scientific-supervisor");
    const { users } = await requestDemo<{ users: SupervisorWorkspaceUser[] }>("/scientific-supervisors/me/workspace");
    const interns = users.filter(({ stage }) => stage === "INTERN");
    expect(interns).toHaveLength(4);
    for (const intern of interns) {
      expect(intern.history?.map(({ action }) => action)).toEqual(expect.arrayContaining([
        "APPLICANT_SUPERVISOR_ALLOCATED", "APPLICANT_APPROVED_AND_ACCOUNT_CREATED", "STUDY_EVALUATION_APPROVED",
      ]));
    }
    const reviewQueue = await requestDemo<Array<{ stageType: string }>>("/scientific-supervisors/me/reviews");
    expect(reviewQueue.map(({ stageType }) => stageType).sort()).toEqual(["PRESCRIPTION", "SOURCES"]);
    const scenarios = await requestDemo<Array<{ content: string }>>("/scientific-supervisors/me/scenarios");
    expect(JSON.parse(scenarios[0]!.content).fileId).toBeTruthy();

    const revision = interns.flatMap(({ cases }) => cases).find(({ status }) => status === "EXPLANATION_STAGE")!;
    const stage = revision.stages.find(({ stageType }) => stageType === "EXPLANATION")!;
    expect(stage.status).toBe("REVISION_REQUESTED");
    const [submission] = await requestDemo<Array<{ decisions: Array<{ reason: string }> }>>(`/stages/${stage.id}/submissions`);
    expect(submission?.decisions[0]?.reason).toContain("غیبت");
    await login("intern-scientific-021");
    await expect(requestDemo(`/research-cases/${revision.id}`)).rejects.toThrow();
  });

  it("supports provincial coverage, applicant creation and private chat with the approved contacts (FR-001, FR-026, AT-01, AT-09, AT-10)", async () => {
    await requestDemo("/demo/login", {
      method: "POST",
      body: JSON.stringify({ personaId: "provincial-director" }),
    });
    const before = await requestDemo<ProvincialCoverage>("/reporting/provincial-coverage");
    expect(before).toEqual({ registeredPeople: 8, submittedPeople: 7, reviewingPeople: 0, activeResearchCases: 4 });
    const followUps = await requestDemo<Array<{ fullName: string; status: string }>>("/reporting/provincial-requests");
    expect(followUps).toEqual(expect.arrayContaining([
      expect.objectContaining({ fullName: "زهرا قاسمی", status: "SUBMITTED" }),
      expect.objectContaining({ fullName: "مهدی ابراهیمی", status: "REVISION_REQUESTED" }),
      expect.objectContaining({ fullName: "ریحانه شریفی", status: "SUBMITTED" }),
      expect.objectContaining({ fullName: "سارا کریمی", status: "SUBMITTED" }),
    ]));
    const revision = await requestDemo<{ canReview: boolean; stages: Array<{ id: string; stageType: string }> }>(
      "/research-cases/80000000-0000-4000-8000-000000000022",
    );
    expect(revision.canReview).toBe(false);
    const explanation = revision.stages.find(({ stageType }) => stageType === "EXPLANATION")!;
    const reports = await requestDemo<Array<{ id: string; decisions: Array<{ reason: string }> }>>(
      `/stages/${explanation.id}/submissions`,
    );
    expect(reports.flatMap(({ decisions }) => decisions).some(({ reason }) => reason.includes("غیبت"))).toBe(true);
    await expect(requestDemo(`/submissions/${reports[0]!.id}/review`, {
      method: "POST",
      body: JSON.stringify({ decision: "APPROVED", reason: "بازخورد آزمایشی", caseVersion: 3 }),
    })).rejects.toThrow();
    const [person] = await requestDemo<Array<{ provinceId: string }>>("/reporting/provincial-people");
    const created = await requestDemo<{ id: string; status: string }>("/applicants", {
      method: "POST",
      body: JSON.stringify({
        fullName: "متقاضی آزمایشی", nationalId: "1234567890", phoneNumber: "09000000091",
        age: 25, provinceId: person!.provinceId, education: "کارشناسی", fieldOfStudy: "تاریخ",
      }),
    });
    expect(created.status).toBe("PENDING");
    const after = await requestDemo<ProvincialCoverage>("/reporting/provincial-coverage");
    expect(after).toEqual({ ...before, registeredPeople: before.registeredPeople + 1 });
    const details = await requestDemo<{ activity: { account: unknown } }>(`/reporting/provincial-people/${created.id}`);
    expect(details.activity.account).toBeNull();

    const contacts = await requestDemo<ConversationContactDto[]>("/conversations/contacts");
    expect(contacts.map(({ role }) => role).sort()).toEqual(["APPRENTICE", "APPRENTICE", "INTERN", "INTERN", "INTERN", "INTERN", "SUPPORT_DIRECTOR", "TRACKING_DIRECTOR"]);
    const support = contacts.find(({ role }) => role === "SUPPORT_DIRECTOR")!;
    const thread = await requestDemo<{ id: string }>("/conversations", {
      method: "POST", body: JSON.stringify({ participantId: support.id }),
    });
    const post = (content: string) => requestDemo(`/conversations/${thread.id}/messages`, {
      method: "POST", body: JSON.stringify({ content }),
    });
    await post("پیام آزمایشی مدیر استانی");
    await requestDemo("/demo/login", {
      method: "POST", body: JSON.stringify({ personaId: "support-director" }),
    });
    await post("پاسخ آزمایشی پشتیبانی");
    const history = await requestDemo<Array<{ content: string }>>(`/conversations/${thread.id}/messages`);
    expect(history.map(({ content }) => content)).toEqual(["پیام آزمایشی مدیر استانی", "پاسخ آزمایشی پشتیبانی"]);
  });
});
