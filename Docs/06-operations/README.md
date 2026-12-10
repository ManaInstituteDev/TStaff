# عملیات، پشتیبان‌گیری و استقرار در ایران (Operations & Infrastructure)

## توپولوژی استقرار اولیه (Production)
- **VPS-A (برنامه):** Reverse Proxy (Nginx/Caddy) + API NestJS + Worker + Static Web Build.
- **VPS-B (پایگاه داده):** PostgreSQL با NVMe، اتصال امن صرفاً از طریق Private Network/VPN.
- **Object Storage:** ذخیره‌سازی S3 سازگار با موقعیت جغرافیایی ایران.
- **Backup Repository:** مخزن بکاپ مستقل خارج از سرورهای اجرا برای Disaster Recovery.

## اهداف سنجه بازیابی (Targets)
- **RPO <= 1 ساعت:** از طریق تهیه پشتیبان پایه (Base Backup) و آرشیو WAL.
- **RTO <= 4 ساعت:** از طریق Runbook بازگردانی استاندارد و دیتابیس جایگزین.

## ذخیره‌سازی فایل خصوصی و متغیرهای اجرا
- فایل‌های باینری خارج از PostgreSQL نگهداری می‌شوند؛ جدول `stored_objects` فقط فراداده، `storage_provider` (`LOCAL` یا `S3`)، `bucket` و وضعیت اسکن را ذخیره می‌کند تا فایل‌های قبلی با تغییر ارائه‌دهنده گم نشوند.
- در توسعه، آداپتور خصوصی محلی (`FILE_STORAGE_PROVIDER=LOCAL`، مسیر `PRIVATE_FILES_DIR` با پیش‌فرض `var/private-files`) فعال است. برای S3 متغیرهای `S3_BUCKET`، `S3_ENDPOINT`، `S3_REGION`، `S3_ACCESS_KEY`، `S3_SECRET_KEY` و `S3_FORCE_PATH_STYLE` تنظیم می‌شوند؛ `S3_SERVER_SIDE_ENCRYPTION=AES256` اختیاری است. سقف پیش‌فرض PDF/DOCX برابر `FILE_MAX_BYTES=26214400` است.
- پس از `npm run build` می‌توان API را با `node --env-file=.env apps/api/dist/main.js` اجرا کرد. `scripts/seed-data.mjs` فقط برای دادهٔ آزمایشی محیط توسعه و گذرواژهٔ ثابت آن است.

## راه‌اندازی نسخهٔ انتشار

1. در محیط اجرای فرمان‌ها، `DATABASE_URL` را روی پایگاه PostgreSQL تازه تنظیم کنید. `npm run db:generate`، `npm run build -w @tstaff/database` و سپس `npm run prisma:deploy -w @tstaff/database` را اجرا کنید. مهاجرت‌ها، از جمله دادهٔ مرجع استان‌ها (FR-048)، روی پایگاه تازه اعمال می‌شوند.
2. شمارهٔ همراه مدیر سامانه را در `INITIAL_ADMIN_PHONE` و گذرواژهٔ یکتا با حداقل ۱۲ کاراکتر را در `INITIAL_ADMIN_PASSWORD` از مسیر امن تأمین کنید. `npm run db:bootstrap-release` نقش‌های مرجع و یک حساب مدیر سامانه ایجاد می‌کند. اجرای دوباره برای همان حساب، حساب یا گذرواژه را تغییر نمی‌دهد.
3. برای استقرار ورسل، `DATABASE_URL` را به‌عنوان متغیر حساس در محیط Production تنظیم کنید. وب و API روی یک دامنه‌اند و وب با مسیر نسبی `/api/v1` کار می‌کند. در صورت تنظیم `VITE_API_URL` در داشبورد، مقدار آن باید `/api/v1` باشد. Worker و سرویس اسکن فایل چرخهٔ اجرای مستقل دارند. برای فایل‌های پایدار، از فراهم‌کنندهٔ خصوصی S3 سازگار استفاده کنید.
4. پیش از انتشار، پاسخ JSON مسیر سلامت API، ورود مدیر سامانه و ساخت نقش‌های مدیریتی را بررسی کنید. آزمون مجوز ساخت مدیران (D-11) باید نشان دهد که مدیر پیگیری برای ساخت مدیر پشتیبانی پاسخ ۴۰۳ می‌گیرد. پس از انتشار همان فرم ورود و نبود میان‌برها و دکمهٔ بازنشانی را در دامنهٔ تولید بررسی کنید.

برای ساخت مدیر اولیه در پایگاه تازه از طریق ورسل، `INITIAL_ADMIN_BOOTSTRAP=true` را همراه با متغیرهای حساس `INITIAL_ADMIN_PHONE` و `INITIAL_ADMIN_PASSWORD` فقط برای استقرار اولیهٔ Production تنظیم کنید. پس از ایجاد حساب، این سه متغیر را از تنظیمات ورسل بردارید. اتصال Neon با `DATABASE_URL` برای اجرای API باقی می‌ماند.

