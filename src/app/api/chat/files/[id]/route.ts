import { NextResponse } from "next/server";
import { chatActor, readChatAttachment } from "@/lib/chat";
import { chatFileContentType } from "@/lib/chat-files";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const actor = await chatActor();
  if (!actor) return NextResponse.json({ error: "وارد نشده‌اید." }, { status: 401 });
  const { id } = await params;
  const file = await readChatAttachment(actor, id);
  if (!file) return NextResponse.json({ error: "فایل پیدا نشد." }, { status: 404 });

  const encoded = encodeURIComponent(file.name);
  return new NextResponse(new Uint8Array(file.bytes), {
    headers: {
      "Content-Type": chatFileContentType(file.kind, file.name),
      "Content-Disposition": `inline; filename*=UTF-8''${encoded}`,
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
