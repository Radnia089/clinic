import { NextResponse } from "next/server";
import { chatActor, readChatThread, sendChatMessage } from "@/lib/chat";

export const dynamic = "force-dynamic";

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
  const body = await request.json().catch(() => ({}));
  const result = await sendChatMessage(actor, id, body.body);
  if ("error" in result) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }
  return NextResponse.json({ ok: true });
}
