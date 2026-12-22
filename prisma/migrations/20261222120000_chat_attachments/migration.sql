-- پیوست عکس و PDF در گفتگو، بعد از کوچک‌کردن
ALTER TABLE "ChatMessage" ADD COLUMN "attachmentId" TEXT NOT NULL DEFAULT '';
ALTER TABLE "ChatMessage" ADD COLUMN "attachmentKind" TEXT NOT NULL DEFAULT '';
ALTER TABLE "ChatMessage" ADD COLUMN "attachmentName" TEXT NOT NULL DEFAULT '';
ALTER TABLE "ChatMessage" ADD COLUMN "attachmentBytes" INTEGER NOT NULL DEFAULT 0;

CREATE INDEX "ChatMessage_attachmentId_idx" ON "ChatMessage"("attachmentId");
