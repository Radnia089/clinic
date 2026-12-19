import { NextResponse } from "next/server";
import { chatActor, searchChatPatients } from "@/lib/chat";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const actor = await chatActor();
  if (!actor) return NextResponse.json({ error: "وارد نشده‌اید." }, { status: 401 });
  if (actor.kind !== "staff") {
    return NextResponse.json({ error: "فقط کلینیک به فهرست مشتریان دسترسی دارد." }, { status: 403 });
  }
  const query = new URL(request.url).searchParams.get("q") ?? "";
  const patients = await searchChatPatients(query);
  return NextResponse.json({ patients });
}
