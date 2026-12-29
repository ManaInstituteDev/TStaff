const SYSTEM_ROLES = new Set([
  "APPRENTICE",
  "INTERN",
  "ACTIVIST",
  "SCIENTIFIC_SUPERVISOR",
  "PROVINCIAL_DIRECTOR",
  "SUPPORT_DIRECTOR",
  "TRACKING_DIRECTOR",
  "EXECUTIVE_DIRECTOR",
  "SYSTEM_ADMIN",
]);

const ROLE_PRIORITY: Readonly<Record<string, number>> = {
  SYSTEM_ADMIN: 1,
  EXECUTIVE_DIRECTOR: 2,
  TRACKING_DIRECTOR: 3,
  PROVINCIAL_DIRECTOR: 4,
  SCIENTIFIC_SUPERVISOR: 5,
  SUPPORT_DIRECTOR: 6,
  INTERN: 7,
  APPRENTICE: 8,
  ACTIVIST: 9,
};

export const extractSystemRoles = (roleNames: readonly (string | null | undefined)[]): string[] =>
  [...new Set(roleNames.filter((role): role is string => !!role && SYSTEM_ROLES.has(role)))].sort(
    (a, b) => (ROLE_PRIORITY[a] ?? 99) - (ROLE_PRIORITY[b] ?? 99),
  );
