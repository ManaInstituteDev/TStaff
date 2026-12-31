import { hasEffectiveRole, type SystemRole } from "@tstaff/contracts";
import type { NavigationIcon } from "./NavIcon.js";

export interface NavigationItem {
  to: string;
  label: string;
  icon: NavigationIcon;
  relatedPaths?: string[];
}

export const ROLE_LABELS: Record<SystemRole, string> = {
  APPRENTICE: "کارآموز",
  INTERN: "پژوهشگر (کارورز)",
  ACTIVIST: "کنشگر",
  SCIENTIFIC_SUPERVISOR: "مدیر علمی",
  PROVINCIAL_DIRECTOR: "مدیر استانی",
  TRACKING_DIRECTOR: "مدیر پیگیری",
  SUPPORT_DIRECTOR: "مدیر پشتیبانی",
  SYSTEM_ADMIN: "مدیر سامانه",
  EXECUTIVE_DIRECTOR: "مدیر اجرایی",
};

export function getRoleLabel(role: string): string {
  return (ROLE_LABELS as Partial<Record<string, string>>)[role] ?? "نقش نامشخص";
}

const chatItem: NavigationItem = { to: "/messages", label: "گپ", icon: "messages" };
const magazineItem: NavigationItem = { to: "/magazine", label: "مجله", icon: "magazine" };
const userItems: NavigationItem[] = [
  { to: "/library", label: "کتابخانه", icon: "library" },
  magazineItem,
  chatItem,
];
const menus: Record<SystemRole, NavigationItem[]> = {
  APPRENTICE: [
    { to: "/apprentice/dashboard", label: "کارنما", icon: "dashboard" },
    magazineItem,
    chatItem,
  ],
  INTERN: [{ to: "/projects", label: "کارنما", icon: "dashboard" }, ...userItems],
  ACTIVIST: [
    { to: "/activist/overview", label: "نمای کلی", icon: "dashboard" },
    { to: "/activist/scenarios", label: "بانک سناریوها", icon: "scenarios" },
    { to: "/activist/forum", label: "تالار گفت‌وگو", icon: "messages" },
    magazineItem,
  ],
  SCIENTIFIC_SUPERVISOR: [
    { to: "/supervision/dashboard", label: "کارنما", icon: "dashboard" },
    { to: "/supervision/research", label: "مسئله‌پژوهی‌ها", icon: "research" },
    { to: "/scenario-executions", label: "تخصیص سناریو", icon: "scenarios" },
    {
      to: "/supervision/people",
      label: "کاربران",
      icon: "users",
      relatedPaths: [
        "/supervision/users",
        "/supervision/evaluations",
        "/projects",
      ],
    },
    { to: "/library", label: "کتابخانه", icon: "library" },
    magazineItem,
    chatItem,
  ],
  PROVINCIAL_DIRECTOR: [
    { to: "/province/metrics", label: "کارنما", icon: "dashboard" },
    { to: "/admissions", label: "کاربران", icon: "users" },
    magazineItem,
    chatItem,
    { to: "/resource-bank", label: "بانک منابع", icon: "resources" },
  ],
  EXECUTIVE_DIRECTOR: [
    { to: "/tracking/pipeline", label: "کارنما", icon: "dashboard" },
    { to: "/executive/scenarios", label: "بانک سناریو", icon: "scenarios" },
    { to: "/scenario-executions", label: "تخصیص سناریو", icon: "research" },
    { to: "/tracking/managers", label: "مدیران", icon: "managers" },
    { to: "/supervision/research", label: "مسئله‌پژوهی‌ها", icon: "research" },
    { to: "/tracking/users", label: "کاربران", icon: "users" },
    { to: "/library", label: "کتابخانه", icon: "library" },
    { to: "/resource-bank", label: "بانک منابع", icon: "resources" },
    magazineItem,
    chatItem,
  ],
  TRACKING_DIRECTOR: [
    { to: "/tracking/pipeline", label: "پایش شبکه", icon: "dashboard" },
    { to: "/tracking/users", label: "کاربران", icon: "users" },
    { to: "/tracking/managers", label: "مدیران", icon: "managers" },
    { to: "/resource-bank", label: "بانک منابع", icon: "resources" },
    { to: "/supervision/research", label: "مسئله‌پژوهی‌ها", icon: "research" },
    { to: "/scenario-executions", label: "تخصیص سناریو", icon: "scenarios" },
    { to: "/library", label: "کتابخانه", icon: "library" },
    magazineItem,
    chatItem,
  ],
  SUPPORT_DIRECTOR: [
    { to: "/support/tickets", label: "درخواست‌های پشتیبانی", icon: "dashboard" },
    { to: "/support/users", label: "کاربران", icon: "users" },
    magazineItem,
    chatItem,
  ],
  SYSTEM_ADMIN: [
    { to: "/management/overview", label: "نمای کلی", icon: "dashboard" },
    { to: "/management/settings", label: "تنظیمات", icon: "settings" },
    { to: "/management/archive", label: "بایگانی", icon: "archive" },
    { to: "/management/managers", label: "مدیران", icon: "managers" },
    { to: "/management/users", label: "کاربران", icon: "users" },
    { to: "/management/health", label: "سلامت سامانه", icon: "health" },
    magazineItem,
  ],
};
export function getNavigation(role: SystemRole): NavigationItem[] {
  return menus[role] ?? [];
}
export function getHomePath(role: SystemRole): string {
  return getNavigation(role)[0]?.to ?? "/";
}
export function isNavigationItemActive(
  pathname: string,
  item: NavigationItem,
): boolean {
  return [item.to, ...(item.relatedPaths ?? [])].some(
    (path) => pathname === path || pathname.startsWith(`${path}/`),
  );
}
const researchers: SystemRole[] = [
  "INTERN",
  "SCIENTIFIC_SUPERVISOR",
  "PROVINCIAL_DIRECTOR",
  "TRACKING_DIRECTOR",
  "SYSTEM_ADMIN",
];
const routeRules: Array<{ pattern: RegExp; roles: SystemRole[] }> = [
  { pattern: /^\/executive\/scenarios\/?$/, roles: ["EXECUTIVE_DIRECTOR"] },
  {
    pattern: /^\/scenario-executions\/?$/,
    roles: ["SCIENTIFIC_SUPERVISOR", "TRACKING_DIRECTOR", "EXECUTIVE_DIRECTOR"],
  },
  {
    pattern: /^\/projects\/new\/?$/,
    roles: ["SCIENTIFIC_SUPERVISOR", "SYSTEM_ADMIN"],
  },
  {
    pattern:
      /^\/projects(?:\/[^/]+(?:\/stages\/(?:SOURCES|EXPLANATION|PRESCRIPTION|SCENARIO)|\/resources\/[^/]+)?)?\/?$/,
    roles: researchers,
  },
  {
    pattern:
      /^\/supervision\/(?:dashboard|research|reviews|people|users(?:\/[^/]+)?|evaluations)\/?$/,
    roles: ["SCIENTIFIC_SUPERVISOR"],
  },
  {
    pattern: /^\/admissions\/new\/?$/,
    roles: ["PROVINCIAL_DIRECTOR", "TRACKING_DIRECTOR", "SYSTEM_ADMIN"],
  },
  {
    pattern: /^\/admissions\/people\/[^/]+\/?$/,
    roles: ["PROVINCIAL_DIRECTOR"],
  },
  {
    pattern: /^\/admissions\/[^/]+\/?$/,
    roles: ["PROVINCIAL_DIRECTOR", "TRACKING_DIRECTOR", "SYSTEM_ADMIN"],
  },
  { pattern: /^\/admissions\/?$/, roles: ["PROVINCIAL_DIRECTOR", "TRACKING_DIRECTOR", "SYSTEM_ADMIN"] },
  {
    pattern: /^\/resource-bank(?:\/[^/]+)?\/?$/,
    roles: ["PROVINCIAL_DIRECTOR", "TRACKING_DIRECTOR"],
  },
  { pattern: /^\/apprentice\/dashboard\/?$/, roles: ["APPRENTICE"] },
  {
    pattern: /^\/magazine\/?$/,
    roles: [
      "APPRENTICE",
      "INTERN",
      "ACTIVIST",
      "SCIENTIFIC_SUPERVISOR",
      "PROVINCIAL_DIRECTOR",
      "TRACKING_DIRECTOR",
      "EXECUTIVE_DIRECTOR",
      "SUPPORT_DIRECTOR",
      "SYSTEM_ADMIN",
    ],
  },
  {
    pattern: /^\/activist\/(?:overview|scenarios|forum)\/?$/,
    roles: ["ACTIVIST"],
  },
  {
    pattern: /^\/library(?:\/[^/]+)?\/?$/,
    roles: ["INTERN", "SCIENTIFIC_SUPERVISOR"],
  },
  {
    pattern: /^\/messages(?:\/[^/]+)?\/?$/,
    roles: [
      "APPRENTICE",
      "INTERN",
      "SCIENTIFIC_SUPERVISOR",
      "PROVINCIAL_DIRECTOR",
      "TRACKING_DIRECTOR",
      "SUPPORT_DIRECTOR",
    ],
  },
  { pattern: /^\/province\/metrics\/?$/, roles: ["PROVINCIAL_DIRECTOR"] },
  {
    pattern: /^\/tracking\/assignments\/?$/,
    roles: ["TRACKING_DIRECTOR", "SYSTEM_ADMIN"],
  },
  {
    pattern: /^\/tracking\/(?:pipeline|users|managers|audit)\/?$/,
    roles: ["TRACKING_DIRECTOR"],
  },
  {
    pattern: /^\/support\/(?:tickets|users)(?:\/[^/]+)?\/?$/,
    roles: ["SUPPORT_DIRECTOR"],
  },
  {
    pattern: /^\/management\/(?:overview|settings|archive|managers|users|health)\/?$/,
    roles: ["SYSTEM_ADMIN"],
  },
];
export function routeAccess(
  role: SystemRole,
  pathname: string,
): "allowed" | "forbidden" | "not-found" {
  const rule = routeRules.find((item) => item.pattern.test(pathname));
  return rule
    ? rule.roles.some((required) => hasEffectiveRole([role], required))
      ? "allowed"
      : "forbidden"
    : "not-found";
}
export function safeReturnTo(value: string | null): string | null {
  return value &&
    value.startsWith("/") &&
    !value.startsWith("//") &&
    !/[\\\u0000-\u001f]/.test(value) &&
    !value.split(/[?#]/)[0]?.startsWith("/login")
    ? value
    : null;
}
