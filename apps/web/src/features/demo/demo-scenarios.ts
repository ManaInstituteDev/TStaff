import { ApproveScenarioExecutiveDtoSchema, CreateScenarioDtoSchema, hasEffectiveRole, ReviewScenarioDtoSchema, SubmitScenarioDtoSchema, UpdateScenarioDtoSchema } from "@tstaff/contracts";
import { DEMO_CASE_SCENARIOS } from "./demo-seed.js";
import { getDemoCaseScenarios, readDemoState, requireDemoSession, updateDemoState } from "./demo-store.js";

export function demoScenarioRequest(method: string, path: string, body: unknown) {
  if (method === "GET" && ["/executive/scenarios/pending", "/executive/scenarios/bank"].includes(path)) {
    const state = readDemoState();
    if (requireDemoSession(state).role !== "EXECUTIVE_DIRECTOR") throw new Error("دسترسی به کارتابل اجرایی مجاز نیست.");
    const status = path.endsWith("/bank") ? "APPROVED_INTERNAL" : "PENDING_EXECUTIVE_APPROVAL";
    return { value: (state.caseScenarios ?? DEMO_CASE_SCENARIOS).flatMap((scenario) => {
      const project = state.researchCases.find((item) => item.id === scenario.researchCaseId);
      return scenario.status === status && project && project.stages.every((stage) => stage.status === "APPROVED")
        ? [{ ...scenario, caseTitle: project.title }] : [];
    }) };
  }
  const parent = path.match(/^\/research-cases\/([^/]+)\/scenarios$/);
  const individual = path.match(/^\/scenarios\/([^/]+)(?:\/(submit|review|executive-approval))?$/);
  const creating = parent && method === "POST";
  const editing = individual && !individual[2] && method === "PATCH";
  const submitting = individual?.[2] === "submit" && method === "POST";
  const reviewing = individual?.[2] === "review" && method === "POST";
  const executive = individual?.[2] === "executive-approval" && method === "POST";
  if (!creating && !editing && !submitting && !reviewing && !executive) return undefined;

  return { value: updateDemoState((state) => {
    const actor = requireDemoSession(state);
    const scenarios = state.caseScenarios ?? DEMO_CASE_SCENARIOS;
    const existing = individual && scenarios.find(({ id }) => id === individual[1]);
    const caseId = creating ? parent[1] : existing?.researchCaseId;
    const project = state.researchCases.find(({ id }) => id === caseId);
    const stage = project?.stages.find(({ stageType }) => stageType === "SCENARIO");
    const scientificReviewer = hasEffectiveRole([actor.role], "TRACKING_DIRECTOR") ||
      (actor.role === "SCIENTIFIC_SUPERVISOR" && project?.supervisors?.some(({ userId, isActive }) => userId === actor.id && isActive));
    if (!project || !stage || (executive ? actor.role !== "EXECUTIVE_DIRECTOR" : reviewing
      ? !scientificReviewer : project.researcherId !== actor.id)) {
      throw new Error("دسترسی به این سناریو مجاز نیست.");
    }

    const now = new Date().toISOString();
    let next: (typeof scenarios)[number];
    let stageStatus: "SUBMITTED" | "APPROVED" | "REVISION_REQUESTED" | undefined;
    if (creating) {
      next = { ...CreateScenarioDtoSchema.parse(body), id: crypto.randomUUID(), researchCaseId: project.id,
        status: "DRAFT", version: 1, createdById: actor.id, versions: [], decisions: [] };
    } else {
      if (!existing) throw new Error("سناریو پیدا نشد.");
      const input = editing ? UpdateScenarioDtoSchema.parse(body) : submitting
        ? SubmitScenarioDtoSchema.parse(body) : executive ? ApproveScenarioExecutiveDtoSchema.parse(body) : ReviewScenarioDtoSchema.parse(body);
      if (existing.version !== input.expectedVersion) throw new Error("نسخهٔ سناریو تغییر کرده است.");
      next = { ...existing, version: existing.version + 1 };
      if (editing) {
        if (!["DRAFT", "APPROVED_INTERNAL", "PENDING_EXECUTIVE_APPROVAL"].includes(existing.status)) throw new Error("این سناریو قابل ویرایش نیست.");
        next = { ...next, ...UpdateScenarioDtoSchema.omit({ expectedVersion: true }).parse(body), status: "DRAFT", submittedContentVersion: null };
      } else if (submitting) {
        if (stage.status === "SUBMITTED" || existing.status !== "DRAFT") throw new Error("ابتدا بررسی سناریوی قبلی باید انجام شود.");
        next = { ...next, status: "UNDER_REVIEW", submittedContentVersion: next.version };
        stageStatus = "SUBMITTED";
      } else if (executive) {
        const decision = ApproveScenarioExecutiveDtoSchema.parse(body);
        if (existing.status !== "PENDING_EXECUTIVE_APPROVAL" || !existing.submittedContentVersion ||
          project.stages.some((item) => item.status !== "APPROVED")) {
          throw new Error("تأیید اجرایی به تأیید علمی معتبر همان نسخه نیاز دارد.");
        }
        next = { ...next, status: "APPROVED_INTERNAL", decisions: [{
          id: crypto.randomUUID(), reviewerId: actor.id, reviewerName: actor.fullName, decision: "APPROVED",
          phase: "EXECUTIVE", contentVersion: existing.submittedContentVersion,
          expectedVersion: existing.version, actualVersion: existing.version, reason: decision.reason, decidedAt: now,
        }, ...existing.decisions] };
      } else {
        const decision = ReviewScenarioDtoSchema.parse(body);
        if (decision.caseVersion !== project.version || existing.status !== "UNDER_REVIEW" || stage.status !== "SUBMITTED") {
          throw new Error("سناریو یا نسخهٔ پرونده تغییر کرده است.");
        }
        const approved = decision.decision === "APPROVED";
        if (approved && project.stages.some(({ stageType, status }) => stageType !== "SCENARIO" && status !== "APPROVED")) {
          throw new Error("ابتدا مرحله‌های پیش‌نیاز باید تأیید شوند.");
        }
        stageStatus = approved ? "APPROVED" : "REVISION_REQUESTED";
        next = { ...next, status: approved ? "PENDING_EXECUTIVE_APPROVAL" : "DRAFT",
          submittedContentVersion: approved ? existing.submittedContentVersion ?? existing.version : null, decisions: [{
          id: crypto.randomUUID(), reviewerId: actor.id, reviewerName: actor.fullName, decision: decision.decision,
          phase: "SCIENTIFIC", contentVersion: existing.submittedContentVersion ?? existing.version,
          ...(decision.feedbackFileId ? { feedbackFileId: decision.feedbackFileId } : {}),
          expectedVersion: existing.version, actualVersion: existing.version, reason: decision.reason, decidedAt: now,
        }, ...existing.decisions] };
      }
    }

    const saved = { ...next, versions: [{
      version: next.version, title: next.title, summary: next.summary, content: next.content,
      status: next.status as (typeof next.versions)[number]["status"], createdById: next.createdById, createdAt: now,
    }, ...next.versions] };
    return {
      state: {
        ...state,
        caseScenarios: [saved, ...scenarios.filter(({ id }) => id !== saved.id)],
        researchCases: state.researchCases.map((item) => item.id !== caseId || !stageStatus ? item : {
          ...item, version: (item.version ?? 1) + 1,
          status: stageStatus === "APPROVED" ? "COMPLETED" : "SCENARIO_STAGE",
          stages: item.stages.map((current) => current.id === stage.id ? { ...current, status: stageStatus } : current),
        }),
      },
      result: saved,
    };
  }) };
}

export async function getDemoScenarioAttachment(id: string, version?: number) {
  const state = readDemoState();
  const entry = (state.caseScenarios ?? DEMO_CASE_SCENARIOS).find((item) => item.id === id);
  const scenario = entry && getDemoCaseScenarios(entry.researchCaseId).find((item) => item.id === id);
  const content = version === undefined ? scenario?.content : scenario?.versions.find((item) => item.version === version)?.content;
  const fileId = content ? (JSON.parse(content) as { fileId?: string }).fileId : undefined;
  if (scenario && fileId === "88000000-0000-4000-8000-000000000001") {
    const response = await fetch("/demo-documents/scientific-scenario.docx");
    if (!response.ok) throw new Error("فایل سناریو در دسترس نیست.");
    return response.blob();
  }
  const file = fileId && await (await caches.open("tstaff-demo-stage-reports")).match(`/demo-stage-files/${fileId}`);
  if (!file) throw new Error("فایل سناریو در دسترس نیست.");
  return file.blob();
}
