// Conectar e testar canais oficiais. Tokens são cifrados e nunca voltam ao navegador.
import { NextResponse } from "next/server";
import { z } from "zod";
import { encrypt, webhookVerifyToken } from "@/lib/server/crypto";
import { GESTAO, getSecrets, userRole } from "@/lib/server/db";
import { requireUser, supabaseServer } from "@/lib/server/guard";
import { SECRET, testChannel } from "@/lib/server/channels";

const Canal = z.enum(["whatsapp", "instagram", "facebook", "tiktok"]);

function base(req: Request) {
  const u = new URL(req.url);
  return `${u.protocol}//${u.host}`;
}

/** Informações para configurar o webhook na Meta + quais segredos já existem. */
export async function GET(req: Request) {
  const auth = await requireUser();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const companyId = new URL(req.url).searchParams.get("companyId") ?? "";
  const role = await userRole(companyId);
  if (!role || !GESTAO.includes(role)) return NextResponse.json({ error: "Exige cargo de gestão." }, { status: 403 });
  const sb = await supabaseServer();
  const { data: status } = await sb.rpc("crm_secret_status", { p_company: companyId });
  return NextResponse.json({
    verifyToken: webhookVerifyToken(companyId),
    webhooks: Object.fromEntries(["whatsapp", "instagram", "facebook", "tiktok"].map((c) => [c, `${base(req)}/api/webhooks/${c}?c=${companyId}`])),
    segredos: status ?? {},
  });
}

const Body = z.object({
  companyId: z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i),
  canal: Canal,
  contaId: z.string().trim().max(80),
  token: z.string().trim().max(1000).optional(),
  appSecret: z.string().trim().max(200).optional(),
  desconectar: z.boolean().optional(),
});

export async function POST(req: Request) {
  const auth = await requireUser();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const b = Body.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
  const { companyId, canal, contaId, token, appSecret, desconectar } = b.data;
  const role = await userRole(companyId);
  if (!role || !GESTAO.includes(role)) return NextResponse.json({ error: "Conectar canais exige um cargo de gestão." }, { status: 403 });
  const sb = await supabaseServer();
  const save = async (name: string, value: string | null) => {
    const enc = value ? encrypt(value) : null;
    const { error } = await sb.rpc("crm_set_secret", { p_company: companyId, p_name: name, p_cipher: enc?.cipher ?? null, p_iv: enc?.iv ?? null, p_tag: enc?.tag ?? null, p_last4: value?.slice(-4) ?? null });
    if (error) throw new Error(error.message);
  };
  try {
    if (desconectar) { await save(SECRET[canal], null); return NextResponse.json({ ok: true, estado: "desconectado" }); }
    const atual = await getSecrets(companyId);
    const tok = token || atual[SECRET[canal]];
    let rotulo: string;
    try { rotulo = await testChannel(canal, contaId, tok ?? ""); }
    catch (e) { return NextResponse.json({ ok: false, estado: "falha_autenticacao", error: (e as Error).message }, { status: 400 }); }
    if (token) await save(SECRET[canal], token);
    if (appSecret) await save(SECRET.appSecret, appSecret);
    const temAppSecret = Boolean(appSecret || atual[SECRET.appSecret]);
    return NextResponse.json({ ok: true, estado: "conectado", rotulo, temAppSecret });
  } catch (e) {
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 500 });
  }
}
