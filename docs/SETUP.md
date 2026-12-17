# راهنمای اجرا (فاز ۲)

## پیش‌نیازها
- **Node.js ۲۰.۱۲ یا بالاتر** (پیشنهادی ۲۲): <https://nodejs.org>
- **PostgreSQL ۱۳ یا بالاتر** (محلی یا ابری). ساده‌ترین راه‌ها:
  - **Docker:** `docker run --name hamkharid-db -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=hamkharid -p 5432:5432 -d postgres:16`
  - **ابری رایگان:** [Neon](https://neon.tech) (یا از Vercel → Storage → Neon).

## اجرای محلی
```bash
npm install
cp .env.example .env.local          # در ویندوز: copy
```
فایل `.env.local` را باز کنید و این‌ها را پر کنید:
```env
DATABASE_URL=postgres://postgres:postgres@localhost:5432/hamkharid
OTP_HASH_SECRET=<یک رشته‌ی ۳۲+ کاراکتری؛ ساخت: openssl rand -base64 48>
ENABLE_MOCK_SMS=true               # فقط توسعه؛ کد تأیید در ترمینال و کادر توسعه نمایش داده می‌شود
```
سپس:
```bash
npm run db:migrate                  # ساخت جدول‌ها (و دسته‌بندی‌ها)
npm run db:seed:dev                 # اختیاری: کاربران نمونه‌ی خیالی (فقط دیتابیس محلی/توسعه)
npm run db:seed:demo                # اختیاری: خریدهای گروهی + درخواست‌های خرید و پیشنهادهای نمونه با برچسب «نمونه آزمایشی» (بعد از seed:dev)
npm run dev                         # http://localhost:3000
```
**امتحان ورود:** `/login` → شماره‌ی موبایل (مثلاً `09000000002` از seed، یا هر شماره‌ی دلخواه) → کد در کادر «فقط محیط توسعه» و ترمینال دیده می‌شود → وارد می‌شوید و به `/account` می‌روید.

> فروشنده‌های نمونه‌ی تأییدشده برای امتحان پیشنهاد دادن: `09000000003` و (بعد از `db:seed:demo`) `09000000004` و `09000000005`؛ خریدار نمونه `09000000002`.

> کاربران seed: `09000000001` (مدیر)، `09000000002` (خریدار)، `09000000003` (فروشنده‌ی تأییدشده). هرگز روی محیط واقعی نگذارید؛ اسکریپت خودش جلوی این کار را می‌گیرد.

## تست و بررسی
```bash
npm run lint && npm run typecheck && npm test && npm run build
```
**تست یکپارچه با Postgres واقعی** (روی یک دیتابیس **دورریختنی**؛ مایگریشن‌ها روی آن اجرا می‌شوند):
```bash
TEST_DATABASE_URL=postgres://postgres:postgres@localhost:5432/hamkharid_test npm test
```
بدون `TEST_DATABASE_URL` این بخش خودکار رد (skip) می‌شود. در گیت‌هاب، job به نام `integration` همین کار را روی Postgres واقعی انجام می‌دهد.

## پرداخت آزمایشی (فاز ۵) — پول واقعی در کار نیست
به‌صورت پیش‌فرض **خاموش** است (سایت مثل فاز ۴ فقط «ثبت علاقه‌مندی» دارد). برای امتحان جریان سفارش و پرداخت، این‌ها را در `.env.local` بگذارید (نمونه‌ی کامل در `.env.example`):
```env
PAYMENT_PROVIDER=test
PAYMENT_WEBHOOK_SECRET=<رشته‌ی ۳۲+ کاراکتری>
PAYMENT_POLICY_JSON={"groupBuyPaymentTiming":"pay_on_join","groupBuyPriceRule":"final_tier_for_all","groupBuyFailedThreshold":"refund_all","groupBuyWithdrawBeforeClose":true,"buyerCancelUntil":"before_shipping","orderPaymentWindowMinutes":30,"completionGraceDays":0}
```
> ⚠️ مقادیر `PAYMENT_POLICY_JSON` **نمونه‌ی آزمایشی‌اند و تصمیم کسب‌وکار نیستند**؛ قواعد پولی باید توسط شما تأیید شوند (`docs/OPEN_QUESTIONS.md`، سؤال‌های ۱، ۲، ۹، ۱۰، ۱۶ تا ۲۱).
> درگاه آزمایشی فقط روی دیتابیس/محیط توسعه کار می‌کند؛ در production برنامه با `PAYMENT_PROVIDER=test` **اصلاً بالا نمی‌آید**.

سپس: صفحه‌ی یک خرید گروهی ← «پرداخت و پیوستن» ← آدرس ← پرداخت ← صفحه‌ی درگاه آزمایشی (`/dev/pay/...`) ← «پرداخت موفق». سفارش‌ها در `/account/orders`، و فروشنده‌ی نمونه (`09000000003`) سفارش‌های پرداخت‌شده را در `/account/sales` می‌بیند. پاکسازی/تسویه‌ی روزانه: `GET /api/cron/orders` با هدر `Authorization: Bearer <CRON_SECRET>` (برای امتحان دستی).

## تست مرورگری (Playwright) — RTL، موبایل/دسکتاپ، جریان ثبت علاقه‌مندی
پیش‌نیاز: مایگریشن + `db:seed:dev` + `db:seed:demo` + `ENABLE_MOCK_SMS=true` در `.env.local`.
```bash
npx playwright install chromium     # فقط بار اول
npm run test:e2e
```
تست‌ها هم با نمای موبایل (Pixel 7) و هم دسکتاپ اجرا می‌شوند: RTL، نبود اسکرول افقی، لینک «پرش به محتوا»، ارقام فارسی، جست‌وجو، صفحه‌ی جزئیات، و ثبت/انصراف علاقه‌مندی با ورود واقعی (کد از کادر توسعه خوانده می‌شود).

## مایگریشن‌ها
`npm run db:migrate` مایگریشن‌های جدید را اجرا می‌کند (امن برای اجرای مکرر). فایل‌های اعمال‌شده را **ویرایش نکنید**؛ برای هر تغییر یک فایل جدید بسازید. توضیح کامل: `docs/DATABASE.md`.

## انتشار روی Vercel (فاز ۲)
1. **دیتابیس:** در Vercel → پروژه → **Storage → Create → Neon (Postgres)** و به پروژه وصل کنید. متغیرهای `DATABASE_URL` (pooled) و `DATABASE_URL_UNPOOLED` خودکار اضافه می‌شوند.
2. **متغیرها** (Settings → Environment Variables، برای Production و Preview):
   - `OTP_HASH_SECRET` — رشته‌ی تصادفی ۳۲+ کاراکتری (برای Production و Preview **متفاوت** باشد)
   - `CRON_SECRET` — رشته‌ی تصادفی ۱۶+ کاراکتری (Vercel خودش آن را به‌صورت Bearer به cron می‌فرستد)
   - `APP_URL` — آدرس نهایی سایت
   - **هرگز** `ENABLE_MOCK_SMS=true` در Production؛ برنامه در این حالت عمداً بالا نمی‌آید.
3. **مایگریشن روی دیتابیس Vercel/Neon** (از کامپیوتر خودتان): مقدار `DATABASE_URL_UNPOOLED` را در `.env.local` بگذارید (یا موقتاً در ترمینال export کنید) و `npm run db:migrate` را بزنید. قبل از Production یک بار روی Preview/branch تست کنید.
4. Deploy.
5. **محدودیت مهم:** تا وقتی **سرویس پیامک واقعی** وصل نشده، در Production ارسال کد تأیید کار نمی‌کند (کاربر پیام «ارسال پیامک انجام نشد» می‌بیند). برای Preview می‌توانید موقتاً `ENABLE_MOCK_SMS=true` و `ALLOW_MOCK_SMS_IN_PREVIEW=true` بگذارید (فقط برای تست خودتان، آدرس را عمومی نکنید).
6. سه Cron (`vercel.json`) روزی یک‌بار اجرا می‌شوند: پاکسازی داده‌های منقضی، ثبت وضعیت نهایی خریدهای گروهیِ مهلت‌گذشته، و ثبت انقضای درخواست‌های خرید.
7. تا فاز ۶ (ثبت‌نام و تأیید فروشنده) فروشنده‌ی واقعی را فقط ادمین می‌تواند در دیتابیس بسازد: یک ردیف `seller_profiles` با `verification_status='verified'` و نقش `seller` در `user_roles`. محدودیت‌های Cron به پلن Vercel بستگی دارد؛ قبل از تکیه بر آن در مستندات Vercel بررسی کنید.

## عیب‌یابی
| پیام | معنی |
|---|---|
| «سرویس ورود موقتاً در دسترس نیست» | `DATABASE_URL` یا `OTP_HASH_SECRET` تنظیم نیست، یا دیتابیس در دسترس نیست (لاگ سرور را ببینید) |
| برنامه بالا نمی‌آید: `ENABLE_MOCK_SMS must never be true...` | محافظ امنیتی؛ در Production این متغیر را `false` کنید |
| `Migration "...sql" was changed after being applied` | یک مایگریشن اعمال‌شده را ویرایش کرده‌اید؛ تغییر را برگردانید و فایل جدید بسازید |

## فاز ۶ — پنل ادمین، فروشنده و تصاویر
۱. مایگریشن جدید (`0006`) را اجرا کنید: `npm run db:migrate`.
۲. **اولین ادمین:** یک‌بار با شماره‌ی خودتان وارد سایت شوید (تا حساب ساخته شود)، سپس روی سیستم خودتان:
   ```bash
   npm run user:role -- +989121234567 admin
   ```
   (نقش‌های `moderator` و `support` هم همین‌طور؛ برای برداشتن نقش، `--revoke` را اضافه کنید.) پس از آن «پنل مدیریت» در صفحه‌ی `/account` دیده می‌شود.
۳. **ذخیره‌ی تصویر (اختیاری):** در Vercel ← Storage یک Blob store بسازید و توکن را در `BLOB_READ_WRITE_TOKEN` بگذارید. بدون آن، فروشنده‌ها بدون تصویر آگهی می‌سازند.
۴. بعد از `npm install` (بسته‌ی `@vercel/blob` اضافه شده) حتماً یک بار آپلود تصویر را روی Preview امتحان کنید؛ این بخش اینجا اجرا نشده است.

