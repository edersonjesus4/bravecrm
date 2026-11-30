import type { Client, Conversation } from "./types";

export const CHAT_BUCKET = "crm-chat-media";
export const CHAT_FILE_LIMIT = 50 * 1024 * 1024;
/** Formato de UUID sem exigir versão RFC: a empresa migrada usa 11111111-1111-1111-1111-111111111111. */
export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** WhatsApp pode fornecer números brasileiros com ou sem o nono dígito. */
export function chatPhone(value: string) {
  let phone = value.replace(/\D/g, "");
  if (phone.length === 10 || phone.length === 11) phone = `55${phone}`;
  if (phone.length === 13 && phone.startsWith("55") && phone[4] === "9") phone = phone.slice(0, 4) + phone.slice(5);
  return phone;
}

export function conversationClient(clients: Client[], conversation: Conversation) {
  const linked = clients.find((client) => client.id === conversation.clientId);
  if (linked) return linked;
  const matches = clients.filter((client) => {
    if (client.identidades.some((id) => id.canal === conversation.canal && id.identificador === conversation.identificador)) return true;
    return conversation.canal === "whatsapp" && !conversation.identificador.startsWith("lid:") && !!client.whatsapp && chatPhone(client.whatsapp) === chatPhone(conversation.identificador);
  });
  return matches.length === 1 ? matches[0] : undefined;
}

export function chatFileUrl(path: string) {
  return `/api/canais/arquivo?caminho=${encodeURIComponent(path)}`;
}
