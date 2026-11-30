import "server-only";
// Versão leve: lê e grava os dados da empresa no servidor com a sessão do próprio usuário
// (mesmas regras de cargo e revisão da versão completa), para páginas que funcionam sem JavaScript.
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { supabaseServer } from "./guard";
import { FUSO_PADRAO, partesNoFuso } from "../agenda-rules";
import type { CompanyData } from "../types";

export interface Contexto {
  userId: string; email: string; companyId: string; cargo: string; revision: number; data: CompanyData;
  empresas: { id: string; nome: string; cargo: string }[]; fuso: string;
}

export async function contexto(): Promise<Contexto> {
  const sb = await supabaseServer();
  const { data: u } = await sb.auth.getUser();
  if (!u.user) redirect("/leve/entrar");
  const { data: st } = await sb.rpc("crm_trial_status");
  if ((st as { expired?: boolean } | null)?.expired) redirect("/leve/entrar?aviso=teste");
  const { data: lista } = await sb.rpc("crm_list_companies");
  const empresas = (lista ?? []) as { id: string; nome: string; cargo: string }[];
  if (!empresas.length) redirect("/leve/entrar?aviso=sem-empresa");
  const salvo = (await cookies()).get("bravecrm-leve-empresa")?.value;
  const escolhida = empresas.find((e) => e.id === salvo) ?? empresas[0]!;
  const { data: res, error } = await sb.rpc("crm_load", { p_company: escolhida.id });
  if (error || !res) redirect("/leve/entrar?aviso=erro");
  const data = res.data as CompanyData;
  return { userId: u.user.id, email: u.user.email ?? "", companyId: escolhida.id, cargo: escolhida.cargo, revision: Number(res.revision), data, empresas, fuso: data.company.fuso || FUSO_PADRAO };
}

/** Grava uma alteração (recarrega e reaplica se outra pessoa salvou antes). */
export async function alterar(fn: (d: CompanyData, ctx: Contexto) => void, auditoria?: { acao: string; detalhes: string }) {
  const sb = await supabaseServer();
  for (let i = 0; i < 4; i++) {
    const ctx = await contexto();
    if (ctx.cargo === "Somente leitura") throw new Error("Seu cargo permite apenas consultar.");
    const d = structuredClone(ctx.data);
    fn(d, ctx);
    const payload = { ...d, audit: auditoria ? [{ id: `au_${crypto.randomUUID().slice(0, 12)}`, companyId: ctx.companyId, quando: new Date().toISOString(), autor: "", acao: auditoria.acao, detalhes: auditoria.detalhes }] : [] };
    const { error } = await sb.rpc("crm_save", { p_company: ctx.companyId, p_revision: ctx.revision, p_data: payload });
    if (!error) return;
    if (error.code !== "PT409") throw new Error(error.message);
  }
  throw new Error("Muitas alterações ao mesmo tempo. Tente de novo.");
}

/* Datas sempre no fuso da empresa (o servidor roda em UTC). */
const pad = (n: number) => String(n).padStart(2, "0");
export const horaF = (iso: string, fuso: string) => { const p = partesNoFuso(new Date(iso), fuso); return `${pad(p.hora)}:${pad(p.min)}`; };
export const diaF = (iso: string, fuso: string) => { const p = partesNoFuso(new Date(iso), fuso); return `${pad(p.dia)}/${pad(p.mes)}`; };
export const diaIsoF = (iso: string, fuso: string) => { const p = partesNoFuso(new Date(iso), fuso); return `${p.ano}-${pad(p.mes)}-${pad(p.dia)}`; };
export const brlF = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
export const telF = (n?: string) => { const d = (n ?? "").replace(/\D/g, "").replace(/^55/, ""); return d.length >= 10 ? `(${d.slice(0, 2)}) ${d.slice(2, -4)}-${d.slice(-4)}` : n ?? ""; };
