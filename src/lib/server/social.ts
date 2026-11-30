import "server-only";
// Publica nas redes pelas APIs oficiais da Meta (Instagram e Página do Facebook).
// O status do WhatsApp sai pelo conector QR (o WhatsApp oficial não tem API de status).
import { SECRET } from "./channels";
import { getSecrets, getWorkspace, linkTemporario, serverMutate } from "./db";
import { ehVideo, situacaoFinal } from "../social";
import type { CompanyData, FormatoPost, MidiaPost, Postagem, RedeSocial, ResultadoPost } from "../types";

const V = process.env.META_GRAPH_VERSION || "v24.0";
const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function graph(base: string, caminho: string, token: string, params: Record<string, string>, metodo: "GET" | "POST" = "POST") {
  const url = new URL(`${base}/${V}/${caminho}`);
  const opts: RequestInit = { method: metodo, headers: { Authorization: `Bearer ${token}` }, cache: "no-store", signal: AbortSignal.timeout(60_000) };
  if (metodo === "GET") for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  else opts.body = new URLSearchParams(params);
  const r = await fetch(url, opts);
  const j = await r.json().catch(() => ({})) as Record<string, unknown> & { error?: { message?: string; error_user_msg?: string } };
  if (!r.ok || j.error) throw new Error(j.error?.error_user_msg || j.error?.message || `A Meta respondeu ${r.status}`);
  return j;
}

function erroAmigavel(e: unknown): string {
  const m = (e as Error).message || "Falha desconhecida";
  if (/permission|permiss|\(#10\)|\(#200\)|pages_manage_posts/i.test(m)) return "Falta permissão de publicação. Reconecte o canal em Configurações › Canais e autorize publicar.";
  if (/aspect ratio|proporção/i.test(m)) return "Proporção da imagem não aceita (use entre 4:5 e 1,91:1 no feed).";
  if (/limit|quota/i.test(m)) return "Limite diário de publicações da rede atingido. Tente amanhã.";
  return m.slice(0, 240);
}

/* ---------------- Instagram ---------------- */

async function publicarInstagram(token: string, igId: string, formato: FormatoPost, legenda: string, midias: { url: string; video: boolean }[]): Promise<{ id: string }> {
  const viaIg = token.startsWith("iglogin:") || /^IG/.test(token);
  const tk = token.replace(/^iglogin:/, "");
  const base = viaIg ? "https://graph.instagram.com" : "https://graph.facebook.com";
  const conta = viaIg ? "me" : igId;
  const aguardar = async (id: string) => {
    for (let i = 0; i < 40; i++) {
      const s = await graph(base, id, tk, { fields: "status_code" }, "GET") as { status_code?: string };
      if (s.status_code === "FINISHED") return;
      if (s.status_code === "ERROR" || s.status_code === "EXPIRED") throw new Error("O Instagram não conseguiu processar a mídia (confira formato e duração).");
      await espera(i < 6 ? 3000 : 6000);
    }
    throw new Error("O Instagram demorou demais para processar o vídeo. Tente de novo.");
  };
  let criacao: string;
  if (formato === "story" || formato === "reels") {
    const m = midias[0]!;
    const c = await graph(base, `${conta}/media`, tk, formato === "reels"
      ? { media_type: "REELS", video_url: m.url, caption: legenda, share_to_feed: "true" }
      : { media_type: "STORIES", ...(m.video ? { video_url: m.url } : { image_url: m.url }) }) as { id: string };
    criacao = c.id;
    await aguardar(criacao);
  } else if (midias.length === 1) {
    const m = midias[0]!;
    const c = await graph(base, `${conta}/media`, tk, m.video ? { media_type: "REELS", video_url: m.url, caption: legenda, share_to_feed: "true" } : { image_url: m.url, caption: legenda }) as { id: string };
    criacao = c.id;
    if (m.video) await aguardar(criacao);
  } else {
    const filhos: string[] = [];
    for (const m of midias.slice(0, 10)) {
      const c = await graph(base, `${conta}/media`, tk, m.video ? { media_type: "VIDEO", video_url: m.url, is_carousel_item: "true" } : { image_url: m.url, is_carousel_item: "true" }) as { id: string };
      if (m.video) await aguardar(c.id);
      filhos.push(c.id);
    }
    const c = await graph(base, `${conta}/media`, tk, { media_type: "CAROUSEL", children: filhos.join(","), caption: legenda }) as { id: string };
    criacao = c.id;
    await aguardar(criacao);
  }
  const pub = await graph(base, `${conta}/media_publish`, tk, { creation_id: criacao }) as { id: string };
  return { id: pub.id };
}

/* ---------------- Facebook (Página) ---------------- */

async function publicarFacebook(token: string, pageId: string, formato: FormatoPost, legenda: string, midias: { url: string; video: boolean }[]): Promise<{ id: string }> {
  const fb = "https://graph.facebook.com";
  if (formato === "story") {
    const m = midias[0]!;
    if (m.video) {
      const ini = await graph(fb, `${pageId}/video_stories`, token, { upload_phase: "start" }) as { video_id: string; upload_url: string };
      const up = await fetch(ini.upload_url, { method: "POST", headers: { Authorization: `OAuth ${token}`, file_url: m.url }, signal: AbortSignal.timeout(120_000) });
      if (!up.ok) throw new Error("Não foi possível enviar o vídeo para o story.");
      const fim = await graph(fb, `${pageId}/video_stories`, token, { video_id: ini.video_id, upload_phase: "finish" }) as { post_id?: string };
      return { id: fim.post_id ?? ini.video_id };
    }
    const foto = await graph(fb, `${pageId}/photos`, token, { url: m.url, published: "false" }) as { id: string };
    const st = await graph(fb, `${pageId}/photo_stories`, token, { photo_id: foto.id }) as { post_id?: string };
    return { id: st.post_id ?? foto.id };
  }
  if (!midias.length) {
    const p = await graph(fb, `${pageId}/feed`, token, { message: legenda }) as { id: string };
    return { id: p.id };
  }
  if (midias[0]!.video) {
    const v = await graph("https://graph-video.facebook.com", `${pageId}/videos`, token, { file_url: midias[0]!.url, description: legenda }) as { id: string };
    return { id: v.id };
  }
  if (midias.length === 1) {
    const f = await graph(fb, `${pageId}/photos`, token, { url: midias[0]!.url, caption: legenda }) as { id: string; post_id?: string };
    return { id: f.post_id ?? f.id };
  }
  // Várias fotos: sobe sem publicar e cria um post com todas.
  const ids: string[] = [];
  for (const m of midias.slice(0, 10)) ids.push(((await graph(fb, `${pageId}/photos`, token, { url: m.url, published: "false" })) as { id: string }).id);
  const params: Record<string, string> = { message: legenda };
  ids.forEach((id, i) => { params[`attached_media[${i}]`] = JSON.stringify({ media_fbid: id }); });
  const p = await graph(fb, `${pageId}/feed`, token, params) as { id: string };
  return { id: p.id };
}

/* ---------------- Orquestração ---------------- */

export interface TarefaStatusWhatsApp { companyId: string; postId: string; legenda: string; midia?: { url: string; tipo: string } ; jids: string[] }

async function registrar(companyId: string, postId: string, res: ResultadoPost[]) {
  await serverMutate(companyId, (dd) => {
    const p = dd.postagens?.find((x) => x.id === postId);
    if (!p) return false;
    p.resultados = [...p.resultados, ...res];
    p.status = situacaoFinal(p);
    p.atualizadoEm = new Date().toISOString();
  });
}

/** Contatos que vão ver o status do WhatsApp (clientes com WhatsApp e conversas de WhatsApp). */
function contatosStatus(d: CompanyData): string[] {
  const set = new Set<string>();
  for (const c of d.conversations) if (c.canal === "whatsapp" && !c.identificador.startsWith("lid:")) set.add(c.identificador.replace(/\D/g, ""));
  for (const c of d.clients) if (c.whatsapp && !c.arquivado) set.add(c.whatsapp.replace(/\D/g, ""));
  return [...set].filter((x) => x.length >= 12).slice(0, 1500).map((x) => `${x}@s.whatsapp.net`);
}

/**
 * Publica uma postagem: Instagram e Facebook na hora (servidor); status do WhatsApp volta como tarefa para o conector.
 * “reservar” evita publicar duas vezes quando dois ciclos rodam juntos.
 */
export async function executarPostagem(companyId: string, postId: string): Promise<void> {
  let alvo: Postagem | undefined;
  await serverMutate(companyId, (dd) => {
    const p = dd.postagens?.find((x) => x.id === postId);
    if (!p || p.status === "publicando" && p.atualizadoEm && Date.now() - new Date(p.atualizadoEm).getTime() < 10 * 60_000) return false;
    if (p.status !== "agendado" && p.status !== "rascunho" && p.status !== "erro" && p.status !== "parcial" && p.status !== "publicando") return false;
    p.status = "publicando"; p.atualizadoEm = new Date().toISOString();
    alvo = JSON.parse(JSON.stringify(p));
  });
  if (!alvo) return;
  const post = alvo;
  const ws = await getWorkspace(companyId);
  if (!ws) return;
  const d = ws.data;
  const feitos = new Set(post.resultados.filter((r) => r.ok).map((r) => `${r.rede}:${r.formato}`));
  const pendentes = post.destinos.filter((x) => !feitos.has(`${x.rede}:${x.formato}`));
  const secrets = await getSecrets(companyId);
  const urls: { url: string; video: boolean; m: MidiaPost }[] = [];
  try { for (const m of post.midias) urls.push({ url: await linkTemporario(m.caminho, 6 * 3600), video: ehVideo(m), m }); }
  catch (e) { await registrar(companyId, postId, pendentes.map((x) => ({ rede: x.rede, formato: x.formato, ok: false, erro: erroAmigavel(e), quando: new Date().toISOString() }))); return; }
  const resultados: ResultadoPost[] = [];
  for (const dest of pendentes) {
    const quando = new Date().toISOString();
    try {
      if (dest.rede === "instagram") {
        const ch = d.channels.find((c) => c.canal === "instagram" && c.estado === "conectado");
        const token = secrets[SECRET.instagram];
        if (!ch?.contaId || !token) throw new Error("Instagram não conectado.");
        const r = await publicarInstagram(token, ch.contaId, dest.formato, post.legenda, urls);
        resultados.push({ rede: "instagram", formato: dest.formato, ok: true, id: r.id, quando });
      } else if (dest.rede === "facebook") {
        const ch = d.channels.find((c) => c.canal === "facebook" && c.estado === "conectado");
        const token = secrets[SECRET.facebook];
        if (!ch?.contaId || !token) throw new Error("Página do Facebook não conectada.");
        const r = await publicarFacebook(token, ch.contaId, dest.formato, post.legenda, urls);
        resultados.push({ rede: "facebook", formato: dest.formato, ok: true, id: r.id, link: `https://facebook.com/${r.id}`, quando });
      } else if (dest.rede === "whatsapp") {
        // O status sai pelo conector QR, que busca as tarefas pendentes a cada ~30 s (tarefasWhatsApp).
        const wa = d.channels.find((c) => c.canal === "whatsapp");
        if (wa?.estado !== "conectado" || wa.contaId !== "qr") throw new Error("WhatsApp por QR Code não conectado.");
      }
    } catch (e) {
      resultados.push({ rede: dest.rede as RedeSocial, formato: dest.formato, ok: false, erro: erroAmigavel(e), quando });
    }
  }
  if (resultados.length) await registrar(companyId, postId, resultados);
}

/** Resultado do status do WhatsApp informado pelo conector. */
export async function registrarStatusWhatsApp(companyId: string, postId: string, ok: boolean, erro?: string) {
  await registrar(companyId, postId, [{ rede: "whatsapp", formato: "status", ok, erro: ok ? undefined : (erro ?? "Falha ao publicar o status.").slice(0, 200), quando: new Date().toISOString() }]);
}

/** Status do WhatsApp pendentes desta empresa: reserva e devolve para o conector publicar. */
export async function tarefasWhatsApp(companyId: string): Promise<TarefaStatusWhatsApp[]> {
  const ws = await getWorkspace(companyId);
  if (!ws) return [];
  const pend = (ws.data.postagens ?? []).filter((p) => p.status === "publicando" && p.destinos.some((x) => x.rede === "whatsapp")
    && !p.resultados.some((r) => r.rede === "whatsapp" && r.ok)
    && (!p.waReservadoEm || Date.now() - new Date(p.waReservadoEm).getTime() > 10 * 60_000));
  const out: TarefaStatusWhatsApp[] = [];
  for (const p of pend.slice(0, 3)) {
    let ok = false;
    await serverMutate(companyId, (dd) => { const x = dd.postagens?.find((y) => y.id === p.id); if (!x || (x.waReservadoEm && Date.now() - new Date(x.waReservadoEm).getTime() <= 10 * 60_000)) return false; x.waReservadoEm = new Date().toISOString(); ok = true; });
    if (!ok) continue;
    const m = p.midias[0];
    out.push({ companyId, postId: p.id, legenda: p.legenda, midia: m ? { url: await linkTemporario(m.caminho, 3600), tipo: m.tipo } : undefined, jids: contatosStatus(ws.data) });
  }
  return out;
}