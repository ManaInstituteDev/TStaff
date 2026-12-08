import { getDemoConversationMessages } from "./demo-admin-store.js";
import { readDemoState, requireDemoSession } from "./demo-store.js";

const cacheName = "tstaff-demo-chat-attachments";
const key = (conversationId: string, fileId: string) => `/demo-chat-files/${conversationId}/${fileId}`;

export async function uploadDemoChatAttachment(conversationId: string, file: File) {
  getDemoConversationMessages(conversationId);
  const user = requireDemoSession(readDemoState());
  if (!file.size || file.size > 25 * 1024 * 1024 || !/\.(pdf|docx|png|jpe?g|webp|mp3|m4a|wav|ogg)$/i.test(file.name)) {
    throw new Error("نوع فایل مجاز نیست یا حجم آن بیش از ۲۵ مگابایت است.");
  }
  const id = crypto.randomUUID();
  await (await caches.open(cacheName)).put(key(conversationId, id), new Response(file, {
    headers: { "Content-Type": file.type || "application/octet-stream", "X-File-Owner": user.id, "X-File-Name": encodeURIComponent(file.name) },
  }));
  return { id, scanStatus: "AVAILABLE" as const };
}

export async function assertDemoChatAttachment(conversationId: string, attachmentId: string) {
  getDemoConversationMessages(conversationId);
  const file = await (await caches.open(cacheName)).match(key(conversationId, attachmentId));
  if (file?.headers.get("X-File-Owner") !== requireDemoSession(readDemoState()).id) {
    throw new Error("پیوست متعلق به فرستنده نیست.");
  }
}

export async function downloadDemoChatAttachment(conversationId: string, messageId: string) {
  const attachmentId = getDemoConversationMessages(conversationId).find(({ id }) => id === messageId)?.attachmentId;
  const response = attachmentId && await (await caches.open(cacheName)).match(key(conversationId, attachmentId));
  if (!response) throw new Error("پیوست در دسترس نیست.");
  return { file: await response.blob(), name: decodeURIComponent(response.headers.get("X-File-Name") ?? "پیوست") };
}
