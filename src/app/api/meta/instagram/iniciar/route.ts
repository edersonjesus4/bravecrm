// Botão "Entrar com Instagram": leva para a tela oficial do Instagram (login + autorizar).
import { NextResponse } from "next/server";
import { UUID_RE } from "@/lib/chat";
import { requireUser } from "@/lib/server/guard";
import { GESTAO, userRole } from "@/lib/server/db";
import { assinarEstado, plataformaMeta, unificadoPronto, urlLoginInstagram, urlLoginUnificado } from "@/lib/server/plataforma";

const voltar = (req: Request, msg: string) => NextResponse.redirect(new URL(`/configuracoes?aba=canais&erro=${encodeURIComponent(msg)}`, req.url), 303);

export async function GET(req: Request) {
  const u = new URL(req.url);
  const companyId = u.searchParams.get("companyId") ?? "";
  const auth = await requireUser();
  if (!auth.ok) return NextResponse.redirect(new URL("/entrar", req.url), 303);
  if (!UUID_RE.test(companyId)) return voltar(req, "Empresa inválida.");
  const role = await userRole(companyId);
  if (!role || !GESTAO.includes(role)) return voltar(req, "Conectar canais exige um cargo de gestão.");
  const p = await plataformaMeta();
  const redirect = `${u.protocol}//${u.host}/api/meta/instagram/callback`;
  // Facebook (Messenger): mesma janela da Meta, conecta a Página.
  if (u.searchParams.get("canal") === "facebook") {
    if (!unificadoPronto(p)) return voltar(req, "A conexão com o Facebook ainda está sendo ativada pela equipe Brave.");
    return NextResponse.redirect(urlLoginUnificado(p, redirect, assinarEstado({ c: companyId, u: auth.userId, m: "fb", k: "facebook" })), 302);
  }
  // Apps novos da Meta: login unificado (janela da Meta). Apps antigos: login direto do Instagram.
  if (unificadoPronto(p)) return NextResponse.redirect(urlLoginUnificado(p, redirect, assinarEstado({ c: companyId, u: auth.userId, m: "fb" })), 302);
  if (/^\d+$/.test(p.igAppId) && p.igAppSecret.length > 10) return NextResponse.redirect(urlLoginInstagram(p, redirect, assinarEstado({ c: companyId, u: auth.userId, m: "ig" })), 302);
  return voltar(req, "A conexão com o Instagram ainda está sendo ativada pela equipe Brave.");
}
