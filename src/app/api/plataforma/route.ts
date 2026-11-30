// Configuração única da plataforma com a Meta (só o administrador). Chaves secretas são cifradas aqui no servidor.
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser, supabaseServer } from "@/lib/server/guard";
import { encrypt } from "@/lib/server/crypto";
import { limparCachePlataforma } from "@/lib/server/plataforma";

const Num = z.string().trim().regex(/^\d{6,25}$/, "Use só números (o ID aparece no painel da Meta).");
const Corpo = z.object({
  metaAppId: Num.optional().or(z.literal("")),
  metaAppSecret: z.string().trim().regex(/^[a-f0-9]{24,64}$/i, "A chave secreta tem letras e números (32 caracteres).").optional().or(z.literal("")),
  configWa: Num.optional().or(z.literal("")),
  configPages: Num.optional().or(z.literal("")),
  configIg: Num.optional().or(z.literal("")),
  igAppId: Num.optional().or(z.literal("")),
  igAppSecret: z.string().trim().regex(/^[a-f0-9]{24,64}$/i, "A chave secreta do Instagram tem letras e números (32 caracteres).").optional().or(z.literal("")),
});

async function admin() {
  const auth = await requireUser();
  if (!auth.ok) return { erro: NextResponse.json({ error: auth.error }, { status: auth.status }) };
  const sb = await supabaseServer();
  const { data } = await sb.rpc("crm_is_platform_admin");
  if (!data) return { erro: NextResponse.json({ error: "Acesso restrito ao administrador da plataforma." }, { status: 403 }) };
  return { sb };
}

export async function GET() {
  const a = await admin();
  if ("erro" in a) return a.erro;
  const { data, error } = await a.sb.rpc("crm_platform_status");
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ status: data });
}

export async function POST(req: Request) {
  const a = await admin();
  if ("erro" in a) return a.erro;
  const b = Corpo.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: b.error.issues[0]?.message ?? "Dados inválidos." }, { status: 400 });
  const mapa: [string, string | undefined, boolean][] = [
    ["meta_app_id", b.data.metaAppId, false], ["meta_app_secret", b.data.metaAppSecret, true], ["meta_config_wa", b.data.configWa, false],
    ["meta_config_pages", b.data.configPages, false], ["meta_config_ig", b.data.configIg, false], ["ig_app_id", b.data.igAppId, false], ["ig_app_secret", b.data.igAppSecret, true],
  ];
  for (const [nome, valor, secreto] of mapa) {
    if (!valor) continue; // vazio = manter o que já está salvo
    const { error } = await a.sb.rpc("crm_platform_set", { p_name: nome, p_value: secreto ? encrypt(valor) : valor });
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  }
  limparCachePlataforma();
  return NextResponse.json({ ok: true });
}
