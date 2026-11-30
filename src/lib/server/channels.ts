import "server-only";
// Integrações OFICIAIS: WhatsApp Cloud API, Messenger e Instagram (Graph API da Meta).
// TikTok: a API de mensagens exige aprovação da TikTok; o envio fica indisponível até lá.
import type { Canal } from "../types";

export const GRAPH = `https://graph.facebook.com/${process.env.META_GRAPH_VERSION || "v24.0"}`;

/** Nomes dos segredos por canal (guardados cifrados em crm_secrets). */
export const SECRET = {
  whatsapp: "wa_token",
  facebook: "fb_page_token",
  instagram: "ig_token",
  tiktok: "tiktok_token",
  appSecret: "meta_app_secret",
  nvidia: "nvidia_api_key",
} as const;

async function graph(path: string, token: string, init?: { method?: string; body?: unknown }) {
  // Token do login do Instagram (começa com "IG" ou foi guardado com o prefixo "iglogin:") usa graph.instagram.com.
  const ig = /^IG/.test(token) || token.startsWith("iglogin:");
  if (token.startsWith("iglogin:")) token = token.slice(8);
  const base = ig ? `https://graph.instagram.com/${process.env.META_GRAPH_VERSION || "v24.0"}` : GRAPH;
  const r = await fetch(`${base}/${path}`, {
    method: init?.method ?? "GET",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: init?.body ? JSON.stringify(init.body) : undefined,
    signal: AbortSignal.timeout(20_000),
    cache: "no-store",
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const e = j?.error ?? {};
    throw new Error(traduzErro(e.code, e.message ?? `Erro ${r.status} da Meta`));
  }
  return j;
}

function traduzErro(code: number | undefined, msg: string): string {
  if (code === 190) return "Token expirado ou inválido. Gere um novo token na Meta.";
  if (code === 10 || code === 200) return "O token não tem a permissão necessária para esta ação.";
  if (code === 131047 || /24 hours|re-engagement/i.test(msg)) return "Fora da janela de 24 h do WhatsApp: o cliente precisa mandar mensagem antes, ou use um modelo aprovado pela Meta.";
  if (code === 100) return `Dado inválido para a Meta: ${msg}`;
  return msg;
}

/** Testa as credenciais e devolve um rótulo amigável (número/página/conta). */
export async function testChannel(canal: Canal, contaId: string, token: string): Promise<string> {
  if (!contaId || !token) throw new Error("Preencha o identificador da conta e o token.");
  if (canal === "whatsapp") {
    const j = await graph(`${encodeURIComponent(contaId)}?fields=display_phone_number,verified_name`, token);
    return `${j.verified_name ?? "WhatsApp"} · ${j.display_phone_number ?? contaId}`;
  }
  if (canal === "facebook") {
    const j = await graph(`${encodeURIComponent(contaId)}?fields=name`, token);
    // Assina a Página para receber mensagens no webhook.
    await graph(`${encodeURIComponent(contaId)}/subscribed_apps`, token, { method: "POST", body: { subscribed_fields: ["messages", "messaging_postbacks"] } }).catch(() => null);
    return `Página ${j.name ?? contaId}`;
  }
  if (canal === "instagram") {
    const j = await graph(`${encodeURIComponent(contaId)}?fields=username,name`, token);
    return `Instagram @${j.username ?? contaId}`;
  }
  throw new Error("O TikTok ainda não liberou a API de mensagens para esta conta. Solicite acesso ao TikTok Business Messaging.");
}

/** Envia texto ao cliente pelo canal. Retorna o id externo da mensagem. */
export async function sendText(canal: Canal, contaId: string, token: string, para: string, texto: string): Promise<string | undefined> {
  if (canal === "whatsapp") {
    const j = await graph(`${encodeURIComponent(contaId)}/messages`, token, {
      method: "POST",
      body: { messaging_product: "whatsapp", recipient_type: "individual", to: para, type: "text", text: { preview_url: false, body: texto } },
    });
    return j?.messages?.[0]?.id;
  }
  if (canal === "facebook" || canal === "instagram") {
    const j = await graph(`me/messages`, token, { method: "POST", body: { recipient: { id: para }, messaging_type: "RESPONSE", message: { text: texto } } });
    return j?.message_id;
  }
  throw new Error("Envio pelo TikTok indisponível até a TikTok aprovar o acesso à API de mensagens.");
}

/** Resposta privada a um comentário (Direct/Messenger). A Meta permite uma por comentário, em até 7 dias. */
export async function respostaPrivada(token: string, commentId: string, texto: string): Promise<string | undefined> {
  const j = await graph(`me/messages`, token, { method: "POST", body: { recipient: { comment_id: commentId }, message: { text: texto } } });
  return j?.message_id;
}

/**
 * Janela de 24 h da Meta (Instagram/Messenger e WhatsApp oficial): fora dela, resposta comum é recusada.
 * Devolve a mensagem de erro amigável ou null quando pode enviar.
 */
export function foraDaJanela(canal: Canal, ultimaDoCliente?: string | null): string | null {
  if (canal === "tiktok") return null;
  if (!ultimaDoCliente) return canal === "whatsapp" ? null : "Este contato ainda não mandou mensagem. A Meta só permite responder quem escreveu primeiro.";
  if (Date.now() - new Date(ultimaDoCliente).getTime() <= 24 * 3_600_000) return null;
  return canal === "whatsapp"
    ? "Fora da janela de 24 h do WhatsApp oficial: o cliente precisa mandar mensagem antes, ou use um modelo aprovado pela Meta."
    : `Fora da janela de 24 h da Meta: o cliente precisa mandar uma nova mensagem no ${canal === "instagram" ? "Direct" : "Messenger"} para você poder responder.`;
}

export interface Inbound { ident: string; nome?: string; texto: string; externalId: string; daEmpresa?: boolean }

/** Extrai mensagens recebidas do corpo do webhook da Meta. Ignora status e ecos. */
export function parseMeta(canal: Canal, payload: unknown): Inbound[] {
  const out: Inbound[] = [];
  const p = payload as {
    entry?: {
      changes?: { field?: string; value?: { contacts?: { wa_id?: string; profile?: { name?: string } }[]; messages?: { id: string; from?: string; type?: string; text?: { body?: string }; button?: { text?: string }; interactive?: { button_reply?: { title?: string }; list_reply?: { title?: string } } }[]; message_echoes?: { id: string; to?: string; type?: string; text?: { body?: string } }[] } }[];
      messaging?: { sender?: { id?: string }; message?: { mid?: string; text?: string; is_echo?: boolean; attachments?: unknown[] } }[];
    }[];
  };
  for (const e of p.entry ?? []) {
    if (canal === "whatsapp") {
      for (const ch of e.changes ?? []) {
        const nomes = new Map((ch.value?.contacts ?? []).map((c) => [c.wa_id, c.profile?.name]));
        for (const m of ch.value?.messages ?? []) {
          if (!m.from) continue;
          const texto = m.text?.body ?? m.button?.text ?? m.interactive?.button_reply?.title ?? m.interactive?.list_reply?.title ?? `[${m.type ?? "mensagem"} recebida — abra no WhatsApp para ver]`;
          out.push({ ident: m.from, nome: nomes.get(m.from) ?? undefined, texto, externalId: m.id });
        }
        // Coexistência: mensagens que a equipe mandou pelo app WhatsApp Business do celular.
        for (const m of ch.value?.message_echoes ?? []) {
          if (!m.to) continue;
          out.push({ ident: m.to, texto: m.text?.body ?? `[${m.type ?? "mensagem"} enviada pelo celular]`, externalId: m.id, daEmpresa: true });
        }
      }
    } else {
      for (const m of e.messaging ?? []) {
        if (!m.sender?.id || !m.message?.mid || m.message.is_echo) continue;
        out.push({ ident: m.sender.id, texto: m.message.text ?? "[anexo recebido]", externalId: m.message.mid });
      }
    }
  }
  return out;
}

/** Nome de quem escreveu no Instagram/Messenger (API de perfil oficial; melhor esforço). */
export async function nomePerfil(canal: Canal, ident: string, token: string): Promise<string | undefined> {
  if ((canal !== "instagram" && canal !== "facebook") || !token || !/^\d{5,40}$/.test(ident)) return undefined;
  try {
    const campos = canal === "instagram" ? "name,username" : "first_name,last_name,name";
    const j = await graph(`${ident}?fields=${campos}`, token) as { name?: string; username?: string; first_name?: string; last_name?: string };
    return (j.name || [j.first_name, j.last_name].filter(Boolean).join(" ") || (j.username ? `@${j.username}` : "")).slice(0, 80) || undefined;
  } catch { return undefined; }
}

export interface Comentario { ident: string; nome?: string; texto: string; externalId: string }

/** Comentários em posts (Instagram: campo "comments"; Página do Facebook: campo "feed"). Viram leads. */
export function parseComentarios(canal: Canal, payload: unknown): Comentario[] {
  const out: Comentario[] = [];
  const p = payload as { entry?: { id?: string; changes?: { field?: string; value?: { id?: string; text?: string; message?: string; item?: string; verb?: string; comment_id?: string; from?: { id?: string; username?: string; name?: string } } }[] }[] };
  for (const e of p.entry ?? []) {
    for (const ch of e.changes ?? []) {
      const v = ch.value;
      if (!v?.from?.id || v.from.id === e.id) continue; // ignora comentários da própria conta
      if (canal === "instagram" && ch.field === "comments" && v.id) out.push({ ident: v.from.id, nome: v.from.username ? `@${v.from.username}` : undefined, texto: (v.text ?? "").slice(0, 500), externalId: v.id });
      if (canal === "facebook" && ch.field === "feed" && v.item === "comment" && v.verb === "add" && v.comment_id) out.push({ ident: v.from.id, nome: v.from.name, texto: (v.message ?? "").slice(0, 500), externalId: v.comment_id });
    }
  }
  return out;
}
