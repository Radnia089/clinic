const MAX_EDGE = 1600;
const TARGET_BYTES = 700 * 1024;
export const CHAT_PDF_CLIENT_BYTES = 700 * 1024;
export const CHAT_VOICE_CLIENT_BYTES = 700 * 1024;
export const CHAT_VOICE_MAX_SECONDS = 60;
export const CHAT_UPLOAD_CLIENT_BYTES = 8 * 1024 * 1024;

function looksLikeImage(file: File) {
  return (
    file.type.startsWith("image/") ||
    /\.(jpe?g|png|webp|gif|bmp|heic|heif)$/i.test(file.name)
  );
}

function looksLikePdf(file: File) {
  return file.type === "application/pdf" || /\.pdf$/i.test(file.name);
}

/** عکس گفتگو را قبل از ارسال کوچک می‌کند. PDF فقط اگر از سقف رد نشود قبول می‌شود. */
export async function prepareChatFile(file: File): Promise<File> {
  if (file.size > CHAT_UPLOAD_CLIENT_BYTES) {
    throw new Error("فایل بزرگ است. عکس یا PDF کوچک‌تری انتخاب کنید.");
  }

  if (looksLikePdf(file)) {
    if (file.size > CHAT_PDF_CLIENT_BYTES) {
      throw new Error("PDF باید حداکثر ۷۰۰ کیلوبایت باشد. از صفحه‌ها عکس بگیرید.");
    }
    return file;
  }

  if (!looksLikeImage(file)) {
    throw new Error("فقط عکس یا PDF می‌توانید بفرستید.");
  }

  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) {
    if (file.size <= CHAT_UPLOAD_CLIENT_BYTES) return file;
    throw new Error("این تصویر خوانده نشد. یک عکس دیگر انتخاب کنید.");
  }

  try {
    let edge = MAX_EDGE;
    let quality = 0.82;
    let blob: Blob | null = null;

    for (let attempt = 0; attempt < 6; attempt += 1) {
      const scale = Math.min(1, edge / Math.max(bitmap.width, bitmap.height));
      const width = Math.max(1, Math.round(bitmap.width * scale));
      const height = Math.max(1, Math.round(bitmap.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("آماده‌سازی تصویر انجام نشد.");
      context.drawImage(bitmap, 0, 0, width, height);
      blob = await new Promise<Blob | null>((resolve) => {
        canvas.toBlob(resolve, "image/jpeg", quality);
      });
      if (blob && blob.size <= TARGET_BYTES) break;
      quality = Math.max(0.45, quality - 0.1);
      edge = Math.round(edge * 0.78);
    }

    if (!blob) throw new Error("کوچک کردن تصویر انجام نشد.");
    return new File([blob], "photo.jpg", { type: "image/jpeg" });
  } finally {
    bitmap.close();
  }
}

export function chatFileSizeLabel(bytes: number) {
  if (bytes < 1024) return `${bytes.toLocaleString("fa-IR")} بایت`;
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024)).toLocaleString("fa-IR")} کیلوبایت`;
  }
  return `${(bytes / (1024 * 1024)).toLocaleString("fa-IR", { maximumFractionDigits: 1 })} مگابایت`;
}
