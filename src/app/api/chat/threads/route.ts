import { NextResponse } from "next/server";
import {
  chatActor,
  createGroupThread,
  listChatThreads,
  openDirectThread,
} from "@/lib/chat";

export const dynamic = "force-dynamic";

export async function GET() {
  const actor = await chatActor();
  if (!actor) return NextResponse.json({ error: "وارد نشده‌اید." }, { status: 401 });
  const threads = await listChatThreads(actor);
  return NextResponse.json({ threads });
}

export async function POST(request: Request) {
  const actor = await chatActor();
  if (!actor) return NextResponse.json({ error: "وارد نشده‌اید." }, { status: 401 });
  if (actor.kind !== "staff") {
    return NextResponse.json({ error: "فقط کلینیک می‌تواند گفتگو بسازد." }, { status: 403 });
  }

  const body = await request.json().catch(() => ({}));
  if (body.kind === "direct") {
    const thread = await openDirectThread(String(body.patientId ?? ""));
    if (!thread) return NextResponse.json({ error: "مشتری پیدا نشد." }, { status: 404 });
    return NextResponse.json({ id: thread.id });
  }

  const created = await createGroupThread(body.title, body.patientIds, actor);
  if ("error" in created) {
    return NextResponse.json({ error: created.error }, { status: created.status });
  }
  return NextResponse.json({ id: created.id });
}
