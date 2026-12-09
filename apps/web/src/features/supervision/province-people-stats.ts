import { provinceIdFromName } from "@tstaff/contracts";

export const researchStages = [
  ["SOURCES_STAGE", "منابع"],
  ["EXPLANATION_STAGE", "تبیین"],
  ["PRESCRIPTION_STAGE", "تجویز"],
  ["SCENARIO_STAGE", "سناریو"],
] as const;

export type ProvincePerson = {
  id: string;
  provinceId?: string | null;
  provinceName?: string | null;
  stage?: "APPRENTICE" | "INTERN";
  cases?: readonly { id: string; status: string }[];
};

export function peopleProvince(person: ProvincePerson) {
  return provinceIdFromName(person.provinceId ?? person.provinceName);
}

export function provincePeopleStats(people: readonly ProvincePerson[], provinceId: string) {
  const users = people.filter((person) => peopleProvince(person) === provinceId);
  const cases = [...new Map(users.flatMap((person) =>
    (person.cases ?? []).map((research) => [research.id, research.status] as const),
  )).values()];
  const stages = researchStages.map(([status, label]) => ({
    status, label, count: cases.filter((value) => value === status).length,
  }));
  return {
    total: users.filter(({ stage }) => stage).length,
    apprentices: users.filter(({ stage }) => stage === "APPRENTICE").length,
    researchers: users.filter(({ stage }) => stage === "INTERN").length,
    active: stages.reduce((total, { count }) => total + count, 0),
    archived: cases.filter((status) => status === "ARCHIVED").length,
    stages,
  };
}
