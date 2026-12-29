export const statusLabelFa = (status: string) => ({
  DRAFT: "پیش‌نویس", PENDING: "در انتظار", OPEN: "باز", IN_PROGRESS: "در حال انجام",
  SUBMITTED: "ارسال‌شده برای بررسی", UNDER_REVIEW: "در انتظار بررسی",
  APPROVED_PENDING_ASSIGNMENT: "پذیرفته‌شده، در انتظار تعیین مدیر علمی",
  PENDING_EXECUTIVE_APPROVAL: "در انتظار تأیید اجرایی",
  APPROVED: "تأییدشده", APPROVED_INTERNAL: "تأییدشده برای انتشار داخلی",
  REVISION_REQUIRED: "نیازمند اصلاح", REVISION_REQUESTED: "درخواست اصلاح",
  CHANGES_REQUESTED: "درخواست اصلاح", REVIEW_REQUIRED: "نیازمند بازبینی",
  REJECTED: "ردشده", ARCHIVED: "بایگانی‌شده", COMPLETED: "تکمیل‌شده",
  RUNNING: "در حال اجرا", FAILED: "ناموفق", SUCCEEDED: "موفق", RESOLVED: "رسیدگی‌شده",
  CLOSED: "بسته", SOURCES_STAGE: "مرحله منابع", EXPLANATION_STAGE: "مرحله تبیین",
  PRESCRIPTION_STAGE: "مرحله تجویز", SCENARIO_STAGE: "مرحله سناریونویسی",
  APPRENTICE: "کارآموز", INTERN: "کارورز", ACTIVIST: "کنشگر", QUEUED: "در صف",
}[status] ?? "نامشخص");

export const stageLabelFa = (stage: string) => ({
  SOURCES: "مصاحبه", EXPLANATION: "تبیین مسئله",
  PRESCRIPTION: "تجویز راهکار", SCENARIO: "سناریونویسی",
}[stage] ?? "مرحله پژوهش");

export const auditEntityLabelFa = (entity: string) => ({
  Applicant: "پرونده پذیرش", User: "کاربر", ResearchCase: "پرونده پژوهش",
  ProvincialScope: "قلمرو استانی", ResourceReferral: "ارجاع منبع",
  UserManagerGrant: "دسترسی مدیر به کاربر", Scenario: "سناریو",
  ScenarioExecution: "اجرای سناریو",
}[entity] ?? "رکورد سامانه");

export const auditActionLabelFa = (action: string) => ({
  APPLICANT_SCIENTIFIC_APPROVED: "تأیید علمی پذیرش",
  APPLICANT_ACCOUNT_CREATED: "ساخت حساب کارآموز",
  SCENARIO_EXECUTIVE_APPROVED: "تأیید اجرایی سناریو",
  SCENARIO_PUBLISHED_INTERNAL: "انتشار در بانک داخلی سناریو",
  APPLICANT_APPROVED_AND_ACCOUNT_CREATED: "تأیید پذیرش و ساخت حساب",
  APPLICANT_REJECTED_AND_ARCHIVED: "رد و بایگانی پرونده پذیرش",
  APPLICANT_REOPEN_REQUESTED: "درخواست بازگشایی پرونده پذیرش",
  APPLICANT_SUBMITTED_FOR_REVIEW: "ارسال پرونده پذیرش برای بررسی",
  APPLICANT_SUPERVISOR_ALLOCATED: "انتساب مدیر علمی به متقاضی",
  ARCHIVAL_COMPLETED: "تکمیل بایگانی", CASE_SUPERVISOR_ASSIGNED: "انتساب مدیر علمی پرونده",
  CASE_SUPERVISOR_REVOKED: "لغو انتساب مدیر علمی پرونده",
  MAIN_SUPERVISOR_REPLACED: "تغییر مدیر علمی اصلی",
  PROVINCIAL_MANAGER_REASSIGNED: "تغییر مدیر استانی",
  SCIENTIFIC_SUPERVISOR_ASSIGNED: "انتساب مدیر علمی",
  SCIENTIFIC_SUPERVISOR_REVOKED: "لغو انتساب مدیر علمی",
  STAGE_ADVANCED: "پیشرفت مرحله", STAGE_REVIEW_DECIDED: "ثبت تصمیم بررسی",
  STAGE_REVIEWED: "بررسی مرحله", STAGE_ROLLED_BACK: "بازگشت مرحله",
  SOURCES_SUBMITTED: "ارسال منابع برای بررسی",
  USER_PROFILE_AVATAR_UPDATED: "تغییر تصویر حساب", USER_REACTIVATED: "فعال‌سازی حساب",
  USER_PROMOTED_ACTIVIST: "ارتقای پژوهشگر به کنشگر",
  SCENARIO_EXECUTION_REQUESTED: "درخواست اجرای سناریو توسط کنشگر",
  SCENARIO_EXECUTION_ASSIGNED: "تخصیص سناریو به کنشگر",
  SCENARIO_EXECUTION_APPROVED: "تأیید انتخاب سناریو توسط مدیر پیگیری",
  SCENARIO_EXECUTION_REJECTED: "رد انتخاب سناریو توسط مدیر پیگیری",
  SCENARIO_EXECUTION_STAGE_SUBMITTED: "ارسال مرحله اجرای سناریو",
  SCENARIO_EXECUTION_STAGE_REVIEWED: "بررسی مرحله اجرای سناریو",
  USER_SUSPENDED: "تعلیق حساب",
}[action] ?? "رویداد سامانه");
