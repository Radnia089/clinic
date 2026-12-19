import { NextResponse } from "next/server";
import { addGroupMember, chatActor, removeGroupMember } from "@/lib/chat";

export const dynamic = "force-dynamic";

async function staffOnly() {
  const actor = await chatActor();
  if (!actor) return { error: NextResponse.json({ error: "وارد نشده‌اید." }, { status: 401 }) };
  if (actor.kind !== "staff") {
    return { error: NextResponse.json({ error: "فقط کلینیک می‌تواند اعضا را تغییر دهد." }, { status: 403 }) };
  }
  return { actor };
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const gate = await staffOnly();
  if ("error" in gate && gate.error) return gate.error;
  const { id } = await params;
  const body = await request.json().catch(() => ({}));
  const result = await addGroupMember(gate.actor, id, String(body.patientId ?? ""));
  if ("error" in result) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }
  return NextResponse.json({ ok: true });
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const gate = await staffOnly();
  if ("error" in gate && gate.error) return gate.error;
  const { id } = await params;
  const body = await request.json().catch(() => ({}));
  const result = await removeGroupMember(gate.actor, id, String(body.patientId ?? ""));
  if ("error" in result) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }
  return NextResponse.json({ ok: true });
}
