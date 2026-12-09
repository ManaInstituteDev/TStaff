import { hasEffectiveRole, CreateResourceDtoSchema, CreateInterviewDtoSchema, ResourceOrganizationDtoSchema, CreateInterviewReportDtoSchema, ReviewDecisionDtoSchema, UpdateResourceDtoSchema, UpdateInterviewDtoSchema, WithdrawInterviewReportDtoSchema } from "@tstaff/contracts";
import type { ResourceItem } from "../../shared/types.js";
import { DEMO_CASE_RESOURCES, DEMO_SCIENTIFIC_CASES } from "./demo-seed.js";
import { addDemoNotification, getDemoResearchCase, readDemoState, requireDemoSession, updateDemoState } from "./demo-store.js";

const sampleCaseId = "80000000-0000-4000-8000-000000000001";
const sampleSourceHistory = [{
  id: "demo-sources-approval",
  action: "STAGE_REVIEW_DECIDED",
  decision: "APPROVED",
  occurredAt: "2026-11-05T09:00:00.000Z",
  notes: "مصاحبه و گزارش منبع نمونه بررسی و تأیید شد.",
}];

function initialHistory(caseId: string) {
  if (caseId === sampleCaseId) return sampleSourceHistory;
  const research = DEMO_SCIENTIFIC_CASES.find(({ id }) => id === caseId);
  if (!research) return [];
  const submitted = {
    id: `${caseId}-sources-submitted`,
    action: "SOURCES_SUBMITTED",
    occurredAt: "2026-11-09T09:00:00.000Z",
  };
  return research.stages[0]?.status === "APPROVED"
    ? [{ ...sampleSourceHistory[0]!, id: `${caseId}-sources-approved`, occurredAt: "2026-11-09T11:00:00.000Z" }, submitted]
    : [submitted];
}

export function demoSources(method: string, path: string, body: unknown) {
  const sources = path.match(/^\/research-cases\/([^/]+)\/(resources(?:\/complete)?|sources-history)$/);
  const review = path.match(/^\/research-cases\/([^/]+)\/stages\/SOURCES\/review$/);
  const resourceRoute = path.match(/^\/(resources|interviews)\/([^/]+)(?:\/(organization|interview|reports(?:\/withdraw)?))?$/);
  if (sources?.[2] === "sources-history" && method === "GET") {
    getDemoResearchCase(sources[1]!);
    return { value: readDemoState().sourceHistory?.[sources[1]!] ?? initialHistory(sources[1]!) };
  }
  if (!["POST", "PATCH"].includes(method) || (!sources && !review && !resourceRoute)) return undefined;

  if (method === "POST" && review) {
    const decision = ReviewDecisionDtoSchema.parse(body);
    const value = updateDemoState<unknown>((state) => {
      const user = requireDemoSession(state);
      const research = state.researchCases.find(({ id }) => id === review[1]);
      if (!research) throw new Error("پرونده در حساب نمایشی پیدا نشد.");
      const current = research.stages.find(({ stageType }) => stageType === "SOURCES");
      if (!hasEffectiveRole([user.role], "TRACKING_DIRECTOR") && (user.role !== "SCIENTIFIC_SUPERVISOR" ||
          !research.supervisors?.some(({ userId, isActive }) => userId === user.id && isActive))) {
        throw new Error("فقط مدیر علمی پرونده می‌تواند منابع را بررسی کند.");
      }
      if (!current || current.status !== "SUBMITTED" || decision.expectedVersion !== research.version) {
        throw new Error("نسخه پرونده تغییر کرده یا منابع در انتظار بررسی نیست.");
      }
      if (decision.decision === "APPROVED") {
        const resources = (state.sourceResources ?? DEMO_CASE_RESOURCES).filter(({ researchCaseId }) => researchCaseId === research.id);
        if (!resources.length || resources.some(({ interview }) => !interview?.hasReport)) {
          throw new Error("مصاحبه و گزارش همه منابع باید تکمیل باشد.");
        }
      }
      const nextStatus = decision.decision === "APPROVED" ? "APPROVED" as const : "REVISION_REQUESTED" as const;
      const now = new Date().toISOString();
      const updatedCase = {
        ...research,
        status: decision.decision === "APPROVED" ? research.status : "SOURCES_STAGE",
        version: research.version + 1,
        updatedAt: now,
        stages: research.stages.map((stage) => stage.stageType === "SOURCES"
          ? { ...stage, status: nextStatus }
          : decision.decision === "APPROVED" && stage.stageType === "EXPLANATION" && stage.status === "PENDING"
            ? { ...stage, status: "IN_PROGRESS" as const }
            : stage),
      };
      return {
        state: {
          ...(research.researcherId ? addDemoNotification(state, research.researcherId, "RESEARCH_REVIEW_DECIDED", "نتیجهٔ بررسی پژوهش",
            decision.decision === "APPROVED" ? "مرحلهٔ منابع پژوهش تأیید شد." : "بازخورد مدیر را در پروندهٔ پژوهش ببینید.") : state),
          researchCases: state.researchCases.map((item) => item.id === research.id ? updatedCase : item),
          sourceHistory: {
            ...state.sourceHistory,
            [research.id]: [
              { id: crypto.randomUUID(), action: "STAGE_REVIEW_DECIDED", decision: decision.decision,
                occurredAt: now, ...(decision.notes ? { notes: decision.notes } : {}) },
              ...(state.sourceHistory?.[research.id] ?? initialHistory(research.id)),
            ],
          },
        },
        result: updatedCase,
      };
    });
    return { value };
  }

  const value = updateDemoState<unknown>((state) => {
    const user = requireDemoSession(state);
    const resources = state.sourceResources ?? DEMO_CASE_RESOURCES;
    const existing = resourceRoute && resources.find((item) =>
      resourceRoute[1] === "resources" ? item.id === resourceRoute[2] : item.interview?.id === resourceRoute[2],
    );
    const caseId = sources?.[1] ?? existing?.researchCaseId;
    const research = state.researchCases.find((item) => item.id === caseId);
    const stage = research?.stages.find((item) => item.stageType === "SOURCES");
    const adding = method === "POST" && sources?.[2] === "resources";
    if (!research || research.researcherId !== user.id || !stage ||
        research.status === "COMPLETED" ||
        !(["PENDING", "IN_PROGRESS", "REVIEW_REQUIRED", "REVISION_REQUESTED"].includes(stage.status) || (adding && stage.status === "APPROVED"))) {
      throw new Error("ویرایش منابع این پرونده در دسترس نیست.");
    }

    const transition = (status: "IN_PROGRESS" | "SUBMITTED", action: string, notes?: string) => ({
      ...state,
      researchCases: state.researchCases.map((item) => item.id !== research.id ? item : {
        ...item, version: (item.version ?? 1) + 1, status: "SOURCES_STAGE", updatedAt: new Date().toISOString(),
        stages: item.stages.map((current) => current.stageType === "SOURCES"
          ? { ...current, status }
          : stage.status === "APPROVED" ? { ...current, status: "REVIEW_REQUIRED" as const } : current),
      }),
      sourceHistory: { ...state.sourceHistory, [research.id]: [
        { id: crypto.randomUUID(), action, occurredAt: new Date().toISOString(), ...(notes ? { notes } : {}) },
        ...(state.sourceHistory?.[research.id] ?? initialHistory(research.id)),
      ] },
    });

    if (sources?.[2] === "resources/complete") {
      const expectedVersion = (body as { expectedVersion?: number }).expectedVersion;
      if (expectedVersion !== research.version) throw new Error("نسخه پرونده تغییر کرده است.");
      const list = resources.filter((item) => item.researchCaseId === research.id);
      if (!list.length || list.some((item) => !item.interview?.hasReport)) throw new Error("مصاحبه و گزارش همه منابع را تکمیل کنید.");
      const next = transition("SUBMITTED", "SOURCES_SUBMITTED");
      const supervisor = research.supervisors?.find(({ isActive, role }) => isActive && role === "MAIN_SUPERVISOR");
      return { state: supervisor ? addDemoNotification(next, supervisor.userId, "RESEARCH_REVIEW_REQUESTED",
        "منابع پژوهش در انتظار بررسی", "مورد تازه در کارتابل کاربران نیازمند اقدام قرار گرفت.") : next, result: {} };
    }
    if (adding) {
      const data = CreateResourceDtoSchema.parse(body);
      if (data.type !== "INDIVIDUAL" && data.type !== "ORGANIZATION") throw new Error("نوع منبع پشتیبانی نمی‌شود.");
      const created: ResourceItem = { ...data, type: data.type, id: crypto.randomUUID(), researchCaseId: research.id };
      const next = stage.status === "APPROVED" ? transition("IN_PROGRESS", "STAGE_ROLLED_BACK", "افزودن منبع پس از تأیید") : state;
      return { state: { ...next, sourceResources: [...resources, created] }, result: created };
    }
    if (!existing) throw new Error("منبع در دسترس نیست.");
    let updated: ResourceItem;
    let result: unknown;
    if (resourceRoute?.[3] === "organization") {
      updated = { ...existing, organization: ResourceOrganizationDtoSchema.parse(body) };
    } else if (resourceRoute?.[3] === "interview") {
      if (existing.interview) throw new Error("این منبع مصاحبه دارد.");
      const data = CreateInterviewDtoSchema.parse(body);
      const interview = { ...data, conductedAt: new Date(data.conductedAt).toISOString(), id: crypto.randomUUID(), resourceId: existing.id, hasReport: false };
      updated = { ...existing, hasInterview: true, interview };
      result = interview;
    } else if (existing.interview && resourceRoute?.[1] === "interviews") {
      const interview = existing.interview;
      if (resourceRoute[3] === "reports") {
        const { title, fileId } = CreateInterviewReportDtoSchema.parse(body);
        const version = (interview.reportsCount ?? 0) + 1;
        updated = { ...existing, interview: { ...interview, hasReport: true, reportsCount: version, latestReport: { id: crypto.randomUUID(), title, version, storedObjectId: fileId, createdAt: new Date().toISOString() } } };
      } else if (resourceRoute[3] === "reports/withdraw") {
        const { expectedVersion } = WithdrawInterviewReportDtoSchema.parse(body);
        const current = interview.latestReport;
        if (!interview.hasReport || !current || current.version !== expectedVersion) throw new Error("نسخهٔ جاری گزارش تغییر کرده است.");
        const version = expectedVersion + 1;
        updated = { ...existing, interview: { ...interview, hasReport: false, reportsCount: version,
          latestReport: { id: crypto.randomUUID(), title: current.title, version } } };
      } else {
        const data = UpdateInterviewDtoSchema.parse(body);
        const edited = { ...interview, ...data, conductedAt: data.conductedAt ? new Date(data.conductedAt).toISOString() : interview.conductedAt };
        updated = { ...existing, interview: edited };
        result = edited;
      }
    } else {
      updated = { ...existing, ...UpdateResourceDtoSchema.parse(body) };
    }
    const previous = existing.interview?.latestReport;
    return { state: { ...state, sourceResources: resources.map((item) => item.id === updated.id ? updated : item),
      ...(previous && updated.interview?.latestReport?.id !== previous.id
        ? { sourceReportHistory: { ...state.sourceReportHistory, [existing.id]: [...(state.sourceReportHistory?.[existing.id] ?? []), previous] } }
        : {}) }, result: result ?? updated };
  });
  return { value };
}
