// Confere conversas assumidas pela equipe que ficaram mais de 30 min sem resposta e devolve à IA.
// Chamado pelo próprio app aberto (a cada poucos minutos) — complementa o worker do WhatsApp,
// cobrindo empresas que usam só Instagram/Messenger.
import { NextResponse } from "next/server";
import { z } from "zod";
import { UUID_RE } from "@/lib/chat";
import { requireUser, supabaseServer } from "@/lib/server/guard";
import { GESTAO, getSecrets, getWorkspace, userRole } from "@/lib/server/db";
import { encrypt } from "@/lib/server/crypto";
import { SECRET } from "@/lib/server/channels";
import { renovarTokenInstagram } from "@/lib/server/plataforma";
import type { CompanyData } from "@/lib/types";
import { retomarConversas } from "@/lib/server/retomar";

export const maxDuration = 60;

export async function POST(req: Request) {
  const auth = await requireUser();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const b = z.object({ companyId: z.string().regex(UUID_RE) }).safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
  const role = await userRole(b.data.companyId);
  if (!role || role === "Somente leitura") return NextResponse.json({ ok: true, retomadas: 0 });
  const ws = await getWorkspace(b.data.companyId);
  if (!ws) return NextResponse.json({ ok: false }, { status: 404 });
  const retomadas = await retomarConversas(b.data.companyId, ws.data).catch(() => 0);
  if (GESTAO.includes(role)) await renovarInstagram(b.data.companyId, ws.data).catch(() => null);
  return NextResponse.json({ ok: true, retomadas });
}

/** Instagram conectado pelo login do Instagram: renova o token (60 dias) quando passa de 30 dias. */
async function renovarInstagram(companyId: string, d: CompanyData) {
  const ch = d.channels.find((c) => c.canal === "instagram" && c.modo === "ig_login" && c.estado === "conectado");
  if (!ch?.conectadoEm || Date.now() - new Date(ch.conectadoEm).getTime() < 30 * 86_400_000) return;
  const atual = (await getSecrets(companyId))[SECRET.instagram];
  const novo = atual ? await renovarTokenInstagram(atual) : null;
  if (!novo) return;
  const sb = await supabaseServer();
  const enc = encrypt(novo);
  const { error } = await sb.rpc("crm_set_secret", { p_company: companyId, p_name: SECRET.instagram, p_cipher: enc.cipher, p_iv: enc.iv, p_tag: enc.tag, p_last4: novo.slice(-4) });
  if (error) return;
  const { data: res } = await sb.rpc("crm_load", { p_company: companyId });
  if (!res) return;
  const dd = res.data as CompanyData;
  const c = dd.channels.find((x) => x.canal === "instagram");
  if (c) c.conectadoEm = new Date().toISOString();
  await sb.rpc("crm_save", { p_company: companyId, p_revision: Number(res.revision), p_data: { ...dd, audit: [] } });
}
