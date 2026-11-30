// Contas de teste (somente o administrador da plataforma). A checagem de permissão acontece no banco
// (crm_trial_*), usando a sessão de quem chamou — nenhuma chave de serviço é usada.
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser, supabaseServer } from "@/lib/server/guard";
import { criarNegocioTeste } from "@/lib/demo/trial-seed";

const Criar = z.object({
  nome: z.string().trim().min(2).max(80),
  email: z.string().trim().toLowerCase().email().max(120),
  senha: z.string().min(8).max(72),
  minutos: z.number().int().min(10).max(1440).default(60),
  negocio: z.string().trim().max(80).optional(),
});
const Gerir = z.object({ userId: z.string().regex(/^[0-9a-f-]{36}$/i), acao: z.enum(["encerrar", "prorrogar", "excluir"]), minutos: z.number().int().min(10).max(1440).default(60) });

const msg = (m?: string) => (m && /[À-ú]|Somente|Acesso|Já existe|E-mail|senha|Duração|Limite|Informe/i.test(m) ? m : "Não foi possível concluir. Tente novamente.");

export async function GET() {
  const auth = await requireUser();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("crm_trial_list");
  if (error) return NextResponse.json({ error: msg(error.message) }, { status: 403 });
  return NextResponse.json({ contas: data });
}

export async function POST(req: Request) {
  const auth = await requireUser();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const b = Criar.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Confira nome, e-mail e senha (mínimo 8 caracteres)." }, { status: 400 });
  const sb = await supabaseServer();
  const { data: st } = await sb.rpc("crm_trial_status");
  if (!(st as { admin?: boolean } | null)?.admin) return NextResponse.json({ error: "Somente o administrador da plataforma cria contas de teste." }, { status: 403 });
  const companyId = crypto.randomUUID();
  // O id real da conta só existe depois de criada: usamos um marcador e o banco grava o dono definitivo.
  const marcador = "00000000-0000-4000-8000-000000000000";
  const dados = criarNegocioTeste(companyId, { id: marcador, nome: b.data.nome, email: b.data.email }, b.data.negocio || undefined);
  const { data: userId, error } = await sb.rpc("crm_trial_create", { p_company: companyId, p_nome: b.data.nome, p_email: b.data.email, p_senha: b.data.senha, p_minutos: b.data.minutos, p_data: dados });
  if (error) return NextResponse.json({ error: msg(error.message) }, { status: 400 });
  return NextResponse.json({ ok: true, userId });
}

export async function PATCH(req: Request) {
  const auth = await requireUser();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const b = Gerir.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Pedido inválido." }, { status: 400 });
  const sb = await supabaseServer();
  const { error } = await sb.rpc("crm_trial_manage", { p_user: b.data.userId, p_acao: b.data.acao, p_minutos: b.data.minutos });
  if (error) return NextResponse.json({ error: msg(error.message) }, { status: 400 });
  return NextResponse.json({ ok: true });
}
