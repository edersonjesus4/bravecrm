// Estatísticas do Instagram e da Página do Facebook (alcance, interações, últimas postagens).
import { NextResponse } from "next/server";
import { UUID_RE } from "@/lib/chat";
import { requireUser } from "@/lib/server/guard";
import { userRole } from "@/lib/server/db";
import { insightsDaEmpresa } from "@/lib/server/insights";

export const maxDuration = 60;

export async function GET(req: Request) {
  const auth = await requireUser();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const u = new URL(req.url);
  const companyId = u.searchParams.get("companyId") ?? "";
  const dias = Math.min(90, Math.max(7, Number(u.searchParams.get("dias")) || 28));
  if (!UUID_RE.test(companyId)) return NextResponse.json({ error: "Empresa inválida." }, { status: 400 });
  if (!(await userRole(companyId))) return NextResponse.json({ error: "Sem acesso." }, { status: 403 });
  const r = await insightsDaEmpresa(companyId, dias);
  return NextResponse.json(r, { headers: { "Cache-Control": "private, max-age=300" } });
}
