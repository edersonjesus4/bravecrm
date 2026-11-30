// WhatsApp por QR Code: pedir conexão, acompanhar o QR e desconectar.
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser, supabaseServer } from "@/lib/server/guard";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(req: Request) {
  const auth = await requireUser();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const companyId = new URL(req.url).searchParams.get("companyId") ?? "";
  if (!UUID.test(companyId)) return NextResponse.json({ error: "Empresa inválida." }, { status: 400 });
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("crm_wa_status", { p_company: companyId });
  if (error) return NextResponse.json({ error: error.message }, { status: 403 });
  return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: Request) {
  const auth = await requireUser();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const b = z.object({ companyId: z.string().regex(UUID), acao: z.enum(["conectar", "desconectar"]) }).safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
  const sb = await supabaseServer();
  const { error } = await sb.rpc("crm_wa_request", { p_company: b.data.companyId, p_desejado: b.data.acao === "conectar" ? "ligado" : "desligado" });
  if (error) return NextResponse.json({ error: error.message }, { status: 403 });
  return NextResponse.json({ ok: true });
}
