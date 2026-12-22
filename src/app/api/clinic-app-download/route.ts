import { NextResponse } from "next/server";
import { promises as fs } from "fs";
import path from "path";
import { getCurrentUser } from "@/lib/auth";

/** فایل نصب پنل کلینیک روی دیسک سرور است، نه داخل مخزن یا ایمیج. */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const file = path.join(process.cwd(), ".data", "tandis-clinic.apk");
  const buffer = await fs.readFile(file).catch(() => null);
  if (!buffer) {
    return new NextResponse(
      `<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><title>اپ کلینیک</title><body style="font-family:sans-serif;padding:24px;text-align:right"><p>فایل نصب اپ کلینیک هنوز روی سرور قرار نگرفته است.</p></body></html>`,
      {
        status: 404,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "private, no-store",
        },
      }
    );
  }

  return new NextResponse(buffer, {
    headers: {
      "Content-Type": "application/vnd.android.package-archive",
      "Content-Disposition": 'attachment; filename="tandis-clinic.apk"',
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
