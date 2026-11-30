import "server-only";
import { decrypt, type Encrypted } from "./crypto";
import { supabaseServer } from "./guard";
import type { ChatAttachment, CompanyData } from "../types";

const clean = (v?: string) => (v ?? "").replace(/[^\x21-\x7E]/g, "");
const URL = clean(process.env.NEXT_PUBLIC_SUPABASE_URL);
const KEY = clean(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
const TOKEN = clean(process.env.CRM_SERVER_TOKEN);

/** Chamada de função do banco em nome do servidor (webhooks), autorizada pelo token do servidor. */
async function serverRpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  if (!URL || !KEY || !TOKEN) throw new Error("Servidor sem configuração do Supabase.");
  const r = await fetch(`${URL}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ p_token: TOKEN, ...args }),
    cache: "no-store",
  });
  const j = await r.json().catch(() => null);
  if (!r.ok) throw new Error((j && (j.message as string)) || `Banco respondeu ${r.status}`);
  return j as T;
}

export async function getSecrets(companyId: string): Promise<Record<string, string>> {
  const enc = await serverRpc<Record<string, Encrypted>>("crm_server_secrets", { p_company: companyId });
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(enc ?? {})) {
    try { out[k] = decrypt(v); } catch { /* chave trocada: ignora o segredo ilegível */ }
  }
  return out;
}

export async function getWorkspace(companyId: string): Promise<{ revision: number; data: CompanyData } | null> {
  return serverRpc("crm_server_workspace", { p_company: companyId });
}

export interface IngestResult { duplicate: boolean; conversationId?: string; messageId?: string; iaAtiva?: boolean }

export async function ingest(input: {
  companyId: string; canal: string; ident: string; nome?: string; texto: string; externalId?: string;
  autor?: "cliente" | "ia" | "humano" | "sistema"; convPatch?: Record<string, unknown>;
}): Promise<IngestResult> {
  if (!input.autor || input.autor === "cliente") return serverRpc("crm_server_chat_receive", {
    p_company: input.companyId, p_canal: input.canal, p_ident: input.ident, p_nome: input.nome ?? "", p_texto: input.texto,
    p_external: input.externalId ?? null, p_autor: "cliente",
  });
  return serverRpc("crm_server_ingest", {
    p_company: input.companyId, p_canal: input.canal, p_ident: input.ident, p_nome: input.nome ?? "",
    p_texto: input.texto, p_external_id: input.externalId ?? null, p_autor: input.autor ?? "cliente",
    p_conv_patch: input.convPatch ?? {},
  });
}

/** Coloca uma mensagem na fila do WhatsApp por QR (o worker envia). */
export async function waEnqueue(companyId: string, para: string, texto: string): Promise<number> {
  return serverRpc<number>("crm_server_wa_enqueue", { p_company: companyId, p_para: para, p_texto: texto });
}

export async function claimReply(companyId: string, conversationId: string, messageId: string): Promise<boolean> {
  return serverRpc("crm_server_ai_claim", { p_company: companyId, p_conversation: conversationId, p_message: messageId });
}

export async function finishWhatsAppReply(companyId: string, conversationId: string, messageId: string, reply: { resposta: string; transferir: boolean; motivo?: string }): Promise<boolean> {
  return serverRpc("crm_server_ai_finish", { p_company: companyId, p_conversation: conversationId, p_message: messageId, p_texto: reply.resposta, p_transferir: reply.transferir, p_motivo: reply.motivo ?? null });
}

export async function sendChatAttachment(companyId: string, conversationId: string, requestId: string, texto: string, attachment: ChatAttachment, userId: string) {
  return serverRpc<boolean>("crm_server_chat_send", { p_company: companyId, p_conversation: conversationId, p_request: requestId, p_texto: texto, p_media: attachment, p_user: userId });
}

/**
 * Altera os dados da empresa pelo servidor com controle de revisão: relê e reaplica a alteração
 * quando outra gravação (mensagem nova, outra pessoa) chegou antes. fn devolve false para não gravar.
 */
export async function serverMutate(companyId: string, fn: (d: CompanyData) => boolean | void): Promise<boolean> {
  for (let tentativa = 0; tentativa < 5; tentativa++) {
    const ws = await getWorkspace(companyId);
    if (!ws) return false;
    const d = ws.data;
    if (fn(d) === false) return false;
    try {
      await serverRpc<number>("crm_server_save", { p_company: companyId, p_revision: ws.revision, p_data: d });
      return true;
    } catch (e) {
      if (!/outra sessão|PT409/i.test((e as Error).message)) throw e;
      await new Promise((r) => setTimeout(r, 150 + Math.random() * 350));
    }
  }
  throw new Error("Não foi possível gravar: muitas alterações simultâneas.");
}

/** Arquivo de campanha para a fila do WhatsApp por QR. */
export async function enqueueCampaignMedia(companyId: string, id: string, para: string, texto: string, media: ChatAttachment) {
  return serverRpc<boolean>("crm_server_campaign_media", { p_company: companyId, p_id: id, p_para: para, p_texto: texto, p_media: media });
}

export function serverTokenOk(t: string | null): boolean {
  return Boolean(TOKEN && t && t.length === TOKEN.length && t === TOKEN);
}

/** Empresa dona de uma Página/conta conectada (webhook único da plataforma). */
export async function findCompany(canal: string, conta: string): Promise<string | null> {
  return serverRpc<string | null>("crm_server_find_company", { p_canal: canal, p_conta: conta });
}

/** Link temporário e público de um arquivo do Brave (para a Meta baixar a mídia da publicação). */
export async function linkTemporario(caminho: string, segundos = 3600): Promise<string> {
  const p = caminho.split("/").map(encodeURIComponent).join("/");
  const r = await fetch(`${URL}/storage/v1/object/sign/crm-chat-media/${p}`, {
    method: "POST", headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, "x-crm-server-token": TOKEN, "Content-Type": "application/json" },
    body: JSON.stringify({ expiresIn: segundos }), cache: "no-store",
  });
  const j = await r.json().catch(() => ({})) as { signedURL?: string; signedUrl?: string; message?: string };
  const rel = j.signedURL ?? j.signedUrl;
  if (!r.ok || !rel) throw new Error(`Não foi possível preparar a mídia (${j.message ?? r.status}).`);
  return rel.startsWith("http") ? rel : `${URL}/storage/v1${rel.startsWith("/") ? "" : "/"}${rel}`;
}

/** Empresas com publicações agendadas vencidas (ou com status do WhatsApp pendente). */
export async function empresasComPostagensVencidas(): Promise<string[]> {
  return (await serverRpc<string[] | null>("crm_server_social_pendentes", {}).catch(() => null)) ?? [];
}

/** Mascote da pessoa pelo e-mail (tela de login): "f" ou "m". */
export async function mascotePorEmailServidor(email: string): Promise<"f" | "m"> {
  const r = await serverRpc<string>("crm_server_mascote_por_email", { p_email: email }).catch(() => "m");
  return r === "f" ? "f" : "m";
}

/** Empresa do link público de agendamento (só com o recurso ligado). */
export async function companyBySlug(slug: string): Promise<string | null> {
  return serverRpc<string | null>("crm_server_company_by_slug", { p_slug: slug });
}

/** Cargo do usuário logado na empresa (via sessão do próprio usuário). */
export async function userRole(companyId: string): Promise<string | null> {
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("crm_role", { p_company: companyId });
  if (error) return null;
  return (data as string | null) ?? null;
}

export const GESTAO = ["Dono", "Administrador", "Gerente", "Gestor", "Supervisor", "Diretor", "CEO"];
