# استقرار مکتب روی Docker پارس‌پک

شاخهٔ `codex/parspack` از مخزن `ManaInstituteDev/TStaff` تصاویر وب، API و Worker را در GHCR با برچسب‌های `parspack` و SHA کامیت منتشر می‌کند. در پارس‌پک قالب Docker Compose و فایل `docker-compose.yaml` را انتخاب کنید. اگر رجیستری خصوصی است، دسترسی فقط‌خواندنی برای Pull را در پنل تعریف کنید.

## تنظیمات و اولین استقرار

1. در Production پارس‌پک، `DATABASE_URL`، `S3_ACCESS_KEY` و `S3_SECRET_KEY` را به‌عنوان Secret تنظیم کنید. `S3_ENDPOINT`، `S3_BUCKET` و `S3_REGION` باید به باکت خصوصی موجود اشاره کنند. پیش از اتصال PostgreSQL فعلی، سازگاری نسخه‌ها و اجرای هم‌زمان Workerها را بررسی کنید.
2. تصاویر مورد تأیید CI را با قرار دادن SHA کامل کامیت در `MAKTAB_IMAGE_TAG` انتخاب کنید. سرویس `web` را از پورت داخلی `8080` با HTTPS منتشر کنید. Nginx درخواست‌های `/api/v1` را در همان مبدأ به سرویس `api` می‌فرستد.
3. پیش از بالا آوردن سرویس‌ها، مهاجرت زیر را یک‌بار در کانتینر API اجرا کنید. در هاست دارای Docker Compose، دستور معادل آن چنین است.

   ```sh
   docker compose -f docker-compose.yaml run --rm --no-deps api npm run prisma:deploy -w @tstaff/database
   ```

4. این گام فقط برای پایگاه تازه است. برای پایگاه تازه، `INITIAL_ADMIN_PHONE` و `INITIAL_ADMIN_PASSWORD` را فقط به اجرای یک‌بارهٔ اسکریپت راه‌اندازی بدهید. در Docker Compose این دو متغیر را از محیط امن همان نشست عبور دهید.

   ```sh
   docker compose -f docker-compose.yaml run --rm --no-deps -e INITIAL_ADMIN_PHONE -e INITIAL_ADMIN_PASSWORD api node scripts/bootstrap-release.mjs
   docker compose -f docker-compose.yaml up -d
   ```

5. روی دامنهٔ پارس‌پک، `/api/v1/health` باید `database: connected` گزارش دهد. سپس ورود مدیر سامانه، دسترسی به فهرست مدیران و رد ساخت مدیر پشتیبانی برای مدیر پیگیری (D-11) را بررسی کنید. ذخیرهٔ فایل در Tigris و اسکن آن با ClamAV را پیش از پذیرش فایل واقعی بررسی کنید.

برای بازگشت، `MAKTAB_IMAGE_TAG` را روی SHA آخرین نسخهٔ سازگار با داده‌های فعلی تنظیم و سرویس‌ها را دوباره مستقر کنید.
