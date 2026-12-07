import { hasEffectiveRole, type SystemRole } from "@tstaff/contracts";

export interface NavigationItem {
  to: string;
  label: string;
  relatedPaths?: string[];
}

export const ROLE_LABELS: Record<SystemRole, string> = {
  APPRENTICE: "کارآموز",
  INTERN: "پژوهشگر (کارورز)",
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

const userItems: NavigationItem[] = [
  { to: "/library", label: "منابع آموزشی" },
  { to: "/messages", label: "گفت‌وگو" },
];
const menus: Record<SystemRole, NavigationItem[]> = {
  APPRENTICE: [
    { to: "/apprentice/dashboard", label: "داشبورد" },
    userItems[1]!,
  ],
  INTERN: [{ to: "/projects", label: "مسئله‌پژوهی" }, ...userItems],
  SCIENTIFIC_SUPERVISOR: [
    { to: "/supervision/dashboard", label: "داشبورد" },
    { to: "/supervision/research", label: "مسئله‌پژوهی‌ها" },
    { to: "/supervision/reviews", label: "داوری علمی" },
    {
      to: "/supervision/people",
      label: "افراد",
      relatedPaths: [
        "/supervision/users",
        "/supervision/evaluations",
        "/projects",
      ],
    },
    { to: "/library", label: "کتابخانه" },
    { to: "/messages", label: "گفت‌وگو" },
  ],
  PROVINCIAL_DIRECTOR: [
    { to: "/province/metrics", label: "داشبورد" },
    { to: "/admissions", label: "افراد" },
    { to: "/messages", label: "چت آنلاین" },
    { to: "/resource-bank", label: "بانک منابع" },
  ],
  EXECUTIVE_DIRECTOR: [
    { to: "/executive/scenarios", label: "تأیید اجرایی سناریوها" },
    { to: "/tracking/managers", label: "مدیران استانی" },
    { to: "/tracking/users", label: "کاربران و پذیرش" },
    { to: "/tracking/pipeline", label: "پایش شبکه" },
    { to: "/tracking/assignments", label: "انتساب‌ها" },
    { to: "/supervision/research", label: "مسئله‌پژوهی‌ها" },
    { to: "/supervision/reviews", label: "داوری علمی" },
    { to: "/library", label: "کتابخانه" },
    { to: "/resource-bank", label: "بانک منابع" },
    { to: "/tracking/audit", label: "ممیزی" },
    { to: "/support/tickets", label: "پشتیبانی" },
    { to: "/management/overview", label: "مدیریت سامانه" },
    { to: "/messages", label: "گفت‌وگو" },
  ],
  TRACKING_DIRECTOR: [
    { to: "/tracking/pipeline", label: "پایش شبکه" },
    { to: "/tracking/users", label: "کاربران" },
    { to: "/tracking/managers", label: "مدیران" },
    { to: "/tracking/assignments", label: "انتساب‌ها" },
    { to: "/resource-bank", label: "بانک منابع" },
    { to: "/tracking/audit", label: "تاریخچه نظارت" },
    { to: "/supervision/research", label: "مسئله‌پژوهی‌ها" },
    { to: "/supervision/reviews", label: "داوری علمی" },
    { to: "/library", label: "کتابخانه" },
    { to: "/messages", label: "گفت‌وگو" },
  ],
  SUPPORT_DIRECTOR: [
    { to: "/support/tickets", label: "درخواست‌های پشتیبانی" },
    { to: "/support/users", label: "کاربران" },
    { to: "/messages", label: "گفت‌وگو" },
  ],
  SYSTEM_ADMIN: [
    { to: "/management/overview", label: "نمای کلی" },
    { to: "/management/settings", label: "تنظیمات" },
    { to: "/management/archive", label: "بایگانی" },
    { to: "/management/managers", label: "مدیران" },
    { to: "/management/health", label: "سلامت سامانه" },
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
    pattern: /^\/management\/(?:overview|settings|archive|managers|health)\/?$/,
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
