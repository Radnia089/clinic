# اپ اندروید پنل کلینیک تندیس

نسخهٔ اندروید پنل کلینیک — همان تجربهٔ وب `/clinic` داخل WebView تمام‌صفحه.

- نام اپ: **تندیس کلینیک**
- پکیج: `ir.tandisclinicyazd.clinic`
- آدرس پیش‌فرض: `https://tandisclinicyazd.ir/clinic`

نسخهٔ نصب از مسیر `/api/clinic-app-download` خوانده می‌شود و فقط برای کارکنان واردشده در پنل کلینیک در دسترس است. فایل را روی سرور در `.data/tandis-clinic.apk` بگذارید؛ داخل مخزن یا ایمیج قرار نمی‌گیرد.

## ساخت APK

```bash
cd android-clinic
./gradlew assembleRelease
```

خروجی:

- Debug: `app/build/outputs/apk/debug/app-debug.apk`
- Release: `app/build/outputs/apk/release/app-release-unsigned.apk`

برای نصب روی گوشی، خروجی release باید امضا شود.

برای تغییر آدرس سرور، مقدار `CLINIC_APP_URL` را در `app/build.gradle.kts` ویرایش کنید.
