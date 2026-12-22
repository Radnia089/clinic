import { NextResponse } from "next/server";
import { chatActor, readChatThread, sendChatMessage } from "@/lib/chat";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const actor = await chatActor();
  if (!actor) return NextResponse.json({ error: "وارد نشده‌اید." }, { status: 401 });
  const { id } = await params;
  const data = await readChatThread(actor, id);
  if (!data) return NextResponse.json({ error: "گفتگو پیدا نشد." }, { status: 404 });
  return NextResponse.json(data);
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const actor = await chatActor();
  if (!actor) return NextResponse.json({ error: "وارد نشده‌اید." }, { status: 401 });
  const { id } = await params;
  const contentType = request.headers.get("content-type") ?? "";
  let text: unknown = "";
  let upload: File | null = null;
  if (contentType.includes("multipart/form-data")) {
    const form = await request.formData().catch(() => null);
    if (!form) return NextResponse.json({ error: "فایل خوانده نشد." }, { status: 400 });
    text = form.get("body");
    const file = form.get("file");
    upload = file instanceof File && file.size > 0 ? file : null;
  } else {
    const body = await request.json().catch(() => ({}));
    text = body.body;
  }
  const result = await sendChatMessage(actor, id, text, upload);
  if ("error" in result) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }
  return NextResponse.json({ ok: true });
}
