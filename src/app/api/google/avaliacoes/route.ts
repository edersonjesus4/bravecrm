// Avaliações do Google: listar (GET), responder (POST), escolher o perfil (PATCH) e desconectar (DELETE).
import { NextResponse } from "next/server";
import { z } from "zod";
import { UUID_RE } from "@/lib/chat";
import { requireUser, supabaseServer } from "@/lib/server/guard";
import { GESTAO, getWorkspace, serverMutate, userRole } from "@/lib/server/db";
import { acessoGoogle, listarAvaliacoes, listarLocais, responderAvaliacao, SECRET_GOOGLE } from "@/lib/server/google";

export const maxDuration = 60;
const erro = (m: string, s = 400) => NextResponse.json({ error: m }, { status: s });

async function acesso(companyId: string, gestao = false) {
  const auth = await requireUser();
  if (!auth.ok) return { e: erro(auth.error, auth.status) };
  if (!UUID_RE.test(companyId)) return { e: erro("Empresa inválida.") };
  const role = await userRole(companyId);
  if (!role) return { e: erro("Sem acesso.", 403) };
  if (gestao && !GESTAO.includes(role)) return { e: erro("Exige cargo de gestão.", 403) };
  if (role === "Somente leitura") return { e: erro("Seu cargo não permite.", 403), leitura: true };
  return { e: null };
}

export async function GET(req: Request) {
  const companyId = new URL(req.url).searchParams.get("companyId") ?? "";
  const a = await acesso(companyId);
  if (a.e && !a.leitura) return a.e;
  const ws = await getWorkspace(companyId);
  const g = ws?.data.google;
  if (!g?.conectado) return NextResponse.json({ conectado: false });
  try {
    const at = await acessoGoogle(companyId);
    if (!g.local) return NextResponse.json({ conectado: true, locais: g.locais?.length ? g.locais : await listarLocais(at) });
    return NextResponse.json({ conectado: true, local: g.local, localNome: g.localNome, ...(await listarAvaliacoes(at, g.local)) }, { headers: { "Cache-Control": "private, max-age=120" } });
  } catch (e) { return NextResponse.json({ conectado: true, local: g.local, erro: (e as Error).message }); }
}

const Resp = z.object({ companyId: z.string().regex(UUID_RE), reviewId: z.string().min(1).max(300), texto: z.string().trim().min(2).max(4000) });
export async function POST(req: Request) {
  const b = Resp.safeParse(await req.json().catch(() => null));
  if (!b.success) return erro("Escreva a resposta.");
  const a = await acesso(b.data.companyId);
  if (a.e) return a.e;
  const g = (await getWorkspace(b.data.companyId))?.data.google;
  if (!g?.local) return erro("Escolha o perfil do Google primeiro.");
  try { await responderAvaliacao(await acessoGoogle(b.data.companyId), g.local, b.data.reviewId, b.data.texto); }
  catch (e) { return erro((e as Error).message, 502); }
  return NextResponse.json({ ok: true });
}

const Local = z.object({ companyId: z.string().regex(UUID_RE), local: z.string().min(3).max(300), nome: z.string().max(200) });
export async function PATCH(req: Request) {
  const b = Local.safeParse(await req.json().catch(() => null));
  if (!b.success) return erro("Dados inválidos.");
  const a = await acesso(b.data.companyId, true);
  if (a.e) return a.e;
  await serverMutate(b.data.companyId, (d) => { if (!d.google) return false; d.google.local = b.data.local; d.google.localNome = b.data.nome; });
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const companyId = new URL(req.url).searchParams.get("companyId") ?? "";
  const a = await acesso(companyId, true);
  if (a.e) return a.e;
  const sb = await supabaseServer();
  await sb.rpc("crm_set_secret", { p_company: companyId, p_name: SECRET_GOOGLE, p_cipher: null, p_iv: null, p_tag: null, p_last4: null });
  await serverMutate(companyId, (d) => { d.google = { conectado: false }; });
  return NextResponse.json({ ok: true });
}
