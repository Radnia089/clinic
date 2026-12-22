"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { MessageCircle, Send, UserPlus, Users, X } from "lucide-react";
import { ChatAttachmentView } from "@/components/chat/chat-attachment";
import { ChatFilePicker } from "@/components/chat/chat-file-picker";
import { chatTime } from "@/lib/chat-format";
import { prepareChatFile } from "@/lib/compress-chat";
import {
  CHAT_ROLE_HEADER,
  type ChatMemberDto,
  type ChatMessageDto,
  type ChatThreadDto,
} from "@/lib/chat-types";

function chatFetch(url: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  headers.set(CHAT_ROLE_HEADER, "staff");
  return fetch(url, { ...init, headers, cache: "no-store" });
}

type Person = { id: string; name: string; phone: string };
type OpenThread = {
  id: string;
  kind: "direct" | "group";
  title: string;
  members: ChatMemberDto[];
};

export function ClinicChatPanel() {
  const params = useSearchParams();
  const requestedThread = params.get("thread");
  const [threads, setThreads] = useState<ChatThreadDto[]>([]);
  const [openId, setOpenId] = useState<string | null>(requestedThread);
  const [openThread, setOpenThread] = useState<OpenThread | null>(null);
  const [messages, setMessages] = useState<ChatMessageDto[]>([]);
  const [draft, setDraft] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [mode, setMode] = useState<"none" | "direct" | "group">("none");
  const [query, setQuery] = useState("");
  const [people, setPeople] = useState<Person[]>([]);
  const [groupTitle, setGroupTitle] = useState("");
  const [picked, setPicked] = useState<Person[]>([]);
  const [memberQuery, setMemberQuery] = useState("");
  const [memberHits, setMemberHits] = useState<Person[]>([]);
  const scroller = useRef<HTMLDivElement>(null);

  const loadThreads = useCallback(async () => {
    const res = await chatFetch("/api/chat/threads", { cache: "no-store" });
    if (res.status === 401) {
      window.location.href = "/login";
      return;
    }
    if (!res.ok) return;
    const data = await res.json();
    setThreads(data.threads ?? []);
  }, []);

  const loadMessages = useCallback(async (threadId: string) => {
    const res = await chatFetch(`/api/chat/threads/${threadId}/messages`, { cache: "no-store" });
    if (!res.ok) return;
    const data = await res.json();
    setOpenThread(data.thread);
    setMessages(data.messages ?? []);
  }, []);

  useEffect(() => {
    if (requestedThread) setOpenId(requestedThread);
  }, [requestedThread]);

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

  useEffect(() => {
    const text = query.trim();
    if (mode === "none" || text.length < 2) {
      setPeople([]);
      return;
    }
    const timer = window.setTimeout(async () => {
      const res = await chatFetch(`/api/chat/directory?q=${encodeURIComponent(text)}`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = await res.json();
      setPeople(data.patients ?? []);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [mode, query]);

  useEffect(() => {
    const text = memberQuery.trim();
    if (!openThread || openThread.kind !== "group" || text.length < 2) {
      setMemberHits([]);
      return;
    }
    const timer = window.setTimeout(async () => {
      const res = await chatFetch(`/api/chat/directory?q=${encodeURIComponent(text)}`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = await res.json();
      setMemberHits(data.patients ?? []);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [memberQuery, openThread]);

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

  async function openDirect(person: Person) {
    setError("");
    const res = await chatFetch("/api/chat/threads", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "direct", patientId: person.id }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.error || "گفتگو باز نشد.");
      return;
    }
    setMode("none");
    setQuery("");
    setOpenId(data.id);
    await loadThreads();
  }

  async function createGroup() {
    setError("");
    const res = await chatFetch("/api/chat/threads", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "group",
        title: groupTitle,
        patientIds: picked.map((person) => person.id),
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.error || "گروه ساخته نشد.");
      return;
    }
    setMode("none");
    setGroupTitle("");
    setPicked([]);
    setQuery("");
    setOpenId(data.id);
    await loadThreads();
  }

  async function addMember(person: Person) {
    if (!openId) return;
    const res = await chatFetch(`/api/chat/threads/${openId}/members`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ patientId: person.id }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error || "عضو اضافه نشد.");
      return;
    }
    setMemberQuery("");
    setMemberHits([]);
    await loadMessages(openId);
    await loadThreads();
  }

  async function removeMember(patientId: string) {
    if (!openId) return;
    const res = await chatFetch(`/api/chat/threads/${openId}/members`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ patientId }),
    });
    if (!res.ok) return;
    await loadMessages(openId);
    await loadThreads();
  }

  return (
    <div className="overflow-hidden rounded-3xl border border-[#14352A]/10 bg-[#E7F0EA] shadow-sm">
      <div className="grid h-[70vh] md:grid-cols-[320px_minmax(0,1fr)]">
        <aside className={`flex min-h-0 flex-col border-[#14352A]/10 md:border-e ${openId ? "hidden md:flex" : "flex"}`}>
          <div className="flex gap-2 bg-[#14352A] p-3 text-white">
            <button
              type="button"
              onClick={() => setMode(mode === "direct" ? "none" : "direct")}
              className="flex-1 rounded-full bg-white/10 px-3 py-2 text-xs"
            >
              پیام خصوصی
            </button>
            <button
              type="button"
              onClick={() => setMode(mode === "group" ? "none" : "group")}
              className="flex-1 rounded-full bg-white/10 px-3 py-2 text-xs"
            >
              گروه جدید
            </button>
          </div>
          {mode !== "none" ? (
            <div className="space-y-2 border-b border-[#14352A]/10 bg-white p-3">
              {mode === "group" ? (
                <input
                  value={groupTitle}
                  onChange={(event) => setGroupTitle(event.target.value)}
                  placeholder="نام گروه"
                  className="w-full rounded-xl border border-[#14352A]/10 px-3 py-2 text-sm outline-none"
                />
              ) : null}
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="نام یا شماره مشتری"
                className="w-full rounded-xl border border-[#14352A]/10 px-3 py-2 text-sm outline-none"
              />
              {mode === "group" && picked.length > 0 ? (
                <div className="flex flex-wrap gap-1">
                  {picked.map((person) => (
                    <button
                      key={person.id}
                      type="button"
                      onClick={() => setPicked(picked.filter((item) => item.id !== person.id))}
                      className="inline-flex items-center gap-1 rounded-full bg-[#14352A] px-2 py-1 text-[11px] text-white"
                    >
                      {person.name}
                      <X className="size-3" />
                    </button>
                  ))}
                </div>
              ) : null}
              <ul className="max-h-40 space-y-1 overflow-y-auto">
                {people.map((person) => (
                  <li key={person.id}>
                    <button
                      type="button"
                      onClick={() => {
                        if (mode === "direct") void openDirect(person);
                        else if (!picked.some((item) => item.id === person.id)) {
                          setPicked([...picked, person]);
                        }
                      }}
                      className="flex w-full items-center justify-between rounded-xl px-2 py-1.5 text-right text-sm hover:bg-[#E7F0EA]"
                    >
                      <span>{person.name}</span>
                      <span dir="ltr" className="text-[11px] text-[#14352A]/50">
                        {person.phone}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              {mode === "group" ? (
                <button
                  type="button"
                  onClick={() => void createGroup()}
                  className="w-full rounded-xl bg-[#14352A] py-2 text-sm text-white"
                >
                  ساخت گروه
                </button>
              ) : null}
            </div>
          ) : null}
          <ul className="flex flex-1 flex-col gap-1 overflow-y-auto p-2">
            {threads.length === 0 ? (
              <li className="px-3 py-8 text-center text-sm text-[#14352A]/60">
                هنوز گفتگویی نیست. یک پیام خصوصی باز کنید یا گروه بسازید.
              </li>
            ) : (
              threads.map((thread) => (
                <li key={thread.id}>
                  <button
                    type="button"
                    onClick={() => setOpenId(thread.id)}
                    className={`flex w-full items-center gap-2 rounded-2xl px-2 py-2 text-right ${
                      openId === thread.id ? "bg-white shadow-sm" : "hover:bg-white/70"
                    }`}
                  >
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#14352A] text-white">
                      {thread.kind === "group" ? (
                        <Users className="size-4" />
                      ) : (
                        <MessageCircle className="size-4" />
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-semibold">{thread.title}</span>
                        {thread.unread > 0 ? (
                          <span className="rounded-full bg-[#1F6B4A] px-1.5 text-[10px] text-white">
                            {thread.unread.toLocaleString("fa-IR")}
                          </span>
                        ) : null}
                      </span>
                      <span className="block truncate text-[11px] text-[#14352A]/55">
                        {thread.preview || "بدون پیام"}
                      </span>
                    </span>
                  </button>
                </li>
              ))
            )}
          </ul>
        </aside>

        <section className={`flex h-full min-h-0 flex-col bg-[#F4F7F5] ${openId ? "flex" : "hidden md:flex"}`}>
          {openThread ? (
            <>
              <header className="flex items-center justify-between gap-3 border-b border-[#14352A]/10 bg-white px-4 py-3">
                <div className="min-w-0">
                  <button
                    type="button"
                    className="mb-1 text-xs text-[#1F6B4A] md:hidden"
                    onClick={() => setOpenId(null)}
                  >
                    بازگشت
                  </button>
                  <p className="truncate font-bold">{openThread.title}</p>
                  <p className="text-[11px] text-[#14352A]/55">
                    {openThread.kind === "group" ? "گروه" : "گفتگوی خصوصی"}
                  </p>
                </div>
              </header>
              {openThread.kind === "group" ? (
                <div className="border-b border-[#14352A]/10 bg-white px-4 py-2">
                  <div className="mb-2 flex flex-wrap gap-1">
                    {openThread.members.map((member) => (
                      <button
                        key={member.id}
                        type="button"
                        onClick={() => void removeMember(member.id)}
                        className="inline-flex items-center gap-1 rounded-full bg-[#E7F0EA] px-2 py-1 text-[11px]"
                        title="حذف از گروه"
                      >
                        {member.name}
                        <X className="size-3" />
                      </button>
                    ))}
                  </div>
                  <div className="relative">
                    <UserPlus className="pointer-events-none absolute start-2 top-2.5 size-4 text-[#14352A]/40" />
                    <input
                      value={memberQuery}
                      onChange={(event) => setMemberQuery(event.target.value)}
                      placeholder="افزودن عضو"
                      className="w-full rounded-xl border border-[#14352A]/10 py-2 pe-3 ps-8 text-sm outline-none"
                    />
                  </div>
                  {memberHits.length > 0 ? (
                    <ul className="mt-1 max-h-28 overflow-y-auto">
                      {memberHits.map((person) => (
                        <li key={person.id}>
                          <button
                            type="button"
                            onClick={() => void addMember(person)}
                            className="block w-full rounded-lg px-2 py-1 text-right text-sm hover:bg-[#E7F0EA]"
                          >
                            {person.name}
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              ) : null}
              <div ref={scroller} data-chat-scroll className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-4 py-4">
                {messages.map((message) => (
                  <article
                    key={message.id}
                    className={
                      message.mine
                        ? "ms-auto max-w-[75%] rounded-2xl rounded-ee-md bg-[#14352A] px-3 py-2 text-white"
                        : "me-auto max-w-[75%] rounded-2xl rounded-es-md bg-white px-3 py-2 shadow-sm"
                    }
                  >
                    {!message.mine ? (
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
                    <p className={`mt-1 text-left text-[10px] ${message.mine ? "text-white/60" : "text-[#14352A]/45"}`}>
                      {chatTime(message.createdAt)}
                    </p>
                  </article>
                ))}
              </div>
              {error ? <p className="px-4 text-xs text-[#9B2C2C]">{error}</p> : null}
              <form
                className="flex flex-wrap items-end gap-2 border-t border-[#14352A]/10 bg-white p-3"
                onSubmit={(event) => {
                  event.preventDefault();
                  void send();
                }}
              >
                <ChatFilePicker
                  file={file}
                  disabled={sending}
                  tone="clinic"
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
                  placeholder="پاسخ کلینیک"
                  className="max-h-28 min-h-11 min-w-0 flex-1 resize-none rounded-3xl border border-[#14352A]/10 px-4 py-2.5 text-sm outline-none"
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
                  className="flex size-11 items-center justify-center rounded-full bg-[#14352A] text-white disabled:opacity-40"
                  aria-label="ارسال"
                >
                  <Send className="size-4" />
                </button>
              </form>
            </>
          ) : (
            <div className="m-auto max-w-xs px-6 text-center text-sm text-[#14352A]/60">
              یک گفتگو را انتخاب کنید تا پیام‌ها را ببینید و جواب بدهید.
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
