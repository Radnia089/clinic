export const CHAT_ROLE_HEADER = "x-chat-role";

export type ChatThreadDto = {
  id: string;
  kind: "direct" | "group";
  title: string;
  preview: string;
  updatedAt: string;
  unread: number;
  lastFromPatient: boolean;
  memberCount: number;
};

export type ChatAttachmentDto = {
  id: string;
  kind: "image" | "pdf" | "voice";
  name: string;
  bytes: number;
};

export type ChatMessageDto = {
  id: string;
  body: string;
  senderKind: "patient" | "staff";
  senderName: string;
  mine: boolean;
  createdAt: string;
  attachment: ChatAttachmentDto | null;
};

export type ChatMemberDto = {
  id: string;
  name: string;
};
