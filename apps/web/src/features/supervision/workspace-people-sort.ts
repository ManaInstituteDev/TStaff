import type { WorkspaceListPerson } from "./SupervisorWorkspaceView.js";

type SortablePerson = Pick<WorkspaceListPerson, "fullName" | "scientificSupervisorName" | "cases" | "pendingCount" | "apprenticeshipStartedAt" | "apprenticeshipScore" | "researcherScore">;

const persian = new Intl.Collator("fa", { numeric: true });
const values = {
  name: (person: SortablePerson) => person.fullName,
  supervisor: (person: SortablePerson) => person.scientificSupervisorName,
  research: (person: SortablePerson) => person.cases
    .filter(({ status }) => status !== "ARCHIVED" && status !== "SUSPENDED" && status !== "COMPLETED")
    .map(({ title }) => title).sort(persian.compare)[0],
  pending: (person: SortablePerson) => person.pendingCount,
  started: (person: SortablePerson) => person.apprenticeshipStartedAt
    ? Date.parse(person.apprenticeshipStartedAt) : null,
  apprenticeshipScore: (person: SortablePerson) => person.apprenticeshipScore,
  researcherScore: (person: SortablePerson) => person.researcherScore,
};

export type WorkspaceSortField = keyof typeof values;

export function sortWorkspacePeople<T extends SortablePerson>(
  people: T[], field: WorkspaceSortField | undefined, descending: boolean,
) {
  if (!field) return people;
  const entries = people.map((person) => ({ person, value: values[field](person) }));
  return entries.sort((left, right) => {
    const a = left.value;
    const b = right.value;
    const missingA = a == null || a === "" || Number.isNaN(a);
    const missingB = b == null || b === "" || Number.isNaN(b);
    const byName = persian.compare(left.person.fullName, right.person.fullName);
    if (missingA || missingB) return Number(missingA) - Number(missingB) || byName;
    const comparison = typeof a === "number" && typeof b === "number"
      ? a - b : persian.compare(String(a), String(b));
    return comparison * (descending ? -1 : 1) || byName;
  }).map(({ person }) => person);
}
