import "server-only";
// Avaliações do Google pela API oficial do Perfil da Empresa (Google Business Profile).
// Precisa de GOOGLE_CLIENT_ID e GOOGLE_CLIENT_SECRET (projeto no Google Cloud com a API liberada).
import { getSecrets } from "./db";

export const SECRET_GOOGLE = "google_refresh";
export const ESCOPO_GOOGLE = "https://www.googleapis.com/auth/business.manage";
const clean = (v?: string) => (v ?? "").replace(/[^\x21-\x7E]/g, "");
export const googleConfigurado = () => Boolean(clean(process.env.GOOGLE_CLIENT_ID) && clean(process.env.GOOGLE_CLIENT_SECRET));

export function urlLoginGoogle(redirect: string, state: string): string {
  const u = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  u.search = new URLSearchParams({ client_id: clean(process.env.GOOGLE_CLIENT_ID), redirect_uri: redirect, response_type: "code", scope: ESCOPO_GOOGLE, access_type: "offline", prompt: "consent", include_granted_scopes: "true", state }).toString();
  return u.toString();
}

async function token(params: Record<string, string>): Promise<{ access_token: string; refresh_token?: string }> {
  const r = await fetch("https://oauth2.googleapis.com/token", { method: "POST", body: new URLSearchParams({ client_id: clean(process.env.GOOGLE_CLIENT_ID), client_secret: clean(process.env.GOOGLE_CLIENT_SECRET), ...params }), cache: "no-store" });
  const j = await r.json().catch(() => ({})) as { access_token?: string; refresh_token?: string; error_description?: string; error?: string };
  if (!r.ok || !j.access_token) throw new Error(j.error_description || j.error || "O Google recusou a autorização.");
  return j as { access_token: string; refresh_token?: string };
}

export const trocarCodigo = (code: string, redirect: string) => token({ code, redirect_uri: redirect, grant_type: "authorization_code" });

export async function acessoGoogle(companyId: string): Promise<string> {
  const rt = (await getSecrets(companyId))[SECRET_GOOGLE];
  if (!rt) throw new Error("Google não conectado.");
  return (await token({ refresh_token: rt, grant_type: "refresh_token" })).access_token;
}

async function api<T>(url: string, at: string, init: RequestInit = {}): Promise<T> {
  const r = await fetch(url, { ...init, headers: { Authorization: `Bearer ${at}`, "Content-Type": "application/json" }, cache: "no-store", signal: AbortSignal.timeout(25_000) });
  const j = await r.json().catch(() => ({})) as { error?: { message?: string; status?: string } };
  if (!r.ok || j.error) {
    const m = j.error?.message || `O Google respondeu ${r.status}`;
    if (r.status === 403 || /has not been used|disabled|PERMISSION_DENIED/i.test(m)) throw new Error("O Google ainda não liberou a API do Perfil da Empresa para este projeto (ou a conta não administra o perfil).");
    if (r.status === 429) throw new Error("O Google limitou as consultas. Aguarde alguns minutos.");
    throw new Error(m.slice(0, 200));
  }
  return j as T;
}

export async function listarLocais(at: string): Promise<{ id: string; nome: string }[]> {
  const contas = await api<{ accounts?: { name: string }[] }>("https://mybusinessaccountmanagement.googleapis.com/v1/accounts", at);
  const out: { id: string; nome: string }[] = [];
  for (const c of contas.accounts ?? []) {
    const l = await api<{ locations?: { name: string; title?: string }[] }>(`https://mybusinessbusinessinformation.googleapis.com/v1/${c.name}/locations?readMask=name,title&pageSize=100`, at).catch(() => ({ locations: [] }));
    for (const x of l.locations ?? []) out.push({ id: `${c.name}/${x.name}`, nome: x.title || x.name });
  }
  return out;
}

export interface Avaliacao { id: string; autor: string; foto?: string; nota: number; texto: string; quando: string; resposta?: string; respondidaEm?: string }
const NOTAS: Record<string, number> = { ONE: 1, TWO: 2, THREE: 3, FOUR: 4, FIVE: 5 };

export async function listarAvaliacoes(at: string, local: string): Promise<{ media: number; total: number; avaliacoes: Avaliacao[] }> {
  const j = await api<{ reviews?: { reviewId: string; reviewer?: { displayName?: string; profilePhotoUrl?: string }; starRating?: string; comment?: string; createTime: string; reviewReply?: { comment: string; updateTime: string } }[]; averageRating?: number; totalReviewCount?: number }>(`https://mybusiness.googleapis.com/v4/${local}/reviews?pageSize=50&orderBy=updateTime%20desc`, at);
  return {
    media: j.averageRating ?? 0, total: j.totalReviewCount ?? 0,
    avaliacoes: (j.reviews ?? []).map((r) => ({ id: r.reviewId, autor: r.reviewer?.displayName || "Cliente do Google", foto: r.reviewer?.profilePhotoUrl, nota: NOTAS[r.starRating ?? ""] ?? 0, texto: (r.comment ?? "").replace(/\(Translated by Google\)[\s\S]*$/, "").trim(), quando: r.createTime, resposta: r.reviewReply?.comment, respondidaEm: r.reviewReply?.updateTime })),
  };
}

export async function responderAvaliacao(at: string, local: string, reviewId: string, texto: string) {
  await api(`https://mybusiness.googleapis.com/v4/${local}/reviews/${encodeURIComponent(reviewId)}/reply`, at, { method: "PUT", body: JSON.stringify({ comment: texto }) });
}
