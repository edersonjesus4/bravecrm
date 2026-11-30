// Volta do login do Google: guarda o acesso cifrado (só no servidor) e lista os perfis da empresa.
import { NextResponse } from "next/server";
import { requireUser, supabaseServer } from "@/lib/server/guard";
import { GESTAO, serverMutate, userRole } from "@/lib/server/db";
import { encrypt } from "@/lib/server/crypto";
import { lerEstado } from "@/lib/server/plataforma";
import { listarLocais, SECRET_GOOGLE, trocarCodigo } from "@/lib/server/google";

export const maxDuration = 60;
const voltar = (req: Request, q: string) => NextResponse.redirect(new URL(`/configuracoes?aba=canais&${q}`, req.url), 303);

export async function GET(req: Request) {
  const u = new URL(req.url);
  if (u.searchParams.get("error")) return voltar(req, `erro=${encodeURIComponent("Conexão cancelada na tela do Google.")}`);
  const estado = lerEstado(u.searchParams.get("state") ?? "");
  const code = u.searchParams.get("code") ?? "";
  if (!estado || !code) return voltar(req, `erro=${encodeURIComponent("A autorização expirou. Clique em “Conectar Google” de novo.")}`);
  const auth = await requireUser();
  if (!auth.ok) return NextResponse.redirect(new URL("/entrar", req.url), 303);
  if (auth.userId !== estado.u) return voltar(req, `erro=${encodeURIComponent("Entre com a mesma conta do Brave CRM que iniciou a conexão.")}`);
  const role = await userRole(estado.c);
  if (!role || !GESTAO.includes(role)) return voltar(req, `erro=${encodeURIComponent("Conectar o Google exige um cargo de gestão.")}`);
  try {
    const t = await trocarCodigo(code, `${u.protocol}//${u.host}/api/google/callback`);
    if (!t.refresh_token) throw new Error("O Google não devolveu o acesso permanente. Remova o Brave em myaccount.google.com › Segurança › Apps e conecte de novo.");
    const enc = encrypt(t.refresh_token);
    const sb = await supabaseServer();
    const { error } = await sb.rpc("crm_set_secret", { p_company: estado.c, p_name: SECRET_GOOGLE, p_cipher: enc.cipher, p_iv: enc.iv, p_tag: enc.tag, p_last4: t.refresh_token.slice(-4) });
    if (error) throw new Error(error.message);
    let locais: { id: string; nome: string }[] = [];
    let aviso: string | undefined;
    try { locais = await listarLocais(t.access_token); } catch (e) { aviso = (e as Error).message; }
    await serverMutate(estado.c, (d) => { d.google = { conectado: true, locais, local: locais.length === 1 ? locais[0]!.id : d.google?.local, localNome: locais.length === 1 ? locais[0]!.nome : d.google?.localNome, aviso, conectadoEm: new Date().toISOString() }; });
    return voltar(req, `ok=${encodeURIComponent(aviso ? "Google conectado, mas: " + aviso : "Google conectado. Suas avaliações aparecem em Redes e avaliações.")}`);
  } catch (e) {
    return voltar(req, `erro=${encodeURIComponent((e as Error).message.slice(0, 200))}`);
  }
}
