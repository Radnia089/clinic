"use client";

import { useRef } from "react";
import { Camera, Paperclip, X } from "lucide-react";
import { chatFileSizeLabel } from "@/lib/compress-chat";

export function ChatFilePicker({
  file,
  disabled,
  tone,
  onFile,
  onClear,
}: {
  file: File | null;
  disabled: boolean;
  tone: "patient" | "clinic";
  onFile: (file: File) => void;
  onClear: () => void;
}) {
  const gallery = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const button =
    tone === "patient"
      ? "flex size-11 shrink-0 items-center justify-center rounded-full bg-white text-[#14352A] shadow-sm disabled:opacity-40"
      : "flex size-11 shrink-0 items-center justify-center rounded-full bg-[#E7F0EA] text-[#14352A] disabled:opacity-40";

  function pick(list: FileList | null) {
    const next = list?.[0];
    if (next) onFile(next);
  }

  return (
    <>
      <input
        ref={gallery}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/heic,image/heif,application/pdf,.pdf"
        className="hidden"
        onChange={(event) => {
          pick(event.target.files);
          event.target.value = "";
        }}
      />
      <input
        ref={camera}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(event) => {
          pick(event.target.files);
          event.target.value = "";
        }}
      />
      <button
        type="button"
        disabled={disabled}
        onClick={() => gallery.current?.click()}
        className={button}
        aria-label="پیوست فایل"
      >
        <Paperclip className="size-4" />
      </button>
      <button
        type="button"
        disabled={disabled}
        onClick={() => camera.current?.click()}
        className={button}
        aria-label="عکس با دوربین"
      >
        <Camera className="size-4" />
      </button>
      {file ? (
        <div className="order-first flex w-full basis-full items-center justify-between gap-2 rounded-2xl bg-white px-3 py-2 text-xs shadow-sm">
          <span className="min-w-0 truncate">
            {file.name} · {chatFileSizeLabel(file.size)}
          </span>
          <button type="button" onClick={onClear} aria-label="حذف فایل" className="shrink-0">
            <X className="size-4" />
          </button>
        </div>
      ) : null}
    </>
  );
}
