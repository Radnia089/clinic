"use client";

import { useEffect, useRef } from "react";
import { FileText } from "lucide-react";
import { chatFileSizeLabel } from "@/lib/compress-chat";
import type { ChatAttachmentDto } from "@/lib/chat-types";

export function ChatAttachmentView({
  attachment,
  mine,
}: {
  attachment: ChatAttachmentDto;
  mine: boolean;
}) {
  const href = `/api/chat/files/${attachment.id}`;
  const root = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    const scroller = root.current?.closest("[data-chat-scroll]");
    if (scroller instanceof HTMLElement) {
      scroller.scrollTo({ top: scroller.scrollHeight });
    }
  }, [attachment.id]);

  function keepLatestVisible() {
    const scroller = root.current?.closest("[data-chat-scroll]");
    if (scroller instanceof HTMLElement) {
      scroller.scrollTo({ top: scroller.scrollHeight });
    }
  }

  if (attachment.kind === "image") {
    return (
      <a ref={root} href={href} target="_blank" rel="noreferrer" className="mt-1 block">
        {/* فایل خصوصی است و از مسیر احرازشده خوانده می‌شود */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={href}
          alt="عکس گفتگو"
          onLoad={keepLatestVisible}
          className="max-h-56 w-full rounded-xl object-cover"
        />
      </a>
    );
  }

  return (
    <a
      ref={root}
      href={href}
      target="_blank"
      rel="noreferrer"
      className={
        mine
          ? "mt-1 flex items-center gap-2 rounded-xl bg-white/10 px-2 py-2 text-xs"
          : "mt-1 flex items-center gap-2 rounded-xl bg-[#E7F0EA] px-2 py-2 text-xs"
      }
    >
      <FileText className="size-4 shrink-0" />
      <span className="min-w-0">
        <span className="block truncate font-semibold">{attachment.name}</span>
        <span className={mine ? "text-white/70" : "text-[#14352A]/55"}>
          {chatFileSizeLabel(attachment.bytes)}
        </span>
      </span>
    </a>
  );
}
