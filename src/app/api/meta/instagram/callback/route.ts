// Volta do login do Instagram: troca o código por token (só no servidor), guarda cifrado e marca o canal como conectado.
import { NextResponse } from "next/server";
import { requireUser, supabaseServer } from "@/lib/server/guard";
import { GESTAO, userRole } from "@/lib/server/db";
import { encrypt } from "@/lib/server/crypto";
import { SECRET } from "@/lib/server/channels";
import { concluirInstagram, concluirPagina, concluirUnificado, lerEstado, plataformaMeta } from "@/lib/server/plataforma";
import type { CompanyData } from "@/lib/types";

export const maxDuration = 60;

const voltar = (req: Request, q: string) => NextResponse.redirect(new URL(`/configuracoes?aba=canais&${q}`, req.url), 303);

export async function GET(req: Request) {
  const u = new URL(req.url);
  if (u.searchParams.get("error")) return voltar(req, `erro=${encodeURIComponent("Conexão cancelada na tela do Instagram.")}`);
  const estado = lerEstado(u.searchParams.get("state") ?? "");
  const code = u.searchParams.get("code") ?? "";
  if (!estado || !code) return voltar(req, `erro=${encodeURIComponent("A autorização expirou. Clique em “Entrar com Instagram” de novo.")}`);
  const auth = await requireUser();
  if (!auth.ok) return NextResponse.redirect(new URL("/entrar", req.url), 303);
  if (auth.userId !== estado.u) return voltar(req, `erro=${encodeURIComponent("Entre com a mesma conta do Brave CRM que iniciou a conexão.")}`);
  const role = await userRole(estado.c);
  if (!role || !GESTAO.includes(role)) return voltar(req, `erro=${encodeURIComponent("Conectar canais exige um cargo de gestão.")}`);
  try {
    const p = await plataformaMeta();
    const redirect = `${u.protocol}//${u.host}/api/meta/instagram/callback`;
    if (estado.k === "facebook") {
      const pg = await concluirPagina(p, code, redirect);
      const sb = await supabaseServer();
      const enc = encrypt(pg.token);
      const { error: e1 } = await sb.rpc("crm_set_secret", { p_company: estado.c, p_name: SECRET.facebook, p_cipher: enc.cipher, p_iv: enc.iv, p_tag: enc.tag, p_last4: pg.token.slice(-4) });
      if (e1) throw new Error(e1.message);
      const rotulo = `Página ${pg.nome}`;
      for (let i = 0; i < 4; i++) {
        const { data: res, error } = await sb.rpc("crm_load", { p_company: estado.c });
        if (error || !res) throw new Error("Não foi possível abrir a empresa.");
        const d = res.data as CompanyData;
        const ch = d.channels.find((c) => c.canal === "facebook");
        if (ch) Object.assign(ch, { estado: "conectado", contaId: pg.contaId, rotulo, conectadoEm: new Date().toISOString() });
        else d.channels.push({ canal: "facebook", estado: "conectado", contaId: pg.contaId, rotulo, iaAutomatica: true, conectadoEm: new Date().toISOString() });
        const payload = { ...d, audit: [{ id: `au_${crypto.randomUUID().slice(0, 12)}`, companyId: estado.c, quando: new Date().toISOString(), autor: "", acao: "Canal conectado", detalhes: rotulo }] };
        const { error: e2 } = await sb.rpc("crm_save", { p_company: estado.c, p_revision: Number(res.revision), p_data: payload });
        if (!e2) return voltar(req, `ok=${encodeURIComponent(`${rotulo} conectada. As mensagens do Messenger chegam nas Conversas.`)}`);
        if (e2.code !== "PT409") throw new Error(e2.message);
      }
      throw new Error("Muitas alterações ao mesmo tempo. Tente de novo.");
    }
    const conta = estado.m === "fb" ? await concluirUnificado(p, code, redirect) : await concluirInstagram(p, code, redirect);
    const igLogin = estado.m !== "fb" || conta.token.startsWith("iglogin:");
    const sb = await supabaseServer();
    const enc = encrypt(conta.token);
    const { error: e1 } = await sb.rpc("crm_set_secret", { p_company: estado.c, p_name: SECRET.instagram, p_cipher: enc.cipher, p_iv: enc.iv, p_tag: enc.tag, p_last4: conta.token.slice(-4) });
    if (e1) throw new Error(e1.message);
    // Marca o canal como conectado (com a sessão de quem conectou e controle de revisão).
    const rotulo = `Instagram @${conta.username || conta.contaId}`;
    for (let i = 0; i < 4; i++) {
      const { data: res, error } = await sb.rpc("crm_load", { p_company: estado.c });
      if (error || !res) throw new Error("Não foi possível abrir a empresa.");
      const d = res.data as CompanyData;
      const ch = d.channels.find((c) => c.canal === "instagram");
      const modo = igLogin && estado.m !== "fb" ? "ig_login" as const : undefined; // só o login direto do Instagram precisa renovar o acesso
      if (ch) Object.assign(ch, { estado: "conectado", contaId: conta.contaId, rotulo, modo, conectadoEm: new Date().toISOString() });
      else d.channels.push({ canal: "instagram", estado: "conectado", contaId: conta.contaId, rotulo, iaAutomatica: true, modo, conectadoEm: new Date().toISOString() });
      const payload = { ...d, audit: [{ id: `au_${crypto.randomUUID().slice(0, 12)}`, companyId: estado.c, quando: new Date().toISOString(), autor: "", acao: "Canal conectado", detalhes: rotulo }] };
      const { error: e2 } = await sb.rpc("crm_save", { p_company: estado.c, p_revision: Number(res.revision), p_data: payload });
      if (!e2) return voltar(req, `ok=${encodeURIComponent(`${rotulo} conectado. As mensagens do Direct já chegam nas Conversas.`)}`);
      if (e2.code !== "PT409") throw new Error(e2.message);
    }
    throw new Error("Muitas alterações ao mesmo tempo. Tente de novo.");
  } catch (e) {
    return voltar(req, `erro=${encodeURIComponent((e as Error).message.slice(0, 200))}`);
  }
}
