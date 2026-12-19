"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { MessageCircle, X } from "lucide-react";
import { CHAT_ROLE_HEADER } from "@/lib/chat-types";

export type ChatNotice = {
  id: string;
  threadId: string;
  title: string;
  preview: string;
  extra: number;
};

type ThreadSnap = {
  id: string;
  title: string;
  preview: string;
  unread: number;
  lastFromPatient?: boolean;
};

function playPing() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = 740;
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.05, ctx.currentTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.24);
    osc.onended = () => void ctx.close();
  } catch {
    /* صدای کوتاه فقط وقتی مرورگر اجازه بدهد */
  }
}

export function useClinicChatAlerts() {
  const [unread, setUnread] = useState(0);
  const [notice, setNotice] = useState<ChatNotice | null>(null);
  const seen = useRef<Map<string, number> | null>(null);

  useEffect(() => {
    let stop = false;

    async function tick() {
      const res = await fetch("/api/chat/threads", {
        cache: "no-store",
        headers: { [CHAT_ROLE_HEADER]: "staff" },
      });
      if (stop || res.status === 401 || !res.ok) return;
      const data = await res.json();
      const threads = (data.threads ?? []) as ThreadSnap[];
      const total = threads.reduce((sum, thread) => sum + (thread.unread || 0), 0);
      setUnread(total);

      const previous = seen.current;
      const next = new Map(threads.map((thread) => [thread.id, thread.unread || 0]));
      const openThread = new URLSearchParams(window.location.search).get("thread");
      if (previous) {
        const fresh = threads.filter(
          (thread) =>
            thread.id !== openThread &&
            thread.lastFromPatient &&
            (thread.unread || 0) > (previous.get(thread.id) ?? 0)
        );
        if (fresh.length > 0) {
          const top = fresh[0];
          setNotice({
            id: `${top.id}-${top.unread}-${Date.now()}`,
            threadId: top.id,
            title: top.title,
            preview: top.preview || "پیام جدید",
            extra: Math.max(0, fresh.length - 1),
          });
          playPing();
          if (
            typeof Notification !== "undefined" &&
            Notification.permission === "granted" &&
            document.hidden
          ) {
            const body = fresh.length > 1
              ? `${top.title}: ${top.preview}`
              : `${top.title}\n${top.preview}`;
            const popup = new Notification("پیام جدید در کلینیک", { body });
            popup.onclick = () => {
              window.focus();
              window.location.href = `/clinic/chat?thread=${top.id}`;
            };
          }
        }
      }
      seen.current = next;
    }

    void tick();
    const timer = window.setInterval(() => void tick(), 4000);
    return () => {
      stop = true;
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 8000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  return { unread, notice, dismiss: () => setNotice(null) };
}

export function ClinicChatToast({
  notice,
  onDismiss,
}: {
  notice: ChatNotice;
  onDismiss: () => void;
}) {
  return (
    <div className="fixed bottom-4 end-4 z-50 w-[min(92vw,320px)]">
      <div className="overflow-hidden rounded-2xl bg-[#14352A] text-white shadow-xl">
        <div className="flex items-start gap-2 px-3 py-3">
          <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-white/15">
            <MessageCircle className="size-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] text-white/70">پیام جدید</p>
            <p className="truncate text-sm font-bold">{notice.title}</p>
            <p className="mt-0.5 line-clamp-2 text-xs leading-5 text-white/80">{notice.preview}</p>
            {notice.extra > 0 ? (
              <p className="mt-1 text-[11px] text-white/60">
                و {notice.extra.toLocaleString("fa-IR")} گفتگوی دیگر
              </p>
            ) : null}
            <Link
              href={`/clinic/chat?thread=${notice.threadId}`}
              className="mt-2 inline-flex rounded-full bg-white px-3 py-1 text-xs font-bold text-[#14352A]"
            >
              مشاهده
            </Link>
          </div>
          <button
            type="button"
            onClick={onDismiss}
            className="rounded-full p-1 text-white/70"
            aria-label="بستن اعلان"
          >
            <X className="size-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

export function ChatUnreadBadge({
  count,
  light,
}: {
  count: number;
  light?: boolean;
}) {
  if (count <= 0) return null;
  return (
    <span
      className={
        light
          ? "inline-flex min-w-4 items-center justify-center rounded-full bg-[#E23B3B] px-1 text-[10px] font-bold leading-4 text-white"
          : "ms-auto inline-flex min-w-5 items-center justify-center rounded-full bg-[#E23B3B] px-1.5 text-[10px] font-bold leading-5 text-white"
      }
    >
      {count > 9 ? "۹+" : count.toLocaleString("fa-IR")}
    </span>
  );
}
