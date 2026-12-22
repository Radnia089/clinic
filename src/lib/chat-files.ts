import { randomBytes } from "node:crypto";
import { mkdir, readdir, readFile, stat, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { prisma } from "@/lib/db";
import { shrinkToJpeg } from "@/lib/stored-upload";

export const CHAT_UPLOAD_MAX_BYTES = 8 * 1024 * 1024;
export const CHAT_IMAGE_STORE_BYTES = 320 * 1024;
export const CHAT_IMAGE_HARD_BYTES = 400 * 1024;
export const CHAT_PDF_MAX_BYTES = 700 * 1024;
export const CHAT_VOICE_MAX_BYTES = 700 * 1024;
export const CHAT_FILES_BUDGET_BYTES = 300 * 1024 * 1024;

const VOICE_EXT = new Set(["webm", "ogg", "mp4", "m4a", "mp3"]);

const FILE_ID = /^[a-f0-9]{24}$/;
const REMOVED_NOTE = "فایل قدیمی به‌خاطر پر شدن فضا پاک شد.";

export type StoredChatFile = {
  id: string;
  kind: "image" | "pdf" | "voice";
  name: string;
  bytes: number;
};

function chatFilesDir() {
  return path.join(process.cwd(), ".data", "chat-files");
}

export function chatVoiceExt(name: string) {
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  return VOICE_EXT.has(ext) ? ext : "webm";
}

export function chatFileContentType(kind: string, name: string) {
  if (kind === "pdf") return "application/pdf";
  if (kind === "voice") {
    const ext = chatVoiceExt(name);
    if (ext === "ogg") return "audio/ogg";
    if (ext === "mp4" || ext === "m4a") return "audio/mp4";
    if (ext === "mp3") return "audio/mpeg";
    return "audio/webm";
  }
  return "image/jpeg";
}

export function chatFilePath(id: string, kind: string, name = "") {
  if (!FILE_ID.test(id)) return null;
  const ext =
    kind === "pdf" ? "pdf" : kind === "image" ? "jpg" : kind === "voice" ? chatVoiceExt(name) : null;
  if (!ext) return null;
  return path.join(chatFilesDir(), `${id}.${ext}`);
}

export function safeChatFileName(raw: string, fallback: string) {
  const base = raw.replace(/\\/g, "/").split("/").pop() ?? "";
  const cleaned = base.replace(/[\u0000-\u001f]/g, "").trim().slice(0, 80);
  return cleaned || fallback;
}

function looksLikePdf(bytes: Buffer) {
  return bytes.subarray(0, 5).toString("latin1") === "%PDF-";
}

function voiceKind(file: File, name: string, bytes: Buffer) {
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  const mime = file.type.toLowerCase();
  const webm = bytes.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]));
  const ogg = bytes.subarray(0, 4).toString("latin1") === "OggS";
  const mp4 = bytes.subarray(4, 8).toString("latin1") === "ftyp";
  const mp3 =
    bytes.subarray(0, 3).toString("latin1") === "ID3" ||
    (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0);
  if (webm || mime.includes("webm") || ext === "webm") return webm ? "webm" : null;
  if (ogg || mime.includes("ogg") || ext === "ogg") return ogg ? "ogg" : null;
  if (mp4 || mime.includes("mp4") || mime.includes("m4a") || ext === "mp4" || ext === "m4a") {
    return mp4 ? (ext === "m4a" ? "m4a" : "mp4") : null;
  }
  if (mp3 || mime.includes("mpeg") || ext === "mp3") return mp3 ? "mp3" : null;
  if (mime.startsWith("audio/")) return null;
  return undefined;
}

async function shrinkChatJpeg(input: Buffer) {
  const attempts: Array<[number, number]> = [
    [1280, 68],
    [1080, 60],
    [900, 52],
    [720, 46],
  ];
  let last: Buffer | null = null;
  for (const [edge, quality] of attempts) {
    last = await shrinkToJpeg(input, edge, quality);
    if (last.length <= CHAT_IMAGE_STORE_BYTES) return last;
  }
  if (last && last.length <= CHAT_IMAGE_HARD_BYTES) return last;
  throw new Error("image_too_large");
}

export async function prepareChatUpload(file: File): Promise<
  | { file: StoredChatFile; data: Buffer }
  | { error: string }
> {
  if (file.size <= 0) return { error: "فایل خالی است." };
  if (file.size > CHAT_UPLOAD_MAX_BYTES) {
    return { error: "فایل بزرگ است. عکس، ویس یا PDF کوچک‌تری بفرستید." };
  }

  const input = Buffer.from(await file.arrayBuffer());
  const name = safeChatFileName(file.name, "file");
  const voice = voiceKind(file, name, input);
  if (voice === null) return { error: "این ویس خوانده نشد. دوباره ضبط کنید." };
  if (voice) {
    if (input.length > CHAT_VOICE_MAX_BYTES) {
      return { error: "ویس باید حداکثر ۷۰۰ کیلوبایت باشد. پیام کوتاه‌تری ضبط کنید." };
    }
    return {
      file: {
        id: randomBytes(12).toString("hex"),
        kind: "voice",
        name: `voice.${voice}`,
        bytes: input.length,
      },
      data: input,
    };
  }

  const pdf = file.type === "application/pdf" || /\.pdf$/i.test(name) || looksLikePdf(input);

  if (pdf) {
    if (!looksLikePdf(input)) return { error: "این فایل PDF خوانده نشد." };
    if (input.length > CHAT_PDF_MAX_BYTES) {
      return { error: "PDF باید حداکثر ۷۰۰ کیلوبایت باشد. از صفحه‌ها عکس بگیرید." };
    }
    return {
      file: {
        id: randomBytes(12).toString("hex"),
        kind: "pdf",
        name: name.toLowerCase().endsWith(".pdf") ? name : `${name}.pdf`,
        bytes: input.length,
      },
      data: input,
    };
  }

  const imageLike =
    file.type.startsWith("image/") ||
    /\.(jpe?g|png|webp|gif|bmp|heic|heif)$/i.test(name);
  if (!imageLike) {
    return { error: "فقط عکس، ویس یا PDF می‌توانید بفرستید." };
  }

  try {
    const jpeg = await shrinkChatJpeg(input);
    return {
      file: {
        id: randomBytes(12).toString("hex"),
        kind: "image",
        name: "photo.jpg",
        bytes: jpeg.length,
      },
      data: jpeg,
    };
  } catch {
    return { error: "این عکس خوانده نشد. یک عکس دیگر بگیرید." };
  }
}

export async function writeChatFile(stored: StoredChatFile, data: Buffer) {
  const file = chatFilePath(stored.id, stored.kind, stored.name);
  if (!file) throw new Error("bad_chat_file");
  await mkdir(chatFilesDir(), { recursive: true });
  await writeFile(file, data);
}

export async function removeChatFile(id: string, kind: string, name = "") {
  const file = chatFilePath(id, kind, name);
  if (!file) return;
  await unlink(file).catch(() => undefined);
}

export async function readChatFileBytes(id: string, kind: string, name = "") {
  const file = chatFilePath(id, kind, name);
  if (!file) return null;
  try {
    return await readFile(file);
  } catch {
    return null;
  }
}

async function storedChatBytes() {
  const rows = await prisma.chatMessage.aggregate({
    _sum: { attachmentBytes: true },
  });
  return rows._sum.attachmentBytes ?? 0;
}

/** قدیمی‌ترین پیوست‌ها را پاک می‌کند تا مجموع فایل‌های گفتگو از سقف رد نشود. */
export async function makeRoomForChatFile(incomingBytes: number) {
  let used = await storedChatBytes();
  while (used + incomingBytes > CHAT_FILES_BUDGET_BYTES) {
    const row = await prisma.chatMessage.findFirst({
      where: { attachmentBytes: { gt: 0 } },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        body: true,
        attachmentId: true,
        attachmentKind: true,
        attachmentName: true,
        attachmentBytes: true,
      },
    });
    if (!row) return false;
    await removeChatFile(row.attachmentId, row.attachmentKind, row.attachmentName);
    await prisma.chatMessage.update({
      where: { id: row.id },
      data: {
        attachmentId: "",
        attachmentKind: "",
        attachmentName: "",
        attachmentBytes: 0,
        body: row.body.trim() ? row.body : REMOVED_NOTE,
      },
    });
    used = Math.max(0, used - row.attachmentBytes);
  }

  return true;
}

export async function removeChatFiles(
  files: Array<{ attachmentId: string; attachmentKind: string; attachmentName?: string }>
) {
  for (const file of files) {
    if (!file.attachmentId) continue;
    await removeChatFile(file.attachmentId, file.attachmentKind, file.attachmentName ?? "");
  }
}

export async function sweepOrphanChatFiles(minAgeMs = 60 * 60 * 1000) {
  const dir = chatFilesDir();
  let names: string[] = [];
  try {
    names = await readdir(dir);
  } catch {
    return;
  }
  const referenced = new Set(
    (
      await prisma.chatMessage.findMany({
        where: { attachmentId: { not: "" } },
        select: { attachmentId: true },
      })
    ).map((row) => row.attachmentId)
  );
  const now = Date.now();
  for (const name of names) {
    const id = name.replace(/\.(jpg|pdf|webm|ogg|mp4|m4a|mp3)$/i, "");
    if (!FILE_ID.test(id) || referenced.has(id)) continue;
    const file = path.join(dir, name);
    const info = await stat(file).catch(() => null);
    if (!info?.isFile()) continue;
    if (minAgeMs > 0 && now - info.mtimeMs < minAgeMs) continue;
    await unlink(file).catch(() => undefined);
  }
}
