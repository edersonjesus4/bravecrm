import "server-only";
// Configuração da plataforma com a Meta (uma vez, pelo administrador): vale para todas as empresas.
// Ordem: variáveis da Vercel → configuração salva pelo administrador no próprio Brave CRM.
import { createHmac, timingSafeEqual } from "node:crypto";
import { decrypt, type Encrypted } from "./crypto";

const clean = (v?: string) => (v ?? "").replace(/[^\x21-\x7E]/g, "");

export interface Plataforma { appId: string; appSecret: string; configWa: string; configPages: string; configIg: string; igAppId: string; igAppSecret: string }

let cache: { em: number; v: Plataforma } | null = null;

export async function plataformaMeta(): Promise<Plataforma> {
  if (cache && Date.now() - cache.em < 60_000) return cache.v;
  let db: Record<string, unknown> = {};
  try {
    const url = clean(process.env.NEXT_PUBLIC_SUPABASE_URL), key = clean(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY), token = clean(process.env.CRM_SERVER_TOKEN);
    const r = await fetch(`${url}/rest/v1/rpc/crm_server_platform`, { method: "POST", headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" }, body: JSON.stringify({ p_token: token }), cache: "no-store" });
    if (r.ok) db = (await r.json()) ?? {};
  } catch { /* sem configuração salva */ }
  const txt = (n: string) => (typeof db[n] === "string" ? clean(db[n] as string) : "");
  const seg = (n: string) => { try { return db[n] ? clean(decrypt(db[n] as Encrypted)) : ""; } catch { return ""; } };
  const v: Plataforma = {
    appId: clean(process.env.META_APP_ID) || txt("meta_app_id"),
    appSecret: clean(process.env.META_APP_SECRET) || seg("meta_app_secret"),
    configWa: clean(process.env.META_CONFIG_WHATSAPP) || txt("meta_config_wa"),
    configPages: clean(process.env.META_CONFIG_PAGES) || txt("meta_config_pages"),
    configIg: clean(process.env.META_CONFIG_INSTAGRAM) || txt("meta_config_ig"),
    igAppId: clean(process.env.META_IG_APP_ID) || txt("ig_app_id"),
    igAppSecret: clean(process.env.META_IG_APP_SECRET) || seg("ig_app_secret"),
  };
  cache = { em: Date.now(), v };
  return v;
}

export function limparCachePlataforma() { cache = null; }

/* ---------- "state" assinado do login do Instagram (evita que alguém conecte a conta na empresa errada) ---------- */

function chave() { return Buffer.from((process.env.ENCRYPTION_KEY ?? "").trim(), "base64"); }

export function assinarEstado(dados: { c: string; u: string; m?: "fb" | "ig"; k?: "facebook" }): string {
  const corpo = Buffer.from(JSON.stringify({ ...dados, t: Date.now() })).toString("base64url");
  return `${corpo}.${createHmac("sha256", chave()).update(`ig:${corpo}`).digest("base64url")}`;
}

export function lerEstado(estado: string): { c: string; u: string; m?: "fb" | "ig"; k?: "facebook" } | null {
  const [corpo, ass] = estado.split(".");
  if (!corpo || !ass) return null;
  const esperado = createHmac("sha256", chave()).update(`ig:${corpo}`).digest("base64url");
  if (esperado.length !== ass.length || !timingSafeEqual(Buffer.from(esperado), Buffer.from(ass))) return null;
  try {
    const j = JSON.parse(Buffer.from(corpo, "base64url").toString()) as { c: string; u: string; t: number; m?: "fb" | "ig"; k?: "facebook" };
    return Date.now() - j.t < 20 * 60_000 ? { c: j.c, u: j.u, m: j.m, k: j.k === "facebook" ? "facebook" : undefined } : null;
  } catch { return null; }
}

/* ---------- Instagram API com login do Instagram (não precisa de Página do Facebook) ---------- */

export const IG_GRAPH = `https://graph.instagram.com/${process.env.META_GRAPH_VERSION || "v24.0"}`;
export const IG_ESCOPOS = "instagram_business_basic,instagram_business_manage_messages,instagram_business_manage_comments,instagram_business_manage_insights";

export function urlLoginInstagram(p: Plataforma, redirect: string, estado: string) {
  const u = new URL("https://www.instagram.com/oauth/authorize");
  u.search = new URLSearchParams({ enable_fb_login: "0", force_authentication: "1", client_id: p.igAppId, redirect_uri: redirect, response_type: "code", scope: IG_ESCOPOS, state: estado }).toString();
  return u.toString();
}

/** Troca o código por um token de longa duração (60 dias) e busca a conta. */
export async function concluirInstagram(p: Plataforma, code: string, redirect: string) {
  const r1 = await fetch("https://api.instagram.com/oauth/access_token", {
    method: "POST", body: new URLSearchParams({ client_id: p.igAppId, client_secret: p.igAppSecret, grant_type: "authorization_code", redirect_uri: redirect, code: code.replace(/#_$/, "") }), signal: AbortSignal.timeout(20_000),
  });
  const j1 = await r1.json().catch(() => ({})) as { access_token?: string; error_message?: string };
  if (!r1.ok || !j1.access_token) throw new Error(j1.error_message ? `O Instagram recusou: ${j1.error_message}` : "O Instagram não concluiu a autorização. Tente de novo.");
  const u2 = new URL("https://graph.instagram.com/access_token");
  u2.search = new URLSearchParams({ grant_type: "ig_exchange_token", client_secret: p.igAppSecret, access_token: j1.access_token }).toString();
  const j2 = await (await fetch(u2, { signal: AbortSignal.timeout(20_000) })).json().catch(() => ({})) as { access_token?: string };
  const token = j2.access_token || j1.access_token;
  const me = await (await fetch(`${IG_GRAPH}/me?fields=user_id,username,name,account_type`, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(20_000) })).json().catch(() => ({})) as { user_id?: string; username?: string; name?: string; account_type?: string; error?: { message?: string } };
  if (!me.user_id) throw new Error(me.error?.message ? `Instagram: ${me.error.message}` : "Não foi possível ler a conta do Instagram.");
  // Assina os eventos (mensagens e comentários) desta conta para o webhook do app.
  await fetch(`${IG_GRAPH}/me/subscribed_apps?subscribed_fields=messages,comments`, { method: "POST", headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(20_000) }).catch(() => null);
  return { token, contaId: String(me.user_id), username: me.username ?? "", nome: me.name ?? "", tipo: me.account_type ?? "" };
}

/** Renova o token do Instagram (vale 60 dias; renovamos depois de 30). */
export async function renovarTokenInstagram(token: string): Promise<string | null> {
  const u = new URL("https://graph.instagram.com/refresh_access_token");
  u.search = new URLSearchParams({ grant_type: "ig_refresh_token", access_token: token }).toString();
  const j = await (await fetch(u, { signal: AbortSignal.timeout(20_000) }).catch(() => null))?.json().catch(() => null) as { access_token?: string } | null;
  return j?.access_token ?? null;
}

/** Token do login do Instagram (começa com "IG") usa graph.instagram.com; o da Página usa graph.facebook.com. */
export const ehTokenInstagram = (token: string) => /^IG/.test(token);

/* ---------- Login unificado da Meta (apps novos): janela do Facebook/Instagram com configuração própria ---------- */

const FB = `https://graph.facebook.com/${process.env.META_GRAPH_VERSION || "v24.0"}`;

/** Pronto para o botão “Entrar com Instagram” no formato novo da Meta. */
export const unificadoPronto = (p: Plataforma) => /^\d+$/.test(p.appId) && p.appSecret.length > 10 && /^\d+$/.test(p.configIg);

export function urlLoginUnificado(p: Plataforma, redirect: string, estado: string) {
  const u = new URL("https://www.facebook.com/dialog/oauth");
  u.search = new URLSearchParams({ client_id: p.appId, config_id: p.configIg, display: "page", override_default_response_type: "true", redirect_uri: redirect, response_type: "code", state: estado }).toString();
  return u.toString();
}

/**
 * Troca o código e descobre a conta do Instagram autorizada.
 * 1º: Página do Facebook ligada ao Instagram (token da Página — caminho oficial da API de mensagens).
 * 2º: se a Meta devolveu um acesso no formato do Instagram, usamos graph.instagram.com (guardado com o prefixo "iglogin:").
 */
/** Página do Facebook (Messenger): mesma autorização, conecta a Página escolhida. */
export async function concluirPagina(p: Plataforma, code: string, redirect: string) {
  const u = new URL(`${FB}/oauth/access_token`);
  u.search = new URLSearchParams({ client_id: p.appId, client_secret: p.appSecret, redirect_uri: redirect, code }).toString();
  const j = await (await fetch(u, { cache: "no-store", signal: AbortSignal.timeout(20_000) })).json().catch(() => ({})) as { access_token?: string; error?: { message?: string } };
  if (!j.access_token) throw new Error(j.error?.message ? `A Meta recusou: ${j.error.message}` : "A Meta não concluiu a autorização. Tente de novo.");
  const token = j.access_token;
  type Pg = { id?: string; name?: string; access_token?: string };
  const pag = await (await fetch(`${FB}/me/accounts?fields=id,name,access_token&limit=100`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store", signal: AbortSignal.timeout(20_000) })).json().catch(() => ({})) as { data?: Pg[] };
  const lista: Pg[] = (pag.data ?? []).filter((x) => x.id && x.access_token);
  if (!lista.length) {
    const dbg = await (await fetch(`${FB}/debug_token?input_token=${encodeURIComponent(token)}`, { headers: { Authorization: `Bearer ${p.appId}|${p.appSecret}` }, cache: "no-store", signal: AbortSignal.timeout(20_000) })).json().catch(() => ({})) as { data?: { granular_scopes?: { scope: string; target_ids?: string[] }[] } };
    const ids = [...new Set((dbg.data?.granular_scopes ?? []).filter((s) => s.scope.startsWith("pages_")).flatMap((s) => s.target_ids ?? []))];
    for (const id of ids.slice(0, 20)) {
      const pg = await (await fetch(`${FB}/${encodeURIComponent(id)}?fields=id,name,access_token`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store", signal: AbortSignal.timeout(20_000) })).json().catch(() => ({})) as Pg;
      if (pg.id && pg.access_token) lista.push(pg);
    }
  }
  const pg = lista[0];
  if (!pg?.id || !pg.access_token) throw new Error("Nenhuma Página do Facebook foi autorizada. Clique em “Entrar com Facebook” de novo e marque a sua Página na janela da Meta.");
  await fetch(`${FB}/${pg.id}/subscribed_apps`, { method: "POST", headers: { Authorization: `Bearer ${pg.access_token}`, "Content-Type": "application/json" }, body: JSON.stringify({ subscribed_fields: ["messages", "messaging_postbacks", "feed"] }), signal: AbortSignal.timeout(20_000) })
    .then((r) => (r.ok ? r : fetch(`${FB}/${pg.id}/subscribed_apps`, { method: "POST", headers: { Authorization: `Bearer ${pg.access_token}`, "Content-Type": "application/json" }, body: JSON.stringify({ subscribed_fields: ["messages", "messaging_postbacks"] }) }))).catch(() => null);
  return { token: pg.access_token, contaId: pg.id, nome: pg.name ?? pg.id, outras: lista.length - 1 };
}

export async function concluirUnificado(p: Plataforma, code: string, redirect: string) {
  const u = new URL(`${FB}/oauth/access_token`);
  u.search = new URLSearchParams({ client_id: p.appId, client_secret: p.appSecret, redirect_uri: redirect, code }).toString();
  const j = await (await fetch(u, { cache: "no-store", signal: AbortSignal.timeout(20_000) })).json().catch(() => ({})) as { access_token?: string; error?: { message?: string } };
  if (!j.access_token) throw new Error(j.error?.message ? `A Meta recusou: ${j.error.message}` : "A Meta não concluiu a autorização. Tente de novo.");
  const token = j.access_token;
  // 1) Páginas com Instagram profissional ligado.
  const pag = await (await fetch(`${FB}/me/accounts?fields=id,name,access_token,instagram_business_account{id,username}&limit=100`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store", signal: AbortSignal.timeout(20_000) })).json().catch(() => ({})) as { data?: { id: string; name: string; access_token: string; instagram_business_account?: { id: string; username?: string } }[] };
  let comIg = (pag.data ?? []).filter((x) => x.instagram_business_account?.id);
  // Token de "usuário do sistema" (Login para Empresas): /me/accounts pode vir vazio. Pergunta à Meta quais Páginas/contas foram autorizadas.
  let escopos: { scope: string; target_ids?: string[] }[] = [];
  if (!comIg.length) {
    const dbg = await (await fetch(`${FB}/debug_token?input_token=${encodeURIComponent(token)}`, { headers: { Authorization: `Bearer ${p.appId}|${p.appSecret}` }, cache: "no-store", signal: AbortSignal.timeout(20_000) })).json().catch(() => ({})) as { data?: { granular_scopes?: { scope: string; target_ids?: string[] }[] } };
    escopos = dbg.data?.granular_scopes ?? [];
    const paginas = [...new Set(escopos.filter((s) => s.scope.startsWith("pages_")).flatMap((s) => s.target_ids ?? []))];
    for (const id of paginas.slice(0, 20)) {
      const pg = await (await fetch(`${FB}/${encodeURIComponent(id)}?fields=id,name,access_token,instagram_business_account{id,username}`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store", signal: AbortSignal.timeout(20_000) })).json().catch(() => ({})) as { id?: string; name?: string; access_token?: string; instagram_business_account?: { id: string; username?: string } };
      if (pg.id && pg.access_token && pg.instagram_business_account?.id) comIg.push({ id: pg.id, name: pg.name ?? "", access_token: pg.access_token, instagram_business_account: pg.instagram_business_account });
    }
    comIg = comIg.filter((x, i, a) => a.findIndex((y) => y.id === x.id) === i);
  }
  if (comIg.length) {
    const pg = comIg[0]!;
    await fetch(`${FB}/${pg.id}/subscribed_apps`, { method: "POST", headers: { Authorization: `Bearer ${pg.access_token}`, "Content-Type": "application/json" }, body: JSON.stringify({ subscribed_fields: ["messages", "messaging_postbacks", "feed"] }), signal: AbortSignal.timeout(20_000) })
      .then((r) => (r.ok ? r : fetch(`${FB}/${pg.id}/subscribed_apps`, { method: "POST", headers: { Authorization: `Bearer ${pg.access_token}`, "Content-Type": "application/json" }, body: JSON.stringify({ subscribed_fields: ["messages", "messaging_postbacks"] }) }))).catch(() => null);
    return { token: pg.access_token, contaId: pg.instagram_business_account!.id, username: pg.instagram_business_account!.username ?? "", pagina: pg.name, outras: comIg.length - 1 };
  }
  // 2) Acesso no formato do Instagram (login unificado “compatível com o Login do Instagram”).
  const me = await (await fetch(`${IG_GRAPH}/me?fields=user_id,username,name`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store", signal: AbortSignal.timeout(20_000) })).json().catch(() => ({})) as { user_id?: string; username?: string; error?: { message?: string } };
  if (me.user_id) {
    await fetch(`${IG_GRAPH}/me/subscribed_apps?subscribed_fields=messages,comments`, { method: "POST", headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(20_000) }).catch(() => null);
    return { token: `iglogin:${token}`, contaId: String(me.user_id), username: me.username ?? "", pagina: "", outras: 0 };
  }
  const temIg = escopos.some((s) => s.scope.startsWith("instagram_") && s.target_ids?.length);
  const temPg = escopos.some((s) => s.scope.startsWith("pages_") && s.target_ids?.length);
  console.warn("[meta] login unificado sem conta", { paginas: (pag.data ?? []).length, escopos: escopos.map((s) => `${s.scope}:${s.target_ids?.length ?? 0}`) });
  if (temIg && !temPg) throw new Error("A Meta liberou o Instagram, mas não a Página do Facebook ligada a ele. Clique em “Entrar com Instagram” de novo e, na janela da Meta, marque também a Página (o Direct funciona pela Página ligada ao Instagram).");
  throw new Error("Não encontramos uma conta profissional do Instagram ligada a uma Página nessa autorização. Na janela da Meta, marque a conta do Instagram e a Página ligada a ela e tente de novo.");
}
