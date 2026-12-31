# گزارش جامع ممیزی امنیتی پروژه TStaff

این گزارش نتیجهٔ بررسی دفاعی و کامل تمام لایه‌های مخزن است:
- **API Platform & Auth/RBAC:** `platform/`, `identity/`, `authorization/`, `organization/`, `assignments/`, `applicants/`
- **Domain Modules:** `research/`, `resources/`, `reviews/`, `scenarios/`, `documents/`, `archival/`, `settings/`
- **Files & Ops Modules:** `files/`, `magazine/`, `messaging/`, `notifications/`, `reporting/`, `audit/`
- **Frontend:** کل `apps/web/` (سورس، `index.html`، `nginx.conf`، `vite.config.ts`، `Dockerfile`، `package.json`)
- **Database, Contracts & Infra:** `packages/`، `api/`، `scripts/`، `infra/`، `.github/`، `docker-compose*`، `vercel.json`، `Dockerfile*`

> [!NOTE]
> این بررسی فقط به‌صورت خواندنی انجام شده و محتوای `.env` خوانده یا نمایش داده نشده است (`.env` در `.gitignore` است و در تاریخچهٔ گیت ثبت نشده). هیچ Payload بهره‌برداری در این گزارش نیامده است.

---

## خلاصهٔ شدت آسیب‌پذیری‌ها (پس از ادغام موارد مشترک)

| شدت | تعداد | اولویت اصلاح |
| --- | :---: | --- |
| **بحرانی (Critical)** | 4 | فوری |
| **بالا (High)** | 13 | بسیار فوری |
| **متوسط (Medium)** | 18 | کوتاه‌مدت |
| **پایین (Low)** | 14 | بهبود تدریجی / دفاع در عمق |
| **اطلاعاتی (Info)** | 4 | یادداشت فنی و معماری |

---

## بحرانی (Critical)

### C-1: ذخیرهٔ گذرواژه به‌صورت متن ساده (Plaintext) و Downgrade فعال هش‌های `scrypt`
- **محل‌ها:**
  - [crypto-password-hasher.ts](../../apps/api/src/modules/identity/infrastructure/crypto-password-hasher.ts#L15-L42)
  - [identity.service.ts](../../apps/api/src/modules/identity/application/identity.service.ts#L215-L221) و [lines 267-271](../../apps/api/src/modules/identity/application/identity.service.ts#L267-L271)
  - [user.entity.ts](../../apps/api/src/modules/identity/domain/user.entity.ts#L204-L213)
  - [bootstrap-release.mjs](../../scripts/bootstrap-release.mjs#L44-L50)
  - [seed-data.mjs](../../scripts/seed-data.mjs#L3-L36) (رمز پیش‌فرض `TStaff@123` بدون گارد `NODE_ENV`)
  - [ChangePasswordBanner.tsx](../../apps/web/src/features/auth/ChangePasswordBanner.tsx#L56) و [line 141](../../apps/web/src/features/auth/ChangePasswordBanner.tsx#L141) (پیام گمراه‌کننده مبنی بر ذخیرهٔ هش امن)
- **مشکل:** متد `CryptoPasswordHasher.hash()` گذرواژه را بدون هیچ هشی برمی‌گرداند؛ `compare()` روی حالت غیر-`scrypt` مقایسهٔ متنی ساده انجام می‌دهد؛ در `login()` هش‌های قدیمی `scrypt` به متن ساده بازنویسی می‌شوند (`syncReadablePassword`)؛ و اسکریپت‌های bootstrap/seed نیز گذرواژه را به‌صورت متن ساده در `users.password_hash` ذخیره می‌کنند.
- **اثر:** با هر نشت دیتابیس/بکاپ/لاگ، گذرواژهٔ واقعی تمام کاربران و مدیران لو می‌رود.
- **راهکار:** بازگرداندن هش یک‌طرفهٔ `scrypt` (با salt تصادفی ۱۶ بایتی) یا Argon2id در `CryptoPasswordHasher` و اسکریپت‌های bootstrap/seed، حذف fallback مقایسهٔ plaintext، حذف `syncReadablePassword()` در `login()`، و افزودن گارد منع اجرا در `production` برای `seed-data.mjs`.

### C-2: کلید رمزنگاری پیش‌فرض Hardcoded و نمایش قابل‌بازگردانی رمز واقعی کاربران (حتی پس از تغییر رمز)
- **محل‌ها:**
  - [credential-cipher.ts](../../apps/api/src/modules/identity/infrastructure/credential-cipher.ts#L5-L11)
  - [identity.service.ts](../../apps/api/src/modules/identity/application/identity.service.ts#L267-L271) و [lines 323-337](../../apps/api/src/modules/identity/application/identity.service.ts#L323-L337)
  - [users.controller.ts](../../apps/api/src/modules/identity/presentation/users.controller.ts#L124-L131) (`GET /api/v1/users/:id/credentials`)
  - [packages/contracts/src/index.ts](../../packages/contracts/src/index.ts#L1496-L1543)
  - [UserCredentialsButton.tsx](../../apps/web/src/features/auth/UserCredentialsButton.tsx#L46-L165)
- **مشکل:** کلید AES-256-GCM در نبود متغیر محیطی روی رشتهٔ ثابت `"tstaff-dev-initial-credential-key"` (با SHA-256 ساده و بدون fail-fast) fallback می‌کند. افزون بر این، در `changePassword()` رمز جدید کاربر نیز رمزنگاری و در `initialPasswordEncrypted` ذخیره می‌شود و در پنل مدیران (`GET /users/:id/credentials` و دکمهٔ نمایش/کپی در UI) قابل مشاهده است.
- **اثر:** نقض محرمانگی گذرواژه و عدم امکان انکارپذیری (مدیران می‌توانند رمز **فعلی** کاربران زیرمجموعه را ببینند و با نبود env کلید، هر دارندهٔ سورس می‌تواند کل رمزها را رمزگشایی کند).
- **راهکار:** حذف کامل ذخیرهٔ برگشت‌پذیر رمز عبور و endpoint نمایش آن؛ جایگزینی با لینک/توکن بازنشانی یک‌بارمصرف یا نمایش گذرواژهٔ موقت فقط هنگام ساخت حساب.

### C-3: بای‌پس کامل احراز هویت و RBAC در صورت `NODE_ENV === "test"`
- **محل:** [stage.guard.ts](../../apps/api/src/platform/security/stage.guard.ts#L40-L48)
- **مشکل:** اگر `NODE_ENV` برابر `"test"` باشد، گارد تمام نشست و CSRF را نادیده گرفته و `id`، `stage` و `role` کاربر را مستقیماً از هدرهای `x-user-id`/`x-user-stage`/`x-user-role` می‌پذیرد.
- **اثر:** هر خطای پیکربندی محیط که باعث `NODE_ENV=test` شود، امکان جعل کامل هویت هر کاربر از جمله `SYSTEM_ADMIN` را بدون ورود می‌دهد.
- **راهکار:** حذف شاخهٔ `NODE_ENV === "test"` از گارد اصلی و استفاده از `overrideGuard` صرفاً در تست‌ها.

### C-4: Secretها و گذرواژه‌های fallback ضعیف در `docker-compose.yml`
- **محل:** [docker-compose.yml](../../docker-compose.yml#L7) و [lines 23-28](../../docker-compose.yml#L23-L28)
- **مشکل:** استفاده از `:-` به‌جای `:?` برای `POSTGRES_PASSWORD`، `DATABASE_URL`، `SESSION_SECRET` و `COOKIE_SECRET` در سرویس `NODE_ENV: production` باعث می‌شود در نبود env، سیستم با مقادیر شناخته‌شده (`tstaff_change_me` و `replace-with-secure-...`) بالا بیاید.
- **اثر:** جعل نشست، دستکاری کوکی و دسترسی غیرمجاز به دیتابیس در استقرارهای تولیدی.
- **راهکار:** جایگزینی با `:?` (مشابه `docker-compose.yaml`) و اعتبارسنجی اجباری حداقل طول و آنتروپی سکرت‌ها در startup سرور.

---

## بالا (High)

### H-1: ارتقای دسترسی افقی و تغییر پروندهٔ متقاضیان استان‌های دیگر از طریق دسترسی خواندنی ارجاع
- **محل‌ها:** [applicants.controller.ts](../../apps/api/src/modules/applicants/presentation/applicants.controller.ts#L141-L155)، [lines 232-246](../../apps/api/src/modules/applicants/presentation/applicants.controller.ts#L232-L246)، [lines 302-316](../../apps/api/src/modules/applicants/presentation/applicants.controller.ts#L302-L316) و [applicants.service.ts](../../apps/api/src/modules/applicants/application/applicants.service.ts#L234-L242)
- **مشکل:** `assertProvincialScope()` با `hasReferral` (خواندنی) مجوز **نوشتن/دانلود** هم می‌دهد (`POST /:id/resume`، `POST /:id/reopen`، `GET /:id/resume/download`). همچنین `attachResume()` کنترل وضعیت و قفل خوش‌بینانه ندارد.
- **راهکار:** تفکیک `assertProvincialReadScope()` از `assertProvincialWriteScope()` (صرفاً مالکیت استان) و افزودن بررسی وضعیت + optimistic locking.

### H-2: IDOR در `GET /api/v1/users/:id` برای `PROVINCIAL_DIRECTOR`
- **محل:** [users.controller.ts](../../apps/api/src/modules/identity/presentation/users.controller.ts#L333-L342)
- **مشکل:** `PROVINCIAL_DIRECTOR` بدون بررسی قلمرو استان (`isUserInProvincialScope`) جزو `privileged` محسوب می‌شود و اطلاعات هر کاربری در کل کشور را می‌بیند.
- **راهکار:** حذف `PROVINCIAL_DIRECTOR` از لیست نامقید و بررسی اجباری قلمرو استانی.

### H-3: نقض D-09 / IDOR در `GET /api/v1/research-cases/:caseId/supervisors`
- **محل:** [scientific-assignments.controller.ts](../../apps/api/src/modules/assignments/presentation/scientific-assignments.controller.ts#L47-L54)
- **مشکل:** هر `SCIENTIFIC_SUPERVISOR` بدون بررسی انتساب به `:caseId` می‌تواند لیست مدیران علمی و شماره تلفن آن‌ها را در پرونده‌های بی‌ربط ببیند.
- **راهکار:** بررسی `isSupervisorAssignedToCase(caseId, request.user.id)` برای کاربران فاقد نقش مدیریتی بالاتر.

### H-4: نقض D-09 / IDOR در آرشیو آزمون‌ها (`GET /api/v1/users/study-evaluations/exams/archive`)
- **محل‌ها:** [users.controller.ts](../../apps/api/src/modules/identity/presentation/users.controller.ts#L173-L181)، [identity.service.ts](../../apps/api/src/modules/identity/application/identity.service.ts#L587-L590) و [prisma-user.repository.ts](../../apps/api/src/modules/identity/infrastructure/prisma-user.repository.ts#L547-L563)
- **مشکل:** هیچ فیلتری روی کارآموزان منتسب به مدیر علمی اعمال نمی‌شود و کلید پاسخ (`correctOptionIndex`)، پاسخ‌ها، نمرات و شماره تلفن همهٔ کارآموزان برگردانده می‌شود.
- **راهکار:** محدود کردن نتایج به کارآموزان منتسب به فراخواننده (یا نقش‌های `TRACKING_DIRECTOR`/`EXECUTIVE_DIRECTOR`) و حذف PII/کلید پاسخ هنگام اشتراک قالب آزمون.

### H-5: ارتقای دسترسی عمودی و تغییر بدون بررسی سطح نقش در `updateManager` و `suspend`/`reactivate`
- **محل‌ها:** [users.controller.ts](../../apps/api/src/modules/identity/presentation/users.controller.ts#L77-L104)، [lines 344-379](../../apps/api/src/modules/identity/presentation/users.controller.ts#L344-L379)، [identity.service.ts](../../apps/api/src/modules/identity/application/identity.service.ts#L373-L404) و [lines 471-520](../../apps/api/src/modules/identity/application/identity.service.ts#L471-L520)
- **مشکل:** `PATCH /users/managers/:id` بررسی نمی‌کند هدف واقعاً مدیر است و به `TRACKING_DIRECTOR` اجازه می‌دهد نقش/شماره/رمز کاربران دیگر را تغییر دهد. `suspend`/`reactivate` هیچ کنترل سلسله‌مراتبی ندارند و حتی `SUPPORT_DIRECTOR` می‌تواند حساب `SYSTEM_ADMIN` یا `EXECUTIVE_DIRECTOR` را تعلیق کند. همچنین نشست‌های فعال باطل نمی‌شوند.
- **راهکار:** محدودسازی هدف در `updateManager` به مدیران، کنترل سلسله‌مراتب نقش در `suspend`/`reactivate` و باطل‌سازی همهٔ `UserSession`ها.

### H-6: نبود Rate Limiting و محافظت در برابر Brute-Force روی ورود
- **محل‌ها:** [create-app.ts](../../apps/api/src/create-app.ts#L1-L30) و [auth.controller.ts](../../apps/api/src/modules/identity/presentation/auth.controller.ts#L17-L37)
- **مشکل:** هیچ محدودیت نرخی (`@nestjs/throttler`)، قفل موقت یا backoff روی `POST /api/v1/auth/login` وجود ندارد.
- **راهکار:** اعمال rate limit بر پایه IP و شماره تلفن روی ورود + ثبت ممیزی تلاش‌های ناموفق.

### H-7: Fail-Open بودن اسکنر آنتی‌ویروس وقتی `CLAMAV_HOST` تنظیم نشده
- **محل:** [clamav-virus.scanner.ts](../../apps/api/src/modules/files/infrastructure/clamav-virus.scanner.ts#L13-L16)
- **مشکل:** در نبود `CLAMAV_HOST` حتی در محیط تولید، هر فایلی (به‌جز رشتهٔ تست EICAR) بی‌درنگ `CLEAN` و `isVirusScanned: true` اعلام می‌شود.
- **راهکار:** Fail-closed در محیط `production` (پرتاب خطا در startup یا بازگشت `UNAVAILABLE`) و تطبیق دقیق پاسخ ClamAV به‌جای `.includes("OK")`.

### H-8: IDOR در `POST /api/v1/files/:id/rescan` و دور زدن `AttachedFileAccessPolicy`
- **محل‌ها:** [files.service.ts](../../apps/api/src/modules/files/application/files.service.ts#L107-L127) و [files.controller.ts](../../apps/api/src/modules/files/presentation/files.controller.ts#L32-L36)
- **مشکل:** صرف داشتن نقش `SCIENTIFIC_SUPERVISOR` یا بالاتر اجازهٔ rescan و دریافت فراداده (`originalName`, `size`, `scanStatus`) برای **هر فایل** را بدون چک کردن `this.access.canDownload()` می‌دهد.
- **راهکار:** استفاده از `this.access.canDownload(...)` (یا بررسی مالکیت والد) به‌جای چک صرفاً نقشی + اعتبارسنجی UUID برای `:id`.

### H-9: دور زدن اسکن ویروس و بررسی MIME/هدف روی پیوست‌های اجرای سناریو
- **محل:** [scenario-executions.service.ts](../../apps/api/src/modules/scenarios/application/scenario-executions.service.ts#L449-L466)
- **مشکل:** `submitStage` فقط وجود `storedObject` و `uploadedById` را بررسی می‌کند و `FilesService.assertReadyForUse(...)` را صدا نمی‌زند؛ فایل‌های `QUARANTINED`، `REJECTED` یا با MIME نامرتبط قابل پیوست و دانلود هستند.
- **راهکار:** فراخوانی `this.files.assertReadyForUse(...)` برای `fileId` و `visualReportFileId` و کنترل `scanStatus === "AVAILABLE" && isVirusScanned` قبل از سرو فایل.

### H-10: اعتماد به `supervisorId` ثابت (Stale) پس از لغو انتساب یا حذف نقش (نقض D-09)
- **محل‌ها:**
  - [scenario-executions.service.ts](../../apps/api/src/modules/scenarios/application/scenario-executions.service.ts#L97) (متصل از طریق [attached-file-access.policy.ts](../../apps/api/src/modules/files/infrastructure/attached-file-access.policy.ts#L27))، [lines 217, 232, 527](../../apps/api/src/modules/scenarios/application/scenario-executions.service.ts#L217)
  - [magazine.service.ts](../../apps/api/src/modules/magazine/application/magazine.service.ts#L69) (بنر مجله)، [lines 129, 147, 286](../../apps/api/src/modules/magazine/application/magazine.service.ts#L129)
- **مشکل:** کنترل دسترسی/دانلود/داوری روی ستون کش‌شدهٔ `supervisorId` تکیه دارد و فعال‌بودن انتساب و نقش فعلی `SCIENTIFIC_SUPERVISOR` را چک نمی‌کند.
- **راهکار:** بررسی زندهٔ `assignments.isSupervisorAssignedToUser(...)` و نقش فعال کاربر در هر درخواست.

### H-11: فقدان قفل خوش‌بینانه (`STALE_REVISION`) و Race Condition در `ScenarioExecutionsService` (نقض D-02)
- **محل‌ها:** [scenario-executions.service.ts](../../apps/api/src/modules/scenarios/application/scenario-executions.service.ts#L250-L390)، [lines 427-615](../../apps/api/src/modules/scenarios/application/scenario-executions.service.ts#L427-L615) و [scenario-execution.ts](../../packages/contracts/src/scenario-execution.ts#L88-L92)
- **مشکل:** در `decideRequest`، `reviewStage`، `submitStage` و `requestExecution`/`assignExecution` شرط وضعیت/نسخه درون تراکنش و با `updateMany` بررسی نمی‌شود؛ تصمیم‌های همزمان همدیگر را بازنویسی کرده یا یک فلگ تأیید گم می‌شود، و اجرای تکراری فعال ساخته می‌شود.
- **راهکار:** افزودن `expectedVersion`، استفاده از `updateMany` شرطی داخل تراکنش با خطای `409 STALE_REVISION`، و تعریف ایندکس یکتای جزئی روی `(scenario_id, activist_id)`.

### H-12: فرار از پیشوند `/api/v1/` (Path Traversal) و کرش URL در شیم Vercel
- **محل:** [tstaff.js](../../api/tstaff.js#L4-L15)
- **مشکل:** مقدار خام `__tstaff_route` مستقیماً در `url.pathname = "/api/v1/" + route` قرار می‌گیرد (بدون allowlist و بدون `try/catch` روی `new URL`). امکان دور زدن قوانین WAF/rate-limit روی `/api/v1/*` و نرمال‌سازی `..` وجود دارد.
- **راهکار:** اعتبارسنجی regex سخت‌گیرانه (`/^[a-zA-Z0-9/_-]+$/`)، رد `..` و کاراکترهای خاص، بررسی نهایی `pathname.startsWith("/api/v1/")` و `try/catch`.

### H-13: وابستگی آسیب‌پذیر `xlsx@0.18.5` روی آپلودهای کاربر در مرورگر
- **محل‌ها:** [apps/web/package.json](../../apps/web/package.json#L21) و [ApplicantBulkImportModal.tsx](../../apps/web/src/features/applicants/ApplicantBulkImportModal.tsx#L2)
- **مشکل:** نسخهٔ فریز‌شدهٔ `xlsx@0.18.5` در npm دارای آسیب‌پذیری‌های شناخته‌شدهٔ Prototype Pollution (CVE-2023-30533) و ReDoS (CVE-2024-22363) هنگام پارس کردن فایل‌های اکسل ورودی کاربر است.
- **راهکار:** جایگزینی با کتابخانهٔ به‌روز (مثل `exceljs` یا نسخهٔ پچ‌شدهٔ SheetJS ≥ 0.20.2 از منبع رسمی) یا پارس CSV ایمن در سمت سرور.

> **یادداشت کلیدی مربوط به دسترسی بیش‌ازحد و اجرا در بیلد:**
> - **اجرای Bootstrap دیتابیس داخل `buildCommand` در Vercel:** در [vercel.json](../../vercel.json#L5) و [vercel-bootstrap.mjs](../../scripts/vercel-bootstrap.mjs#L1-L5) بیلد به `DATABASE_URL` و `INITIAL_ADMIN_PASSWORD` تولیدی نیاز دارد و عملیات دیتابیس را به بیلد متصل می‌کند (ریسک بالا — جدا شود و به‌صورت job مستقل اجرا شود).
> - **ارث‌بری `SYSTEM_ADMIN` توسط `EXECUTIVE_DIRECTOR`:** در [packages/contracts/src/index.ts](../../packages/contracts/src/index.ts#L209-L216) `executiveCapabilities` شامل `"SYSTEM_ADMIN"` است (بررسی شود که آیا مطابق D-11 عمدی است یا باید محدود شود).
> - **نقض مرز MVP فاز ۱ (ماژول کنشگری / تالار / کاوش بانک سناریو):** مسیرهای `/users/:id/promote-activist` ([users.controller.ts](../../apps/api/src/modules/identity/presentation/users.controller.ts#L240-L261))، `/api/v1/scenario-executions/*` ([scenario-executions.controller.ts](../../apps/api/src/modules/scenarios/presentation/scenario-executions.controller.ts#L29-L136)) و پنل [ActivistPortal.tsx](../../apps/web/src/portals/activist/ActivistPortal.tsx#L1-L42) و [navigation.ts](../../apps/web/src/app/navigation.ts#L41-L92) و [SupervisorUserProfileView.tsx](../../apps/web/src/features/supervision/SupervisorUserProfileView.tsx#L216-L238) فعال هستند و با بند ۲ `AGENTS.md` تعارض دارند.

---

## متوسط (Medium)

### M-1: نبود Security Headers و CSP در API، Nginx، Vercel و `index.html` + باز بودن Swagger و CORS لوکال
- **محل‌ها:** [create-app.ts](../../apps/api/src/create-app.ts#L10-L28)، [nginx.conf](../../apps/web/nginx.conf#L1-L32)، [vercel.json](../../vercel.json#L1-L17)، [index.html](../../apps/web/index.html#L1-L21)
- **مشکل:** نبود `helmet`، نبود `Content-Security-Policy`/`X-Frame-Options`/`X-Content-Type-Options`/`Referrer-Policy`/`Strict-Transport-Security`/`server_tokens off`، فعال‌بودن دائمی Swagger (`/api/docs`)، و قرار داشتن مداوم `localhost:3000/3100` با `credentials: true` در CORS. در Nginx هم `add_header` داخل `/assets/` هدرهای سطح `server` را حذف می‌کند.
- **راهکار:** افزودن `helmet` و هدرهای امنیتی کامل در API/Nginx/Vercel، محدودسازی Swagger و CORS به محیط غیرتولید/allowlist صریح.

### M-2: Enumeration حساب کاربری و نشت UUID داخلی در صفحهٔ ورود
- **محل‌ها:** [identity.service.ts](../../apps/api/src/modules/identity/application/identity.service.ts#L196-L213) و [user-errors.ts](../../apps/api/src/modules/identity/domain/user-errors.ts#L24-L30)
- **مشکل:** وضعیت `isActive` پیش از بررسی رمز عبور چک می‌شود و خطای `403 USER_SUSPENDED` حاوی UUID داخلی کاربر است.
- **راهکار:** بررسی رمز پیش از `isActive` (و dummy work برای کاربر ناموجود)، پیام خطای یکسان `401` و حذف `userId` از پیام عمومی.

### M-3: عدم ابطال نشست‌ها هنگام تغییر رمز، تغییر نقش، تعلیق و ورود مجدد
- **محل‌ها:** [identity.service.ts](../../apps/api/src/modules/identity/application/identity.service.ts#L224-L281)، [lines 373-404](../../apps/api/src/modules/identity/application/identity.service.ts#L373-L404) و [auth.controller.ts](../../apps/api/src/modules/identity/presentation/auth.controller.ts#L85-L98)
- **راهکار:** پیاده‌سازی `revokeAllSessionsForUser(userId)` و فراخوانی آن در تمام رخدادهای امنیتی حساب + چرخش نشست در `login()`.

### M-4: فقدان قفل خوش‌بینانه و چک وضعیت `PENDING` در تصمیم‌گیری ارزیابی مطالعاتی و آزمون‌ها
- **محل‌ها:** [identity.service.ts](../../apps/api/src/modules/identity/application/identity.service.ts#L608-L780) و [lines 811-866](../../apps/api/src/modules/identity/application/identity.service.ts#L811-L866)
- **مشکل:** مدیر پیگیری/اجرایی می‌تواند روی ارزیابی‌های قبلاً تصمیم‌گیری‌شده دوباره update بزند و ارسال/ثبت/بررسی آزمون فاقد `updateMany` شرطی است (نقض D-02). همچنین در `prisma-user.repository.ts:611` باید از `Prisma.DbNull` استفاده شود.

### M-5: Enumeration متقاضیان بین‌استانی و Race Condition ایجاد تکراری
- **محل‌ها:** [applicants.service.ts](../../apps/api/src/modules/applicants/application/applicants.service.ts#L62-L92)، [applicant-errors.ts](../../apps/api/src/modules/applicants/domain/applicant-errors.ts#L34-L41) و [schema.prisma](../../packages/database/prisma/schema.prisma#L35-L62)
- **مشکل:** بررسی تکراری‌بودن کد ملی/موبایل سراسری است و مقدار تکراری را در پیام `409` اکو می‌کند؛ همچنین نبود ایندکس یکتا اجازهٔ ثبت همزمان رکورد تکراری را می‌دهد.

### M-6: ضعف در پارس کوکی (`URIError` DoS)، پذیرش توکن بدون `Bearer` و ضعف CSRF
- **محل‌ها:** [stage.guard.ts](../../apps/api/src/platform/security/stage.guard.ts#L36-L57)، [auth.controller.ts](../../apps/api/src/modules/identity/presentation/auth.controller.ts#L27-L33) و [api-client.ts](../../apps/web/src/shared/api-client.ts#L24-L25)
- **مشکل:** `decodeURIComponent` بدون `try/catch` (خطای 500 با `%` خراب در کوکی)، پذیرش `Authorization` بدون پیشوند `Bearer `، مقایسهٔ CSRF بدون `timingSafeEqual`، کوکی CSRF بدون اتصال به نشست، و فعال‌بودن `Secure` صرفاً وقتی `NODE_ENV === "production"`.

### M-7: Log Forging با `x-trace-id` و نشت جزئیات خطا
- **محل‌ها:** [problem-details.filter.ts](../../apps/api/src/platform/errors/problem-details.filter.ts#L22) و [lines 91-98](../../apps/api/src/platform/errors/problem-details.filter.ts#L91-L98)، [applicants.controller.ts](../../apps/api/src/modules/applicants/presentation/applicants.controller.ts#L131-L133)
- **راهکار:** اعتبارسنجی فرمت `x-trace-id` (یا تولید جدید با `randomUUID()`) و بازگرداندن پیام جنریک در خطاهای غیرمنتظره.

### M-8: بنر مجله بدون چک اسکن ویروس و نوع تصویر (`image/*`)
- **محل:** [magazine.service.ts](../../apps/api/src/modules/magazine/application/magazine.service.ts#L62) و [lines 431-440](../../apps/api/src/modules/magazine/application/magazine.service.ts#L431-L440)
- **اثر:** نویسنده می‌تواند یک فایل خصوصی غیرتصویری یا قرنطینه‌شده را به‌عنوان بنر متصل کند و پس از انتشار مقاله، همهٔ کاربران احرازهویت‌شده بتوانند آن را دانلود کنند.
- **راهکار:** استفاده از `FilesService.assertReadyForUse` محدود به `image/png`, `image/jpeg`, `image/webp`.

### M-9: پاک‌ساز HTML مبتنی بر Regex (ریسک بای‌پس و ReDoS) و `innerHTML` بدون sanitize در ویرایشگر
- **محل‌ها:** [sanitize-magazine-html.ts](../../apps/api/src/modules/magazine/domain/sanitize-magazine-html.ts#L55-L103)، [RichTextEditor.tsx](../../apps/web/src/features/magazine/RichTextEditor.tsx#L31-L37) و [MagazinePage.tsx](../../apps/web/src/features/magazine/MagazinePage.tsx#L139-L146)
- **راهکار:** جایگزینی sanitizer سمت سرور با پارسر واقعی (`sanitize-html`/`parse5`/`DOMPurify`+`jsdom`) و اعمال `sanitizeRichHtml` قبل از `el.innerHTML` و هنگام paste در `RichTextEditor`.

### M-10: پیش‌نمایش PDF در `<iframe>` بدون sandbox و بر پایه پسوند نام فایل
- **محل:** [LibraryFilePreviewModal.tsx](../../apps/web/src/features/documents/LibraryFilePreviewModal.tsx#L55-L125)
- **راهکار:** بررسی دقیق `Content-Type === "application/pdf"` (نه `.endsWith(".pdf")`)، بررسی امضای `%PDF-` و ساخت `Blob` با MIME صریح.

### M-11: اعتبارسنجی ضعیف `.docx` (فقط ۴ بایت اول ZIP)
- **محل:** [file-types.ts](../../apps/api/src/modules/files/application/file-types.ts#L13)
- **اثر:** هر فایل ZIP (مثل `.jar`/`.apk`/`.docm` دارای ماکرو) با تغییر پسوند به `.docx` عبور می‌کند.
- **راهکار:** بررسی ساختار داخلی OOXML (`[Content_Types].xml`, `word/document.xml`)، نبود `vbaProject.bin` و محدودیت حجم بازشده.

### M-12: نبود Rate Limit، سهمیه آپلود و بافرینگ کامل در RAM برای آپلود فایل
- **محل:** [files.controller.ts](../../apps/api/src/modules/files/presentation/files.controller.ts#L12-L30)
- **مشکل:** هر کاربر حتی `APPRENTICE` می‌تواند بی‌نهایت فایل ۲۵ مگابایتی آپلود کند؛ Multer فایل را کامل در RAM نگه می‌دارد؛ `FILE_MAX_BYTES` با `Number(...) || ...` پارس می‌شود.

### M-13: کوئری‌های نامحدود، N+1 و `limit` اعتبارسنجی‌نشده (ریسک DoS)
- **محل‌ها:**
  - [messaging.controller.ts](../../apps/api/src/modules/messaging/presentation/messaging.controller.ts#L138) و [messaging.service.ts](../../apps/api/src/modules/messaging/application/messaging.service.ts#L113-L146)
  - [tracking-worklist.service.ts](../../apps/api/src/modules/reporting/application/tracking-worklist.service.ts#L21-L72)
  - [provincial-people.service.ts](../../apps/api/src/modules/reporting/application/provincial-people.service.ts#L42-L85)
  - [prisma-reporting.repository.ts](../../apps/api/src/modules/reporting/infrastructure/prisma-reporting.repository.ts#L104-L421)
  - [archival.controller.ts](../../apps/api/src/modules/archival/presentation/archival.controller.ts#L62-L66)

### M-14: نواقص ثبت ممیزی (Audit Log — D-04) و دستکاری کلیدهای تنظیمات
- **محل‌ها:** `files`، `notifications` (`POST /notifications` دستی)، `magazine` (`update`/`submit`)، `messaging` (ساخت مکالمه/پیوست)، `audit` (عدم ثبت `ipAddress` و خواندن لاگ) و [settings.controller.ts](../../apps/api/src/modules/settings/presentation/settings.controller.ts#L27-L90) / [settings.service.ts](../../apps/api/src/modules/settings/application/settings.service.ts#L32-L58) (کلید `:key` بدون allowlist، مقدار بدون max length، بدون audit event، و قابل خواندن برای نقش‌های پایین‌تر).

### M-15: باگ‌های منطقی گردش‌کار پژوهش، منابع، داوری، سناریو و بایگانی
- **دور زدن D-05 در بانک/تخصیص اجرای سناریو:** [scenario-executions.service.ts](../../apps/api/src/modules/scenarios/application/scenario-executions.service.ts#L113-L138) سناریوهایی را که پیش‌نیازشان `REVIEW_REQUIRED` شده نمایش می‌دهد و تخصیص می‌دهد.
- **Race در تبدیل همزمان یک منبع به متقاضی توسط دو مدیر استانی:** [resource-bank.service.ts](../../apps/api/src/modules/resources/application/resource-bank.service.ts#L80-L101) فاقد advisory lock و partial unique روی `resource_id`.
- **قابل داوری بودن `StageSubmission` قدیمی پس از rollback:** [research-case.entity.ts](../../apps/api/src/modules/research/domain/research-case.entity.ts#L92-L149) و [reviews.service.ts](../../apps/api/src/modules/reviews/application/reviews.service.ts#L110-L178).
- **نبود چک پیش‌نیاز در ثبت گزارش مرحله و ساخت/ارسال سناریو:** [reviews.service.ts](../../apps/api/src/modules/reviews/application/reviews.service.ts#L55-L61) و [scenarios.service.ts](../../apps/api/src/modules/scenarios/application/scenarios.service.ts#L55-L107).
- **عدم تغییرناپذیری رکوردهای `ARCHIVED` و `SUSPENDED`:** [research-case.entity.ts](../../apps/api/src/modules/research/domain/research-case.entity.ts#L92-L240)، [research.service.ts](../../apps/api/src/modules/research/application/research.service.ts#L132-L148) و [scenario.entity.ts](../../apps/api/src/modules/scenarios/domain/scenario.entity.ts#L62-L83).
- **خروج یک‌طرفهٔ پژوهشگر از سناریوی تأییدشده/در انتظار و بازگشت مرحلهٔ `SOURCES` بدون درخواست تغییر:** [scenarios.service.ts](../../apps/api/src/modules/scenarios/application/scenarios.service.ts#L79-L85) و [research.service.ts](../../apps/api/src/modules/research/application/research.service.ts#L132-L148).
- **عملیات غیرتراکنشی در `resources`/`research` و خطای `500` روی `P2002`:** [resources.controller.ts](../../apps/api/src/modules/resources/presentation/resources.controller.ts#L58-L178)، [resources.service.ts](../../apps/api/src/modules/resources/application/resources.service.ts#L71-L215) و [prisma-scenario.repository.ts](../../apps/api/src/modules/scenarios/infrastructure/prisma-scenario.repository.ts#L206-L224).
- **آرشیو صوری `CONVERSATION` و عملیات غیرتراکنشی در `ArchivalModule`:** [archival.service.ts](../../apps/api/src/modules/archival/application/archival.service.ts#L39-L61) و [prisma-archival.repository.ts](../../apps/api/src/modules/archival/infrastructure/prisma-archival.repository.ts#L52-L74).

### M-16: مشکلات امنیت کانتینرها، Composeهای دوگانه، پورت‌های Dev و GitHub Actions
- اجرای کانتینرها با `root`، تگ‌های pin‌نشده، نبود `HEALTHCHECK` و کپی `bootstrap-release.mjs` در ایمیج API ([apps/api/Dockerfile](../../apps/api/Dockerfile#L3-L63)، [apps/web/Dockerfile](../../apps/web/Dockerfile#L3-L42)، [apps/worker/Dockerfile](../../apps/worker/Dockerfile#L3-L59)).
- دو فایل `docker-compose.yml` و `docker-compose.yaml` متناقض (یکی بدون ClamAV و با fallback ضعیف، دیگری بدون `SESSION_SECRET`/`NODE_ENV`) و نبود جداسازی شبکه/TLS/محدودیت منابع.
- باز بودن پورت‌های `postgres`/`minio`/`clamav` روی `0.0.0.0` با رمز پیش‌فرض در [compose.dev.yml](../../infra/compose/compose.dev.yml#L4-L43).
- `ssh-keyscan` دینامیک بدون cleanup کلید در [mirror-seyedan0.yml](../../.github/workflows/mirror-seyedan0.yml#L21-L38)، نبود `permissions` در [ci.yml](../../.github/workflows/ci.yml#L1-L53)، اکشن‌های pin‌نشده و نبود `pnpm audit`/SAST/gitleaks/Trivy.

### M-17: نواقص یکپارچگی دیتابیس (FK، `CASCADE`، `CHECK`، ایندکس، `version` و Append-only)
- **محل:** [schema.prisma](../../packages/database/prisma/schema.prisma) و مایگریشن‌ها
- `ON DELETE CASCADE` مخرب روی تاریخچه (`ScientificSupervisorAssignment.trainee`، `ResearchCase`، `AdmissionReview`، `ResearcherScore` و غیره).
- نبود Foreign Key روی ستون‌های مهم مجوز/مالکیت (`research_assignments.user_id`، `user_manager_grants.*`، `resource_referrals.*`، `provincial_scopes.*` و غیره).
- نبود `CHECK` روی سن (`age > 0 AND age <= 120`)، نمره، مدت مصاحبه و حجم فایل.
- نبود trigger یا محدودیت دسترسی DB برای append-only بودن `audit_events` و `review_decisions`.
- نبود ایندکس روی `user_sessions(user_id)`، `user_sessions(expires_at)`، `outbox_events(status, created_at)`، `applicants(phone_number, national_id, status, province_id)`، `research_cases(researcher_id, status)` و غیره.
- نبود ستون `version` برای قفل خوش‌بینانه روی `Applicant`، `ApprenticeEvaluation`، `MagazineArticle`، `ScenarioExecution`، `SystemSetting`، `ResearcherScore` و `SupportTicket`.

### M-18: فیلدهای بدون `.max()` و نبود سقف گذرواژه در Zod (`packages/contracts`)
- **محل‌ها:** [packages/contracts/src/index.ts](../../packages/contracts/src/index.ts)、 [scenario-execution.ts](../../packages/contracts/src/scenario-execution.ts#L76-L80) و [magazine.ts](../../packages/contracts/src/magazine.ts#L21-L27)
- نبود `.max()` روی گذرواژه‌ها (ریسک DoS روی هش‌کردن)، روی فیلدهای متنی/آرایه‌ها/cursorها و روی `z.record(...)` در `SubmitScenarioExecutionStageDtoSchema`، `CreateAuditEventDtoSchema` و `CreateOutboxEventDtoSchema`.

---

## پایین (Low)

1. **الگوی fallback به هدر `x-user-id` در کنترلرها:** `messaging`، `reporting`، `settings`، `archival` (فعلاً پشت `StageGuard` قابل سوءاستفاده نیست اما شکننده است).
2. **نبود اعتبارسنجی UUID روی پارامترهای مسیر/کوئری:** `organization.controller.ts`، `files.controller.ts`، `messaging.controller.ts`، `notifications.controller.ts`، `reporting.controller.ts`، `audit.controller.ts`.
3. **امکان تأیید خودی (Self-Approval) در مجله:** [magazine.service.ts](../../apps/api/src/modules/magazine/application/magazine.service.ts#L273-L389) چک `existing.authorId !== reviewerId` ندارد.
4. **استفاده از `DEFAULT_APPLICANT_PASSWORD` مشترک و رد بررسی رمز فعلی در `mustChangePassword`:** [identity.service.ts](../../apps/api/src/modules/identity/application/identity.service.ts#L152-L155) و [lines 256-265](../../apps/api/src/modules/identity/application/identity.service.ts#L256-L265).
5. **نشت فهرست سراسری مدیران و شماره تلفن در چند خروجی:** `GET /users/managers` برای `PROVINCIAL_DIRECTOR`، fallback نام نویسنده مجله به `phoneNumber` ([magazine.service.ts](../../apps/api/src/modules/magazine/application/magazine.service.ts#L489))، و شماره تلفن در `messaging` / `supervisor-workspace.service.ts`.
6. **تضعیف دفاع در عمق `DocumentsController.downloadVersion`:** سرو فایل اسکن‌نشده (`QUARANTINED`) با `disposition=inline` و چک نکردن `response.headersSent` روی خطای استریم (همچنین نبود هدرهای خصوصی در `scenarios.controller.ts:124-126`).
7. **تزریق اختیاری `OrganizationService` در `reporting.controller.ts:103-107`:** اگر دی‌پندنسی تزریق نشود فیلتر استان به‌صورت خاموش حذف می‌شود (باید اجباری/fail-closed شود).
8. **ناهمخوانی اعتبارسنجی کلاینت و `encodeURIComponent`:** نبود `max`/`maxLength` در فرم‌های نمره، مدیریت و تیکت (`StudyEvaluationsView.tsx`، `SystemAdminPortal.tsx`، `SupportRequest.tsx`) و عدم استفاده از `encodeURIComponent` روی IDهای URL در چند کامپوننت وب.
9. **نبود `revokedAt: null` در برخی جست‌وجوهای `assignToCase`/`replaceMainSupervisorOnCase` و جاماندن `EXECUTIVE_DIRECTOR` از `managerRoles` در `assignToUser`:** [prisma-assignment.repository.ts](../../apps/api/src/modules/assignments/infrastructure/prisma-assignment.repository.ts#L91-L204) و [identity.service.ts](../../apps/api/src/modules/identity/application/identity.service.ts#L438-L441).
10. **استفاده از پیشوند `VITE_*` برای رمز تست محلی در `.env.local`** (فعلاً در gitignore و پشت `import.meta.env.DEV && isLoopbackHost`).
11. **پراکسی تراکنش Prisma فقط `$queryRaw` را فوروارد می‌کند و `$executeRaw` را نه:** [packages/database/src/client.ts](../../packages/database/src/client.ts#L19).
12. **اسکریپت `scripts/security-audit.mjs` فایل‌های `.yml`/`.yaml`/`.conf`/`.sql`/`.tsx` را اسکن نمی‌کند** و regex بسیار محدودی دارد؛ اسکریپت‌های `lint` در پکیج‌ها placeholder هستند.
13. **پیکربندی `nginx.conf`:** نبود `set_real_ip_from` و `proxy_read_timeout`/`proxy_connect_timeout` ([nginx.conf](../../apps/web/nginx.conf#L12-L22)).
14. **سایر موارد کوچک:** نبود `ipAddress`/`userAgent`/پاکسازی دورهٔ نشست‌ها؛ نبود `@RequireStage("INTERN")` و چک وجود کاربر روی `POST /notifications`؛ نبود allowlist/حداکثر طول روی `q` و `questionAnswers`؛ نبود `.strict()` روی اغلب DTOها و `.uuid()` روی `CreateManagerDtoSchema.provinceId`؛ حلقهٔ خطی `issue_user_code` تا ۱۰۰٬۰۰۰ بار؛ ریسک برخورد `generateExecutionCode` بدون retry؛ نبود `P2002` retry و امکان تکراری شدن `PENDING` تغییر مرحله در `ChangeRequestsService`؛ پروب `idempotencyKey` سراسری در `reviews.service.ts`.

---

## اطلاعاتی (Info)

1. ماژول `apps/api/src/modules/authorization/` فعلاً فقط یک پوستهٔ خالی است و منطق مجوزدهی در گارد و سرویس‌ها پراکنده است.
2. در `AppPortalDispatcher.tsx` و `SupervisorWorkspaceView.tsx` بهتر است چک‌ها با `hasEffectiveRole()` و آرایهٔ کامل نقش‌ها هم‌راستا شوند (با فرض حفظ کنترل در بک‌اند).
3. `studyDocumentIds` هنگام تأیید پذیرش متقاضی بررسی نمی‌شود که منتشرشده باشند و فقط در زمان تخصیص مدیر علمی چک می‌شوند.
4. صفحه‌بندی `cursor` در `PrismaAuditRepository.findMany` نادیده گرفته می‌شود (سقف ۱۰۰ رویداد آخر) و `getWorkflowMetrics` بدون `orderBy` است.

---

## نقاط قوت و کنترل‌های امنیتی تأییدشده
- **عدم وجود SQL Injection، Command Injection، `eval` و Path Traversal مستقیم در فایل‌سیستم:** همهٔ کوئری‌های خام Prisma با template literal پارامتری هستند.
- **مرز معماری کلاینت (`AGENTS.md` §3.2):** هیچ ایمپورت مستقیمی از `apps/api` یا `packages/database` در `apps/web` وجود ندارد.
- **نگهداری نشست و Open Redirect در فرانت‌اند:** نشست بر پایهٔ کوکی `HttpOnly` با `credentials: "include"` است، هیچ توکنی در `localStorage`/`sessionStorage` نیست، و `safeReturnTo()` مسیرهای خارجی و خطرناک را مسدود می‌کند.
- **قواعد دامنهٔ کلیدی:** `uq_interview_resource` (D-07)، `@@unique([userId])` و triggerهای `scientific_supervisor_assignments` (D-09)، عدد صحیح مثبت سن `IntegerAgeSchema` (D-01)، و تفکیک تأیید علمی و اجرایی سناریو در `approveExecutive` (D-11) در سطح دیتابیس/دامنه رعایت شده‌اند.
- **هدرهای دانلود خصوصی و آواتار:** `sendPrivateFile` هدرهای `Cache-Control: private, no-store`، `X-Content-Type-Options: nosniff` و RFC 5987 را تنظیم می‌کند؛ آواتارها به JPEG خالص محدود و در کلاینت re-encode می‌شوند.
- **پاکسازی لاگ ممیزی و نبود OTP فاز ۱:** هیچ رمز/هش/توکن/OTP در `audit_events` ثبت نمی‌شود و هیچ مسیر OTP پیامکی در فاز ۱ دیده نشد.
- **`.env`:** در `.gitignore` است و در تاریخچهٔ گیت کامیت نشده.
