"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, FileText, ImagePlus, Mic, Paperclip, Send, Square, X } from "lucide-react";
import { chatFileSizeLabel, CHAT_VOICE_CLIENT_BYTES, CHAT_VOICE_MAX_SECONDS } from "@/lib/compress-chat";

function pickVoiceMime() {
  const types = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"];
  return types.find((type) => window.MediaRecorder?.isTypeSupported(type)) ?? "";
}

function voiceExt(mime: string) {
  if (mime.includes("mp4")) return "mp4";
  if (mime.includes("ogg")) return "ogg";
  return "webm";
}

export function ChatFilePicker({
  file,
  disabled,
  tone,
  hasText,
  onFile,
  onClear,
  onVoice,
  onError,
}: {
  file: File | null;
  disabled: boolean;
  tone: "patient" | "clinic";
  hasText: boolean;
  onFile: (file: File) => void;
  onClear: () => void;
  onVoice: (file: File) => void;
  onError: (message: string) => void;
}) {
  const gallery = useRef<HTMLInputElement>(null);
  const cameraFallback = useRef<HTMLInputElement>(null);
  const pdf = useRef<HTMLInputElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const stream = useRef<MediaStream | null>(null);
  const startedAt = useRef(0);
  const timer = useRef<number | null>(null);
  const [sheet, setSheet] = useState(false);
  const [cameraOn, setCameraOn] = useState(false);
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);

  const button =
    tone === "patient"
      ? "flex size-11 shrink-0 items-center justify-center rounded-full bg-white text-[#14352A] shadow-sm disabled:opacity-40"
      : "flex size-11 shrink-0 items-center justify-center rounded-full bg-[#E7F0EA] text-[#14352A] disabled:opacity-40";

  function stopTracks() {
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
  }

  function stopTimer() {
    if (timer.current) window.clearInterval(timer.current);
    timer.current = null;
  }

  useEffect(() => {
    return () => {
      stopTimer();
      recorder.current?.stop();
      stopTracks();
    };
  }, []);

  useEffect(() => {
    if (!cameraOn || !video.current || !stream.current) return;
    video.current.srcObject = stream.current;
    void video.current.play().catch(() => undefined);
  }, [cameraOn]);

  function pick(list: FileList | null) {
    const next = list?.[0];
    if (next) onFile(next);
    setSheet(false);
  }

  async function openCamera() {
    setSheet(false);
    onError("");
    if (!navigator.mediaDevices?.getUserMedia) {
      cameraFallback.current?.click();
      return;
    }
    try {
      const next = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      stream.current = next;
      setCameraOn(true);
    } catch {
      cameraFallback.current?.click();
    }
  }

  function closeCamera() {
    setCameraOn(false);
    stopTracks();
  }

  async function capturePhoto() {
    const node = video.current;
    if (!node || node.videoWidth < 2) {
      onError("دوربین هنوز آماده نیست.");
      return;
    }
    const canvas = document.createElement("canvas");
    canvas.width = node.videoWidth;
    canvas.height = node.videoHeight;
    const context = canvas.getContext("2d");
    if (!context) {
      onError("عکس گرفته نشد.");
      return;
    }
    context.drawImage(node, 0, 0);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.86));
    closeCamera();
    if (!blob) {
      onError("عکس گرفته نشد.");
      return;
    }
    onFile(new File([blob], "camera.jpg", { type: "image/jpeg" }));
  }

  async function startRecording() {
    onError("");
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      onError("ضبط ویس در این مرورگر فعال نیست.");
      return;
    }
    try {
      const next = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.current = next;
      const mime = pickVoiceMime();
      const media = mime
        ? new MediaRecorder(next, { mimeType: mime, audioBitsPerSecond: 24000 })
        : new MediaRecorder(next, { audioBitsPerSecond: 24000 });
      chunks.current = [];
      media.ondataavailable = (event) => {
        if (event.data.size > 0) chunks.current.push(event.data);
      };
      recorder.current = media;
      startedAt.current = Date.now();
      setSeconds(0);
      setRecording(true);
      media.start();
      timer.current = window.setInterval(() => {
        const elapsed = Math.floor((Date.now() - startedAt.current) / 1000);
        setSeconds(elapsed);
        if (elapsed >= CHAT_VOICE_MAX_SECONDS) finishRecording(true);
      }, 250);
    } catch {
      stopTracks();
      onError("اجازه میکروفن داده نشد.");
    }
  }

  function finishRecording(send: boolean) {
    const media = recorder.current;
    if (!media || media.state === "inactive") {
      setRecording(false);
      stopTimer();
      stopTracks();
      return;
    }
    media.onstop = () => {
      stopTimer();
      stopTracks();
      setRecording(false);
      recorder.current = null;
      if (!send) return;
      const mime = media.mimeType || "audio/webm";
      const blob = new Blob(chunks.current, { type: mime });
      if (blob.size < 800) {
        onError("ویس خیلی کوتاه بود.");
        return;
      }
      if (blob.size > CHAT_VOICE_CLIENT_BYTES) {
        onError("ویس بزرگ شد. پیام کوتاه‌تری ضبط کنید.");
        return;
      }
      onVoice(new File([blob], `voice.${voiceExt(mime)}`, { type: mime }));
    };
    media.stop();
  }

  const showMic = !hasText && !file && !recording;

  return (
    <>
      <input
        ref={gallery}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(event) => {
          pick(event.target.files);
          event.target.value = "";
        }}
      />
      <input
        ref={cameraFallback}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(event) => {
          pick(event.target.files);
          event.target.value = "";
        }}
      />
      <input
        ref={pdf}
        type="file"
        accept="application/pdf,.pdf"
        className="hidden"
        onChange={(event) => {
          pick(event.target.files);
          event.target.value = "";
        }}
      />

      {recording ? (
        <div className="order-first flex w-full basis-full items-center justify-between gap-2 rounded-2xl bg-white px-3 py-2 text-xs shadow-sm">
          <span className="font-bold text-[#9B2C2C]">
            در حال ضبط ویس · {seconds.toLocaleString("fa-IR")} ثانیه
          </span>
          <span className="flex gap-2">
            <button type="button" onClick={() => finishRecording(false)} className="font-bold">
              لغو
            </button>
            <button
              type="button"
              onClick={() => finishRecording(true)}
              className="inline-flex items-center gap-1 rounded-full bg-[#14352A] px-2 py-1 font-bold text-white"
            >
              <Send className="size-3" />
              ارسال
            </button>
          </span>
        </div>
      ) : null}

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

      <button
        type="button"
        disabled={disabled || recording}
        onClick={() => setSheet(true)}
        className={button}
        aria-label="پیوست"
      >
        <Paperclip className="size-4" />
      </button>

      {showMic ? (
        <button
          type="button"
          disabled={disabled}
          onClick={() => void startRecording()}
          className={button}
          aria-label="ضبط ویس"
        >
          <Mic className="size-4" />
        </button>
      ) : null}

      {recording ? (
        <button
          type="button"
          onClick={() => finishRecording(true)}
          className="flex size-11 shrink-0 items-center justify-center rounded-full bg-[#14352A] text-white"
          aria-label="ارسال ویس"
        >
          <Square className="size-4" />
        </button>
      ) : null}

      {sheet ? (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/35 p-3" onClick={() => setSheet(false)}>
          <div
            className="w-full max-w-[430px] rounded-3xl bg-white p-3 shadow-lg"
            onClick={(event) => event.stopPropagation()}
          >
            <p className="px-2 pb-2 text-sm font-bold text-[#14352A]">پیوست</p>
            <button
              type="button"
              onClick={() => gallery.current?.click()}
              className="flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-sm font-bold text-[#14352A]"
            >
              <ImagePlus className="size-5" />
              انتخاب از گالری
            </button>
            <button
              type="button"
              onClick={() => void openCamera()}
              className="flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-sm font-bold text-[#14352A]"
            >
              <Camera className="size-5" />
              دوربین
            </button>
            <button
              type="button"
              onClick={() => pdf.current?.click()}
              className="flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-sm font-bold text-[#14352A]"
            >
              <FileText className="size-5" />
              فایل PDF
            </button>
          </div>
        </div>
      ) : null}

      {cameraOn ? (
        <div className="fixed inset-0 z-50 flex flex-col bg-black">
          <video ref={video} playsInline muted className="min-h-0 flex-1 object-cover" />
          <div className="flex items-center justify-between px-6 py-5">
            <button type="button" onClick={closeCamera} className="text-sm font-bold text-white">
              بستن
            </button>
            <button
              type="button"
              onClick={() => void capturePhoto()}
              className="flex size-16 items-center justify-center rounded-full border-4 border-white bg-white/20"
              aria-label="گرفتن عکس"
            >
              <Camera className="size-6 text-white" />
            </button>
            <span className="w-10" />
          </div>
        </div>
      ) : null}
    </>
  );
}
