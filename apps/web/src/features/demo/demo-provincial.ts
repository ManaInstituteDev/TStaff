import {
  provincialStageFollowUps,
  type ProvincialCoverage,
  type ProvincialPersonActivity,
} from "@tstaff/contracts";
import type { CurrentUser } from "../../shared/types.js";
import { DEMO_SUPERVISOR_ID } from "./demo-seed.js";
import {
  readDemoState,
  requireDemoSession,
  type DemoState,
} from "./demo-store.js";

function registeredPeople(state: DemoState, managerId: string) {
  const provinces = new Set(
    state.scopes
      .filter(({ managerId: id, revokedAt }) => id === managerId && !revokedAt)
      .map(({ provinceId }) => provinceId),
  );
  return state.applicants.filter(
    ({ createdById, provinceId }) =>
      createdById === managerId && provinces.has(provinceId),
  );
}

function currentProvincial(state: DemoState) {
  const current = requireDemoSession(state);
  if (current.role !== "PROVINCIAL_DIRECTOR")
    throw new Error("این صفحه برای مدیر استانی در دسترس است.");
  return current;
}

export function getDemoProvincialPeople() {
  const state = readDemoState();
  return registeredPeople(state, currentProvincial(state).id).map((applicant) => {
    const user = applicant.status === "APPROVED" ? state.users.find(({ phoneNumber }) => phoneNumber === applicant.phoneNumber) : undefined;
    return {
      ...applicant,
      city: (user && state.accountProfiles?.[user.id]?.city) ?? applicant.city ?? null,
      avatarUrl: user?.avatarUrl ?? null,
      scientificSupervisorName: user
        ? state.users.find(({ id }) => id === applicant.initialSupervisorId)?.fullName ?? null
        : null,
      apprenticeshipStartedAt: user ? user.createdAt ?? applicant.updatedAt ?? null : null,
      apprenticeshipScore: state.evaluations.find(({ userId }) => userId === user?.id)?.score ?? null,
      accountStage: user?.stage ?? null,
      cases: user ? state.researchCases.filter(({ researcherId }) => researcherId === user.id)
        .map(({ id, code, title, status, stages }) => ({ id, code, title, status, stages })) : [],
    };
  });
}

export function getDemoProvincialRequests() {
  return getDemoProvincialPeople().flatMap(({ id, fullName }) =>
    (getDemoProvincialPerson(id).activity.requests ?? []).map((request) => ({ ...request, applicantId: id, fullName })),
  );
}

export function getDemoProvincialCoverage(): ProvincialCoverage {
  const state = readDemoState();
  const people = registeredPeople(state, currentProvincial(state).id);
  const approvedPhones = new Set(
    people
      .filter(({ status }) => status === "APPROVED")
      .map(({ phoneNumber }) => phoneNumber),
  );
  const memberIds = new Set(
    state.users
      .filter(({ phoneNumber }) => approvedPhones.has(phoneNumber))
      .map(({ id }) => id),
  );
  return {
    registeredPeople: people.length,
    submittedPeople: people.filter(
      ({ submittedForReviewAt }) => submittedForReviewAt,
    ).length,
    reviewingPeople: people.filter(({ status }) => status === "IN_REVIEW")
      .length,
    activeResearchCases: state.researchCases.filter(
      ({ researcherId, status }) =>
        researcherId &&
        memberIds.has(researcherId) &&
        status !== "COMPLETED" &&
        status !== "ARCHIVED",
    ).length,
  };
}

export function getDemoProvincialPerson(id: string) {
  const state = readDemoState();
  const applicant = registeredPeople(state, currentProvincial(state).id).find(
    (item) => item.id === id,
  );
  if (!applicant) throw new Error("پرونده در دسترس نیست.");
  const user =
    applicant.status === "APPROVED"
      ? state.users.find(
          ({ phoneNumber }) => phoneNumber === applicant.phoneNumber,
        )
      : undefined;
  const admission = applicant.submittedForReviewAt
    ? [
        {
          action: "APPLICANT_SUBMITTED_FOR_REVIEW",
          occurredAt: applicant.submittedForReviewAt,
        },
      ]
    : [];
  const cases = user ? state.researchCases.filter(({ researcherId }) => researcherId === user.id) : [];
  const activity: ProvincialPersonActivity = {
    supervisorName: applicant.initialSupervisorId
      ? state.users.find(({ id: userId }) => userId === applicant.initialSupervisorId)?.fullName ?? null
      : null,
    requests: user ? [...state.evaluations.filter(({ userId }) => userId === user.id).map((evaluation) => ({
      id: evaluation.id,
      title: "درخواست ارزیابی مطالعه و ارتقا",
      status: evaluation.status,
      createdAt: evaluation.createdAt,
    })),
    ...state.changeRequests.flatMap((request) => {
      const research = cases.find(({ id: caseId }) => caseId === request.researchCaseId);
      return research ? [{
        id: request.id,
        title: `درخواست بازگشایی مرحله · ${research.title}`,
        status: request.status,
        createdAt: request.createdAt,
      }] : [];
    }),
    ...cases.flatMap((research) => provincialStageFollowUps({
      ...research,
      updatedAt: research.updatedAt ?? research.createdAt ?? applicant.updatedAt!,
    }))] : [],
    admission,
    account: user ? { stage: user.stage, isActive: !user.isSuspended, city: state.accountProfiles?.[user.id]?.city ?? applicant.city ?? null } : null,
    research: cases.map(({ id, code, title, subject, status, version, stages, updatedAt, createdAt }) => ({
            id,
            title,
            status,
            stages,
            snapshot: { id, code, title, subject, status, version, stages },
            updatedAt: updatedAt ?? createdAt ?? applicant.updatedAt!,
          })),
  };
  return { applicant, activity };
}

export function canDemoUsersChat(
  state: DemoState,
  first: CurrentUser,
  second: CurrentUser,
) {
  if (first.id === second.id || first.isSuspended || second.isSuspended)
    return false;
  const isTrainee = (user: CurrentUser) => user.role === "APPRENTICE" || user.role === "INTERN";
  if (isTrainee(first) || isTrainee(second)) {
    const [trainee, peer] = isTrainee(first) ? [first, second] : [second, first];
    if (peer.role === "SUPPORT_DIRECTOR") return true;
    if (peer.role === "SCIENTIFIC_SUPERVISOR") {
      const applicant = state.applicants.find((item) => item.status === "APPROVED" && item.phoneNumber === trainee.phoneNumber);
      return peer.id === (applicant?.initialSupervisorId ?? DEMO_SUPERVISOR_ID);
    }
    return peer.role === "PROVINCIAL_DIRECTOR" && state.provincialManagerAssignments[trainee.id]?.managerId === peer.id;
  }
  const [director, peer] =
    first.role === "PROVINCIAL_DIRECTOR" ? [first, second] : [second, first];
  if (director.role !== "PROVINCIAL_DIRECTOR") return true;
  if (peer.role === "SUPPORT_DIRECTOR" || peer.role === "TRACKING_DIRECTOR")
    return true;
  if (isTrainee(peer))
    return state.provincialManagerAssignments[peer.id]?.managerId === director.id;
  return registeredPeople(state, director.id).some(
    ({ phoneNumber, status }) =>
      status === "APPROVED" && phoneNumber === peer.phoneNumber,
  );
}
