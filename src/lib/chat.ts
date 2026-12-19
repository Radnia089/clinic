import { headers } from "next/headers";
import { Prisma } from "@/generated/prisma/client";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getCurrentPatient } from "@/lib/patient-auth";
import { patientFullName } from "@/lib/types";
import {
  CHAT_ROLE_HEADER,
  type ChatMemberDto,
  type ChatMessageDto,
  type ChatThreadDto,
} from "@/lib/chat-types";

export type { ChatMemberDto, ChatMessageDto, ChatThreadDto } from "@/lib/chat-types";

const MAX_BODY = 2000;
const MAX_TITLE = 48;
const MAX_MEMBERS = 40;
const SEND_LIMIT = 20;

export type ChatActor =
  | { kind: "patient"; id: string; name: string }
  | { kind: "staff"; id: string; name: string };

const sends = new Map<string, number[]>();

function patientActor(patient: { id: string; firstName: string; lastName: string }): ChatActor {
  return {
    kind: "patient",
    id: patient.id,
    name: patientFullName(patient) || "مشتری",
  };
}

export async function chatActor(): Promise<ChatActor | null> {
  const requested = (await headers()).get(CHAT_ROLE_HEADER);
  if (requested === "patient") {
    const patient = await getCurrentPatient();
    return patient ? patientActor(patient) : null;
  }
  if (requested === "staff") {
    const staff = await getCurrentUser();
    return staff ? { kind: "staff", id: staff.username, name: staff.name } : null;
  }
  const staff = await getCurrentUser();
  if (staff) return { kind: "staff", id: staff.username, name: staff.name };
  const patient = await getCurrentPatient();
  return patient ? patientActor(patient) : null;
}

function readerKey(actor: ChatActor) {
  return actor.kind === "patient" ? `p:${actor.id}` : `s:${actor.id}`;
}

function displayTitle(kind: string, title: string, actor: ChatActor) {
  if (kind === "direct" && actor.kind === "patient") return "کلینیک تندیس";
  return title.trim() || (kind === "direct" ? "گفتگوی خصوصی" : "گروه");
}

function cleanBody(value: unknown) {
  const body = String(value ?? "")
    .replace(/\u0000/g, "")
    .replace(/\r\n/g, "\n")
    .trim();
  if (!body) return { error: "پیام خالی است." } as const;
  if (body.length > MAX_BODY) return { error: "پیام طولانی است." } as const;
  return { body } as const;
}

function allowSend(actor: ChatActor) {
  const key = readerKey(actor);
  const now = Date.now();
  const recent = (sends.get(key) ?? []).filter((time) => now - time < 60_000);
  if (recent.length >= SEND_LIMIT) return false;
  recent.push(now);
  sends.set(key, recent);
  return true;
}

async function threadFor(actor: ChatActor, threadId: string) {
  const thread = await prisma.chatThread.findUnique({
    where: { id: threadId },
    include: {
      members: {
        include: {
          patient: { select: { id: true, firstName: true, lastName: true } },
        },
        orderBy: { createdAt: "asc" },
      },
    },
  });
  if (!thread) return null;
  if (actor.kind === "staff") return thread;
  if (thread.kind === "direct" && thread.patientId === actor.id) return thread;
  if (thread.members.some((member) => member.patientId === actor.id)) return thread;
  return null;
}

export async function listChatThreads(actor: ChatActor): Promise<ChatThreadDto[]> {
  if (actor.kind === "patient") {
    await prisma.chatThread.upsert({
      where: { patientId: actor.id },
      create: {
        kind: "direct",
        title: actor.name,
        patientId: actor.id,
      },
      update: {},
    });
  }

  const threads = await prisma.chatThread.findMany({
    where:
      actor.kind === "staff"
        ? {}
        : {
            OR: [{ patientId: actor.id }, { members: { some: { patientId: actor.id } } }],
          },
    orderBy: { updatedAt: "desc" },
    take: actor.kind === "staff" ? 80 : 40,
    select: {
      id: true,
      kind: true,
      title: true,
      updatedAt: true,
      _count: { select: { members: true } },
    },
  });

  const ids = threads.map((thread) => thread.id);
  const previews = new Map<string, string>();
  const fromPatient = new Map<string, boolean>();
  const unread = new Map<string, number>();
  if (ids.length > 0) {
    const latest = await prisma.chatMessage.findMany({
      where: { threadId: { in: ids } },
      orderBy: { createdAt: "desc" },
      distinct: ["threadId"],
      select: { threadId: true, body: true, senderKind: true },
    });
    for (const row of latest) {
      previews.set(row.threadId, row.body);
      fromPatient.set(row.threadId, row.senderKind === "patient");
    }

    const ownFilter =
      actor.kind === "staff"
        ? Prisma.sql`AND NOT (m.senderKind = 'staff' AND m.staffName = ${actor.name})`
        : Prisma.sql`AND NOT (m.senderKind = 'patient' AND m.patientId = ${actor.id})`;
    const counts = await prisma.$queryRaw<Array<{ threadId: string; n: number | bigint }>>(
      Prisma.sql`
        SELECT m.threadId as threadId, COUNT(*) as n
        FROM ChatMessage m
        LEFT JOIN ChatRead r
          ON r.threadId = m.threadId AND r.readerKey = ${readerKey(actor)}
        WHERE m.threadId IN (${Prisma.join(ids)})
          AND m.createdAt > COALESCE(r.readAt, '1970-01-01')
          ${ownFilter}
        GROUP BY m.threadId
      `
    );
    for (const row of counts) unread.set(row.threadId, Number(row.n));
  }

  return threads.map((thread) => ({
    id: thread.id,
    kind: thread.kind === "group" ? "group" : "direct",
    title: displayTitle(thread.kind, thread.title, actor),
    preview: (previews.get(thread.id) ?? "").slice(0, 80),
    updatedAt: thread.updatedAt.toISOString(),
    unread: unread.get(thread.id) ?? 0,
    lastFromPatient: fromPatient.get(thread.id) ?? false,
    memberCount: thread._count.members,
  }));
}

export async function readChatThread(actor: ChatActor, threadId: string) {
  const thread = await threadFor(actor, threadId);
  if (!thread) return null;

  const rows = await prisma.chatMessage.findMany({
    where: { threadId },
    orderBy: { createdAt: "desc" },
    take: 80,
    include: {
      patient: { select: { firstName: true, lastName: true } },
    },
  });

  await prisma.chatRead.upsert({
    where: { threadId_readerKey: { threadId, readerKey: readerKey(actor) } },
    create: { threadId, readerKey: readerKey(actor) },
    update: { readAt: new Date() },
  });

  const messages: ChatMessageDto[] = rows.reverse().map((row) => {
    const senderKind = row.senderKind === "staff" ? "staff" : "patient";
    const mine =
      actor.kind === "patient"
        ? senderKind === "patient" && row.patientId === actor.id
        : senderKind === "staff" && row.staffName === actor.name;
    const senderName =
      senderKind === "staff"
        ? row.staffName || "کلینیک"
        : row.patient
          ? patientFullName(row.patient)
          : "مشتری";
    return {
      id: row.id,
      body: row.body,
      senderKind,
      senderName,
      mine,
      createdAt: row.createdAt.toISOString(),
    };
  });

  const members: ChatMemberDto[] = thread.members.map((member) => ({
    id: member.patientId,
    name: patientFullName(member.patient) || "مشتری",
  }));

  return {
    thread: {
      id: thread.id,
      kind: thread.kind === "group" ? "group" : "direct",
      title: displayTitle(thread.kind, thread.title, actor),
      memberCount: members.length,
      members,
    },
    messages,
  };
}

export async function sendChatMessage(actor: ChatActor, threadId: string, raw: unknown) {
  const parsed = cleanBody(raw);
  if ("error" in parsed) return { error: parsed.error, status: 400 } as const;
  if (!allowSend(actor)) {
    return { error: "چند لحظه صبر کنید و دوباره بفرستید.", status: 429 } as const;
  }
  const thread = await threadFor(actor, threadId);
  if (!thread) return { error: "گفتگو پیدا نشد.", status: 404 } as const;

  await prisma.$transaction([
    prisma.chatMessage.create({
      data: {
        threadId,
        body: parsed.body,
        senderKind: actor.kind,
        patientId: actor.kind === "patient" ? actor.id : null,
        staffName: actor.kind === "staff" ? actor.name : "",
      },
    }),
    prisma.chatThread.update({
      where: { id: threadId },
      data: { updatedAt: new Date() },
    }),
    prisma.chatRead.upsert({
      where: { threadId_readerKey: { threadId, readerKey: readerKey(actor) } },
      create: { threadId, readerKey: readerKey(actor) },
      update: { readAt: new Date() },
    }),
  ]);

  return { ok: true } as const;
}

export async function openDirectThread(patientId: string) {
  const patient = await prisma.patient.findUnique({
    where: { id: patientId },
    select: { id: true, firstName: true, lastName: true },
  });
  if (!patient) return null;
  return prisma.chatThread.upsert({
    where: { patientId: patient.id },
    create: {
      kind: "direct",
      title: patientFullName(patient) || "مشتری",
      patientId: patient.id,
    },
    update: {},
    select: { id: true },
  });
}

export async function createGroupThread(titleRaw: unknown, patientIds: unknown, actor: ChatActor) {
  const title = String(titleRaw ?? "").trim().slice(0, MAX_TITLE);
  if (!title) return { error: "نام گروه را بنویسید.", status: 400 } as const;
  const ids = [...new Set(Array.isArray(patientIds) ? patientIds.map(String) : [])].slice(
    0,
    MAX_MEMBERS
  );
  const patients =
    ids.length === 0
      ? []
      : await prisma.patient.findMany({
          where: { id: { in: ids } },
          select: { id: true },
        });
  const thread = await prisma.chatThread.create({
    data: {
      kind: "group",
      title,
      members: {
        create: patients.map((patient) => ({ patientId: patient.id })),
      },
      messages: {
        create: {
          body: `${actor.name} گروه را ساخت.`,
          senderKind: "staff",
          staffName: actor.name,
        },
      },
    },
    select: { id: true },
  });
  return { id: thread.id } as const;
}

export async function addGroupMember(actor: ChatActor, threadId: string, patientId: string) {
  const thread = await threadFor(actor, threadId);
  if (!thread || thread.kind !== "group") {
    return { error: "گروه پیدا نشد.", status: 404 } as const;
  }
  if (thread.members.length >= MAX_MEMBERS) {
    return { error: "ظرفیت گروه پر است.", status: 400 } as const;
  }
  const patient = await prisma.patient.findUnique({
    where: { id: patientId },
    select: { id: true, firstName: true, lastName: true },
  });
  if (!patient) return { error: "مشتری پیدا نشد.", status: 404 } as const;
  await prisma.chatMember.upsert({
    where: { threadId_patientId: { threadId, patientId: patient.id } },
    create: { threadId, patientId: patient.id },
    update: {},
  });
  await prisma.chatMessage.create({
    data: {
      threadId,
      body: `${patientFullName(patient) || "مشتری"} به گروه اضافه شد.`,
      senderKind: "staff",
      staffName: actor.name,
    },
  });
  return { ok: true } as const;
}

export async function removeGroupMember(actor: ChatActor, threadId: string, patientId: string) {
  const thread = await threadFor(actor, threadId);
  if (!thread || thread.kind !== "group") {
    return { error: "گروه پیدا نشد.", status: 404 } as const;
  }
  const member = thread.members.find((item) => item.patientId === patientId);
  if (!member) return { ok: true } as const;
  await prisma.chatMember.delete({
    where: { threadId_patientId: { threadId, patientId } },
  });
  await prisma.chatMessage.create({
    data: {
      threadId,
      body: `${patientFullName(member.patient) || "مشتری"} از گروه خارج شد.`,
      senderKind: "staff",
      staffName: actor.name,
    },
  });
  return { ok: true } as const;
}

export async function searchChatPatients(queryRaw: string) {
  const query = queryRaw.trim().slice(0, 40);
  if (query.length < 2) return [];
  const patients = await prisma.patient.findMany({
    where: {
      OR: [
        { firstName: { contains: query } },
        { lastName: { contains: query } },
        { phone: { contains: query } },
      ],
    },
    take: 8,
    orderBy: { updatedAt: "desc" },
    select: { id: true, firstName: true, lastName: true, phone: true },
  });
  return patients.map((patient) => ({
    id: patient.id,
    name: patientFullName(patient) || "مشتری",
    phone: patient.phone,
  }));
}
