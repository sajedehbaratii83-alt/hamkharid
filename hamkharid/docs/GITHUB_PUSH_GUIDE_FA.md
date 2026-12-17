# راهنمای قرار دادن فاز ۰ در گیت‌هاب

## یک‌بار برای همیشه (فقط فاز ۰)
1. به github.com بروید → **New repository**
2. نام: `hamkharid` — حتماً **Private** — گزینه‌های README/.gitignore را **خالی** بگذارید → Create
3. زیپ را باز کنید و داخل پوشه‌ی `hamkharid` ترمینال را باز کنید.

```bash
git init
git branch -M main
git add .
git commit -m "docs: phase 0 - discovery and specification"
git tag phase-0
git remote add origin https://github.com/YOUR-USERNAME/hamkharid.git
git push -u origin main --tags
```
(به‌جای `YOUR-USERNAME` نام کاربری خودتان را بگذارید.)

## برای فازهای بعد
فایل جدید را روی پوشه‌ی قبلی کپی کنید (جایگزین فایل‌های هم‌نام)، سپس:
```bash
git add .
git commit -m "<پیام commit که من می‌دهم>"
git tag phase-N
git push && git push --tags
```

## نکات ایمنی
- فایل `.env` را هرگز commit نکنید (در `.gitignore` هست).
- اگر اشتباهی رمز/کلیدی push شد، همان لحظه آن کلید را در سرویس مربوطه **باطل و عوض** کنید.

## فاز ۱
```bash
git add .
git commit -m "feat: phase 1 - foundation, RTL design system, PWA base"
git tag phase-1
git push && git push --tags
```
قبل از commit حتماً `npm install` را اجرا کنید و `package-lock.json` را هم اضافه کنید.

## فاز ۲
```bash
git add .
git commit -m "feat: phase 2 - postgres schema, phone OTP auth, sessions, roles"
git tag phase-2
git push && git push --tags
```
**هشدار:** فایل `.env.local` شامل `DATABASE_URL` و `OTP_HASH_SECRET` است و در `.gitignore` هست؛ قبل از push با `git status` مطمئن شوید در لیست نیست.

## فاز ۳
```bash
git add .
git commit -m "feat: phase 3 - marketplace, group-buy domain, search, interest flow"
git tag phase-3
git push && git push --tags
```

## فاز ۴
```bash
git add .
git commit -m "feat: phase 4 - buyer requests, seller offers, comparison and selection"
git tag phase-4
git push && git push --tags
```

## فاز ۵
```bash
git add .
git commit -m "feat: phase 5 - orders, sandbox payments, refunds, fulfillment (policy-driven)"
git tag phase-5
git push && git push --tags
```
