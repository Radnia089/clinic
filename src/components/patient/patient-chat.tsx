"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, MessageCircle, Send, Users } from "lucide-react";
import { ChatAttachmentView } from "@/components/chat/chat-attachment";
import { ChatFilePicker } from "@/components/chat/chat-file-picker";
import { chatTime } from "@/lib/chat-format";
import { CHAT_ROLE_HEADER, type ChatMessageDto, type ChatThreadDto } from "@/lib/chat-types";
import { prepareChatFile } from "@/lib/compress-chat";

function chatFetch(url: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  headers.set(CHAT_ROLE_HEADER, "patient");
  return fetch(url, { ...init, headers, cache: "no-store" });
}

type OpenThread = {
  id: string;
  kind: "direct" | "group";
  title: string;
  memberCount: number;
};

export function PatientChatScreen() {
  const [threads, setThreads] = useState<ChatThreadDto[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [openThread, setOpenThread] = useState<OpenThread | null>(null);
  const [messages, setMessages] = useState<ChatMessageDto[]>([]);
  const [draft, setDraft] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const scroller = useRef<HTMLDivElement>(null);

  const loadThreads = useCallback(async () => {
    const res = await chatFetch("/api/chat/threads");
    if (res.status === 401) {
      window.location.href = "/patient/login";
      return;
    }
    if (!res.ok) return;
    const data = await res.json();
    setThreads(data.threads ?? []);
  }, []);

  const loadMessages = useCallback(async (threadId: string) => {
    const res = await chatFetch(`/api/chat/threads/${threadId}/messages`);
    if (res.status === 401) {
      window.location.href = "/patient/login";
      return;
    }
    if (res.status === 404) {
      setOpenId(null);
      setError("این گفتگو در دسترس نیست.");
      return;
    }
    if (!res.ok) return;
    const data = await res.json();
    setOpenThread(data.thread);
    setMessages(data.messages ?? []);
    setError("");
  }, []);

  useEffect(() => {
    void loadThreads();
    const timer = window.setInterval(loadThreads, 4000);
    return () => window.clearInterval(timer);
  }, [loadThreads]);

  useEffect(() => {
    setFile(null);
    setDraft("");
  }, [openId]);

  useEffect(() => {
    if (!openId) return;
    void loadMessages(openId);
    const timer = window.setInterval(() => loadMessages(openId), 4000);
    return () => window.clearInterval(timer);
  }, [loadMessages, openId]);

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight });
  }, [messages, openId]);

  async function chooseFile(next: File) {
    setError("");
    try {
      setFile(await prepareChatFile(next));
    } catch (reason) {
      setFile(null);
      setError(reason instanceof Error ? reason.message : "فایل آماده نشد.");
    }
  }

  async function send(voice?: File) {
    if (!openId || sending) return;
    const body = voice ? "" : draft.trim();
    const upload = voice ?? file;
    if (!body && !upload) return;
    setSending(true);
    setError("");
    const payload = new FormData();
    payload.set("body", body);
    if (upload) payload.set("file", upload);
    const res = await chatFetch(`/api/chat/threads/${openId}/messages`, {
      method: "POST",
      body: payload,
    });
    setSending(false);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error || "پیام فرستاده نشد.");
      return;
    }
    setDraft("");
    setFile(null);
    await loadMessages(openId);
    await loadThreads();
  }

  return (
    <div className="mx-auto flex h-[100svh] w-full max-w-[430px] flex-col overflow-hidden bg-[#E7F0EA] text-[#14352A]">
      {openId && openThread ? (
        <>
          <header className="sticky top-0 z-20 flex items-center gap-3 bg-[#14352A] px-3 py-3 text-white">
            <button
              type="button"
              onClick={() => setOpenId(null)}
              className="flex size-9 items-center justify-center rounded-full bg-white/10"
              aria-label="بازگشت به فهرست"
            >
              <ArrowRight className="size-5" />
            </button>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold">{openThread.title}</p>
              <p className="text-[11px] text-white/70">
                {openThread.kind === "group"
                  ? `${openThread.memberCount.toLocaleString("fa-IR")} عضو`
                  : "پیام خصوصی با کلینیک"}
              </p>
            </div>
          </header>
          <div ref={scroller} data-chat-scroll className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-3 py-4">
            {messages.length === 0 ? (
              <p className="m-auto rounded-2xl bg-white/80 px-4 py-3 text-center text-sm text-[#14352A]/70">
                هنوز پیامی نیست. سلام کنید.
              </p>
            ) : (
              messages.map((message) => (
                <article
                  key={message.id}
                  className={
                    message.mine
                      ? "ms-auto max-w-[80%] rounded-2xl rounded-ee-md bg-[#14352A] px-3 py-2 text-white"
                      : "me-auto max-w-[80%] rounded-2xl rounded-es-md bg-white px-3 py-2 text-[#14352A] shadow-sm"
                  }
                >
                  {!message.mine && openThread.kind === "group" ? (
                    <p className="mb-0.5 text-[11px] font-semibold text-[#1F6B4A]">
                      {message.senderName}
                    </p>
                  ) : null}
                  {message.attachment ? (
                    <ChatAttachmentView attachment={message.attachment} mine={message.mine} />
                  ) : null}
                  {message.body ? (
                    <p className="whitespace-pre-wrap text-sm leading-6">{message.body}</p>
                  ) : null}
                  <p
                    className={
                      message.mine
                        ? "mt-1 text-left text-[10px] text-white/60"
                        : "mt-1 text-left text-[10px] text-[#14352A]/45"
                    }
                  >
                    {chatTime(message.createdAt)}
                  </p>
                </article>
              ))
            )}
          </div>
          {error ? <p className="px-4 text-center text-xs text-[#9B2C2C]">{error}</p> : null}
          <form
            className="flex flex-wrap items-end gap-2 bg-[#E7F0EA] px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2"
            onSubmit={(event) => {
              event.preventDefault();
              void send();
            }}
          >
            <ChatFilePicker
              file={file}
              disabled={sending}
              tone="patient"
              hasText={Boolean(draft.trim())}
              onFile={(next) => void chooseFile(next)}
              onClear={() => setFile(null)}
              onVoice={(voice) => void send(voice)}
              onError={setError}
            />
            <textarea
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              rows={1}
              placeholder="پیام بنویسید"
              className="max-h-28 min-h-11 min-w-0 flex-1 resize-none rounded-3xl border border-[#14352A]/10 bg-white px-4 py-2.5 text-sm outline-none focus:border-[#14352A]/40"
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  void send();
                }
              }}
            />
            <button
              type="submit"
              disabled={sending || (!draft.trim() && !file)}
              className="flex size-11 shrink-0 items-center justify-center rounded-full bg-[#14352A] text-white disabled:opacity-40"
              aria-label="ارسال"
            >
              <Send className="size-4" />
            </button>
          </form>
        </>
      ) : (
        <>
          <header className="sticky top-0 z-20 bg-[#14352A] px-4 pb-4 pt-[max(1rem,env(safe-area-inset-top))] text-white">
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-lg font-bold">گفتگو</h1>
                <p className="text-[11px] text-white/70">پیام خصوصی و گروه‌های شما</p>
              </div>
              <Link
                href="/patient"
                className="rounded-full bg-white/10 px-3 py-1.5 text-xs"
              >
                خانه
              </Link>
            </div>
          </header>
          {error ? <p className="px-4 pt-3 text-center text-xs text-[#9B2C2C]">{error}</p> : null}
          <ul className="flex flex-col gap-2 px-3 py-3">
            {threads.map((thread) => (
              <li key={thread.id}>
                <button
                  type="button"
                  onClick={() => setOpenId(thread.id)}
                  className="flex w-full items-center gap-3 rounded-2xl bg-white px-3 py-3 text-right shadow-sm"
                >
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-[#14352A] text-white">
                    {thread.kind === "group" ? (
                      <Users className="size-5" />
                    ) : (
                      <MessageCircle className="size-5" />
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-bold">{thread.title}</span>
                      <span className="shrink-0 text-[10px] text-[#14352A]/50">
                        {chatTime(thread.updatedAt)}
                      </span>
                    </span>
                    <span className="mt-0.5 flex items-center justify-between gap-2">
                      <span className="truncate text-xs text-[#14352A]/60">
                        {thread.preview || "هنوز پیامی نیست"}
                      </span>
                      {thread.unread > 0 ? (
                        <span className="flex min-w-5 shrink-0 items-center justify-center rounded-full bg-[#1F6B4A] px-1.5 text-[10px] font-bold text-white">
                          {thread.unread.toLocaleString("fa-IR")}
                        </span>
                      ) : null}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
