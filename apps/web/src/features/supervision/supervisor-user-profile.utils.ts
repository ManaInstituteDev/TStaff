import type { ResearchCaseSnapshot } from "@tstaff/contracts";

export function orderSupervisorCases(cases: ResearchCaseSnapshot[]) {
  const needsReview = (item: ResearchCaseSnapshot) =>
    item.stages.some(
      ({ status }) => status === "SUBMITTED" || status === "REVIEW_REQUIRED",
    );
  const isFullyCompleted = (item: ResearchCaseSnapshot) =>
    item.stages.length > 0 &&
    item.stages.every(({ status }) => status === "APPROVED");
  const rank = (item: ResearchCaseSnapshot) =>
    needsReview(item) ? 0 : isFullyCompleted(item) ? 2 : 1;

  return [...cases].sort((a, b) => rank(a) - rank(b));
}
