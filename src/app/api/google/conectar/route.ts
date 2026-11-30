// Inicia o login do Google (Perfil da Empresa) para ler e responder avaliações.
import { NextResponse } from "next/server";
import { UUID_RE } from "@/lib/chat";
import { requireUser } from "@/lib/server/guard";
import { GESTAO, userRole } from "@/lib/server/db";
import { assinarEstado } from "@/lib/server/plataforma";
import { googleConfigurado, urlLoginGoogle } from "@/lib/server/google";

const voltar = (req: Request, erro: string) => NextResponse.redirect(new URL(`/configuracoes?aba=canais&erro=${encodeURIComponent(erro)}`, req.url), 303);

export async function GET(req: Request) {
  const u = new URL(req.url);
  const companyId = u.searchParams.get("companyId") ?? "";
  const auth = await requireUser();
  if (!auth.ok) return NextResponse.redirect(new URL("/entrar", req.url), 303);
  if (!UUID_RE.test(companyId)) return voltar(req, "Empresa inválida.");
  const role = await userRole(companyId);
  if (!role || !GESTAO.includes(role)) return voltar(req, "Conectar o Google exige um cargo de gestão.");
  if (!googleConfigurado()) return voltar(req, "O login do Google ainda não foi configurado no servidor (faltam as credenciais do Google Cloud).");
  return NextResponse.redirect(urlLoginGoogle(`${u.protocol}//${u.host}/api/google/callback`, assinarEstado({ c: companyId, u: auth.userId })), 303);
}
