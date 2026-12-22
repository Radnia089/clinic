"use client";

import { useEffect, useRef, useState } from "react";
import { FileText, Pause, Play } from "lucide-react";
import { chatFileSizeLabel } from "@/lib/compress-chat";
import type { ChatAttachmentDto } from "@/lib/chat-types";

function voiceClock(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) return "۰:۰۰";
  const whole = Math.floor(seconds);
  const mins = Math.floor(whole / 60);
  const secs = whole % 60;
  return `${mins.toLocaleString("fa-IR")}:${secs.toLocaleString("fa-IR", { minimumIntegerDigits: 2 })}`;
}

function VoiceBubble({ attachment, mine }: { attachment: ChatAttachmentDto; mine: boolean }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [duration, setDuration] = useState(0);
  const href = `/api/chat/files/${attachment.id}`;

  return (
    <div className="mt-1 flex items-center gap-2">
      <button
        type="button"
        aria-label={playing ? "توقف پیام صوتی" : "پخش پیام صوتی"}
        onClick={() => {
          const node = audio.current;
          if (!node) return;
          if (node.paused) void node.play();
          else node.pause();
        }}
        className={
          mine
            ? "flex size-9 shrink-0 items-center justify-center rounded-full bg-white/15"
            : "flex size-9 shrink-0 items-center justify-center rounded-full bg-[#14352A] text-white"
        }
      >
        {playing ? <Pause className="size-4" /> : <Play className="size-4" />}
      </button>
      <div className="min-w-0">
        <p className="text-xs font-semibold">پیام صوتی</p>
        <p className={mine ? "text-[10px] text-white/70" : "text-[10px] text-[#14352A]/55"}>
          {voiceClock(duration)} · {chatFileSizeLabel(attachment.bytes)}
        </p>
      </div>
      <audio
        ref={audio}
        src={href}
        preload="metadata"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        onLoadedMetadata={(event) => {
          const next = event.currentTarget.duration;
          if (Number.isFinite(next)) setDuration(next);
        }}
        onDurationChange={(event) => {
          const next = event.currentTarget.duration;
          if (Number.isFinite(next)) setDuration(next);
        }}
      />
    </div>
  );
}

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

  if (attachment.kind === "voice") {
    return <VoiceBubble attachment={attachment} mine={mine} />;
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
