import "server-only";
// Login com a Meta (Embedded Signup do WhatsApp com coexistência por QR Code, e
// Facebook Login for Business para Páginas/Instagram). O "code" vira token só aqui no servidor.
import { getSecrets, getWorkspace } from "./db";
import { GRAPH, SECRET } from "./channels";
import { plataformaMeta, unificadoPronto } from "./plataforma";

const clean = (v?: string) => (v ?? "").replace(/[^\x21-\x7E]/g, "");

export interface MetaApp { appId: string; appSecret: string; configWa: string; configPages: string; ready: boolean; igAppId: string; igAppSecret: string; igPronto: boolean }

/** App da Meta: plataforma (Vercel ou configuração do administrador) ou, se ausente, o app configurado pela empresa. */
export async function metaApp(companyId: string): Promise<MetaApp> {
  const pl = await plataformaMeta();
  let appId = pl.appId;
  let appSecret = pl.appSecret;
  let configWa = pl.configWa;
  let configPages = pl.configPages;
  if (!appId || !appSecret || !configWa || !configPages) {
    const [ws, sec] = await Promise.all([getWorkspace(companyId), getSecrets(companyId)]);
    const m = ws?.data.metaApp;
    appId ||= clean(m?.appId); configWa ||= clean(m?.configWa); configPages ||= clean(m?.configPages);
    appSecret ||= clean(sec[SECRET.appSecret]);
  }
  return { appId, appSecret, configWa, configPages, ready: /^\d+$/.test(appId) && appSecret.length > 10, igAppId: pl.igAppId, igAppSecret: pl.igAppSecret, igPronto: unificadoPronto(pl) || (/^\d+$/.test(pl.igAppId) && pl.igAppSecret.length > 10) };
}

async function get<T>(path: string, token: string): Promise<T> {
  const r = await fetch(`${GRAPH}/${path}`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store", signal: AbortSignal.timeout(20_000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j?.error?.message ?? `Meta respondeu ${r.status}`);
  return j as T;
}
async function post<T>(path: string, token: string, body: unknown): Promise<T> {
  const r = await fetch(`${GRAPH}/${path}`, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify(body), cache: "no-store", signal: AbortSignal.timeout(20_000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j?.error?.message ?? `Meta respondeu ${r.status}`);
  return j as T;
}

/** Troca o "code" do popup por um token (nunca sai do servidor). */
export async function exchangeCode(app: MetaApp, code: string): Promise<string> {
  const u = new URL(`${GRAPH}/oauth/access_token`);
  u.search = new URLSearchParams({ client_id: app.appId, client_secret: app.appSecret, code }).toString();
  const r = await fetch(u, { cache: "no-store", signal: AbortSignal.timeout(20_000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || typeof j.access_token !== "string") throw new Error("A Meta não concluiu a autorização. Confira se o App ID, a chave secreta e a configuração são do mesmo app e tente de novo.");
  return j.access_token;
}

interface Numero { id: string; display_phone_number?: string; verified_name?: string; status?: string; platform_type?: string }

/** WhatsApp: escolhe o número, registra (se não for coexistência) e liga o webhook desta empresa. */
export async function concluirWhatsApp(input: {
  app: MetaApp; code: string; wabaId: string; phoneNumberId: string | null; coexistencia: boolean; pin: string | null;
  webhookUrl: string; verifyToken: string;
}): Promise<{ token: string; numero: Numero; pinGerado?: string }> {
  const token = await exchangeCode(input.app, input.code);
  const lista = await get<{ data?: Numero[] }>(`${input.wabaId}/phone_numbers?fields=id,display_phone_number,verified_name,status,platform_type`, token);
  const numeros = lista.data ?? [];
  const numero = input.phoneNumberId ? numeros.find((n) => n.id === input.phoneNumberId) : numeros.length === 1 ? numeros[0] : undefined;
  if (!numero) throw new Error(numeros.length > 1 ? "A conta tem vários números e a Meta não informou qual foi escolhido. Conecte de novo selecionando o número." : "A Meta não devolveu o número conectado. Tente de novo.");
  let pinGerado: string | undefined;
  // Na coexistência o número continua no app do celular: não se registra na Cloud API.
  if (!input.coexistencia && numero.status !== "CONNECTED") {
    const pin = input.pin ?? String(Math.floor(Math.random() * 1_000_000)).padStart(6, "0");
    await post(`${numero.id}/register`, token, { messaging_product: "whatsapp", pin }).catch(() => {
      throw new Error("A Meta não registrou o número. Se ele já tem verificação em duas etapas, informe o PIN e conecte de novo.");
    });
    if (!input.pin) pinGerado = pin;
  }
  // Webhook específico desta conta do WhatsApp apontando para esta empresa.
  await post(`${input.wabaId}/subscribed_apps`, token, { override_callback_uri: input.webhookUrl, verify_token: input.verifyToken })
    .catch(() => post(`${input.wabaId}/subscribed_apps`, token, {}));
  if (input.coexistencia) {
    // Pede à Meta para sincronizar contatos e histórico do app (melhor esforço).
    await post(`${numero.id}/smb_app_data`, token, { messaging_product: "whatsapp", sync_type: "smb_app_state_sync" }).catch(() => null);
  }
  return { token, numero, pinGerado };
}

export interface PaginaMeta { id: string; nome: string; token: string; ig?: { id: string; username?: string } }

/** Facebook Login for Business: lista as Páginas autorizadas (com Instagram ligado, se houver). */
export async function listarPaginas(app: MetaApp, auth: { code?: string; accessToken?: string }): Promise<PaginaMeta[]> {
  let userToken: string;
  if (auth.code) userToken = await exchangeCode(app, auth.code);
  else {
    // Login clássico: troca o token curto por um de longa duração (os tokens de Página ficam permanentes).
    const u = new URL(`${GRAPH}/oauth/access_token`);
    u.search = new URLSearchParams({ grant_type: "fb_exchange_token", client_id: app.appId, client_secret: app.appSecret, fb_exchange_token: auth.accessToken ?? "" }).toString();
    const r = await fetch(u, { cache: "no-store", signal: AbortSignal.timeout(20_000) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.access_token) throw new Error("A Meta não confirmou o login. Tente de novo.");
    userToken = j.access_token;
  }
  const r = await get<{ data?: { id: string; name: string; access_token: string; instagram_business_account?: { id: string; username?: string } }[] }>(
    "me/accounts?fields=id,name,access_token,instagram_business_account{id,username}&limit=100", userToken);
  return (r.data ?? []).map((p) => ({ id: p.id, nome: p.name, token: p.access_token, ig: p.instagram_business_account }));
}

/** Assina a Página para o app receber mensagens (Messenger e Instagram). */
export async function assinarPagina(pageId: string, pageToken: string) {
  // "feed" traz comentários da Página (viram leads); se o app ainda não tiver essa permissão, assina só mensagens.
  await post(`${pageId}/subscribed_apps`, pageToken, { subscribed_fields: ["messages", "messaging_postbacks", "feed"] })
    .catch(() => post(`${pageId}/subscribed_apps`, pageToken, { subscribed_fields: ["messages", "messaging_postbacks"] }));
}

export async function companySecretsSafe(companyId: string) {
  return getSecrets(companyId).catch(() => ({} as Record<string, string>));
}
