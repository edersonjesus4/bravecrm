import "server-only";
// Estatísticas das redes pela API oficial da Meta: conta, alcance, interações e últimas postagens.
import { SECRET } from "./channels";
import { getSecrets, getWorkspace } from "./db";

const V = process.env.META_GRAPH_VERSION || "v24.0";

export interface PostResumo { id: string; legenda: string; tipo: string; img?: string; link?: string; quando: string; curtidas: number; comentarios: number; compart?: number }
export interface RedeResumo { nome?: string; seguidores?: number; publicacoes?: number; totais: Record<string, number>; serie: { dia: string; valor: number }[]; posts: PostResumo[]; avisos: string[] }
export interface Insights { instagram?: RedeResumo; facebook?: RedeResumo; dias: number }

async function get<T = Record<string, unknown>>(base: string, caminho: string, token: string, params: Record<string, string> = {}): Promise<T> {
  const url = new URL(`${base}/${V}/${caminho}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const r = await fetch(url, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store", signal: AbortSignal.timeout(25_000) });
  const j = await r.json().catch(() => ({})) as { error?: { message?: string } };
  if (!r.ok || j.error) throw new Error(j.error?.message || `A Meta respondeu ${r.status}`);
  return j as T;
}

const aviso = (e: unknown) => {
  const m = (e as Error).message || "";
  return /permission|\(#10\)|\(#200\)|insights/i.test(m) ? "Falta a permissão de estatísticas. Reconecte o canal em Configurações › Canais." : m.slice(0, 160);
};

type Metrica = { name: string; total_value?: { value: number }; values?: { value: number; end_time: string }[] };

async function instagram(token: string, igId: string, dias: number): Promise<RedeResumo> {
  const viaIg = token.startsWith("iglogin:") || /^IG/.test(token);
  const tk = token.replace(/^iglogin:/, "");
  const base = viaIg ? "https://graph.instagram.com" : "https://graph.facebook.com";
  const out: RedeResumo = { totais: {}, serie: [], posts: [], avisos: [] };
  const until = Math.floor(Date.now() / 1000), since = until - dias * 86400;
  const [conta, tot, serie, midia] = await Promise.allSettled([
    get<{ username?: string; followers_count?: number; media_count?: number }>(base, igId, tk, { fields: "username,followers_count,media_count" }),
    get<{ data: Metrica[] }>(base, `${igId}/insights`, tk, { metric: "reach,views,accounts_engaged,total_interactions,likes,comments,shares,saves", metric_type: "total_value", period: "day", since: String(since), until: String(until) }),
    get<{ data: Metrica[] }>(base, `${igId}/insights`, tk, { metric: "reach", period: "day", since: String(since), until: String(until) }),
    get<{ data: { id: string; caption?: string; media_type?: string; media_product_type?: string; media_url?: string; thumbnail_url?: string; permalink?: string; timestamp: string; like_count?: number; comments_count?: number }[] }>(base, `${igId}/media`, tk, { fields: "id,caption,media_type,media_product_type,media_url,thumbnail_url,permalink,timestamp,like_count,comments_count", limit: "12" }),
  ]);
  if (conta.status === "fulfilled") { out.nome = conta.value.username; out.seguidores = conta.value.followers_count; out.publicacoes = conta.value.media_count; } else out.avisos.push(aviso(conta.reason));
  if (tot.status === "fulfilled") for (const m of tot.value.data ?? []) out.totais[m.name] = m.total_value?.value ?? 0; else out.avisos.push(aviso(tot.reason));
  if (serie.status === "fulfilled") out.serie = (serie.value.data?.[0]?.values ?? []).map((v) => ({ dia: v.end_time.slice(0, 10), valor: v.value }));
  if (midia.status === "fulfilled") out.posts = (midia.value.data ?? []).map((p) => ({ id: p.id, legenda: p.caption ?? "", tipo: p.media_product_type === "REELS" ? "Reels" : p.media_type === "CAROUSEL_ALBUM" ? "Carrossel" : p.media_type === "VIDEO" ? "Vídeo" : "Foto", img: p.thumbnail_url ?? p.media_url, link: p.permalink, quando: p.timestamp, curtidas: p.like_count ?? 0, comentarios: p.comments_count ?? 0 }));
  else out.avisos.push(aviso(midia.reason));
  return out;
}

async function facebook(token: string, pageId: string, dias: number): Promise<RedeResumo> {
  const fb = "https://graph.facebook.com";
  const out: RedeResumo = { totais: {}, serie: [], posts: [], avisos: [] };
  const until = Math.floor(Date.now() / 1000), since = until - dias * 86400;
  const [conta, posts] = await Promise.allSettled([
    get<{ name?: string; followers_count?: number; fan_count?: number }>(fb, pageId, token, { fields: "name,followers_count,fan_count" }),
    get<{ data: { id: string; message?: string; created_time: string; permalink_url?: string; full_picture?: string; shares?: { count: number }; reactions?: { summary?: { total_count: number } }; comments?: { summary?: { total_count: number } } }[] }>(fb, `${pageId}/posts`, token, { fields: "id,message,created_time,permalink_url,full_picture,shares,reactions.summary(total_count).limit(0),comments.summary(total_count).limit(0)", limit: "12" }),
  ]);
  if (conta.status === "fulfilled") { out.nome = conta.value.name; out.seguidores = conta.value.followers_count ?? conta.value.fan_count; } else out.avisos.push(aviso(conta.reason));
  if (posts.status === "fulfilled") out.posts = (posts.value.data ?? []).map((p) => ({ id: p.id, legenda: p.message ?? "", tipo: "Post", img: p.full_picture, link: p.permalink_url, quando: p.created_time, curtidas: p.reactions?.summary?.total_count ?? 0, comentarios: p.comments?.summary?.total_count ?? 0, compart: p.shares?.count ?? 0 }));
  else out.avisos.push(aviso(posts.reason));
  // A Meta troca nomes de métricas de Página com frequência: cada uma é pedida separada e as que falharem são ignoradas.
  const nomes: Record<string, string> = { page_total_media_view_unique: "reach", page_media_view: "views", page_post_engagements: "total_interactions", page_follows: "follows", page_impressions_unique: "reach" };
  for (const m of Object.keys(nomes)) {
    if (out.totais[nomes[m]!] !== undefined) continue;
    try {
      const r = await get<{ data: Metrica[] }>(fb, `${pageId}/insights`, token, { metric: m, period: "day", since: String(since), until: String(until) });
      const vals = r.data?.[0]?.values ?? [];
      if (!vals.length) continue;
      out.totais[nomes[m]!] = m === "page_follows" ? vals.at(-1)!.value : vals.reduce((t, v) => t + (Number(v.value) || 0), 0);
      if (nomes[m] === "reach" && !out.serie.length) out.serie = vals.map((v) => ({ dia: v.end_time.slice(0, 10), valor: Number(v.value) || 0 }));
    } catch { /* métrica indisponível nesta Página */ }
  }
  if (!Object.keys(out.totais).length && !out.avisos.length) out.avisos.push("A Meta ainda não liberou as estatísticas da Página (precisa da permissão read_insights).");
  out.totais.likes ??= out.posts.reduce((t, p) => t + p.curtidas, 0);
  out.totais.comments ??= out.posts.reduce((t, p) => t + p.comentarios, 0);
  return out;
}

export async function insightsDaEmpresa(companyId: string, dias = 28): Promise<Insights> {
  const ws = await getWorkspace(companyId);
  if (!ws) return { dias };
  const secrets = await getSecrets(companyId);
  const ig = ws.data.channels.find((c) => c.canal === "instagram" && c.estado === "conectado");
  const fb = ws.data.channels.find((c) => c.canal === "facebook" && c.estado === "conectado");
  const [a, b] = await Promise.all([
    ig?.contaId && secrets[SECRET.instagram] ? instagram(secrets[SECRET.instagram]!, ig.contaId, dias).catch((e) => ({ totais: {}, serie: [], posts: [], avisos: [aviso(e)] })) : undefined,
    fb?.contaId && secrets[SECRET.facebook] ? facebook(secrets[SECRET.facebook]!, fb.contaId, dias).catch((e) => ({ totais: {}, serie: [], posts: [], avisos: [aviso(e)] })) : undefined,
  ]);
  return { instagram: a, facebook: b, dias };
}
