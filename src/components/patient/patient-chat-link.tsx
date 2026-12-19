"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { MessageCircle } from "lucide-react";
import { CHAT_ROLE_HEADER } from "@/lib/chat-types";

export function PatientChatLink() {
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    let stop = false;
    async function load() {
      const res = await fetch("/api/chat/threads", {
        cache: "no-store",
        headers: { [CHAT_ROLE_HEADER]: "patient" },
      });
      if (!res.ok) return;
      const data = await res.json();
      const total = (data.threads ?? []).reduce(
        (sum: number, thread: { unread?: number }) => sum + (thread.unread ?? 0),
        0
      );
      if (!stop) setUnread(total);
    }
    void load();
    const timer = window.setInterval(load, 15000);
    return () => {
      stop = true;
      window.clearInterval(timer);
    };
  }, []);

  return (
    <Link
      href="/patient/chat"
      aria-label="گفتگو"
      className="relative flex size-9 shrink-0 items-center justify-center rounded-full bg-[#14352A] text-white shadow-sm ring-2 ring-white transition active:scale-95"
    >
      <MessageCircle className="size-4" />
      {unread > 0 ? (
        <span className="absolute -left-1 -top-1 flex min-w-4 items-center justify-center rounded-full bg-[#E23B3B] px-1 text-[10px] font-bold leading-4 text-white">
          {unread > 9 ? "۹+" : unread.toLocaleString("fa-IR")}
        </span>
      ) : null}
    </Link>
  );
}
