// Chamado pelo conector (sempre ligado) a cada ~30 s: publica os posts agendados vencidos e
// devolve os status do WhatsApp para o conector publicar.
import { NextResponse } from "next/server";
import { empresasComPostagensVencidas, getWorkspace, serverTokenOk } from "@/lib/server/db";
import { executarPostagem, tarefasWhatsApp, type TarefaStatusWhatsApp } from "@/lib/server/social";

export const maxDuration = 300;

export async function POST(req: Request) {
  if (!serverTokenOk(req.headers.get("x-crm-server-token"))) return new NextResponse("Forbidden", { status: 403 });
  const empresas = await empresasComPostagensVencidas();
  const whatsapp: TarefaStatusWhatsApp[] = [];
  for (const companyId of empresas.slice(0, 20)) {
    const ws = await getWorkspace(companyId).catch(() => null);
    const agora = Date.now();
    for (const p of (ws?.data.postagens ?? []).filter((x) => x.status === "agendado" && x.agendadoPara && new Date(x.agendadoPara).getTime() <= agora).slice(0, 5)) {
      await executarPostagem(companyId, p.id).catch((e) => console.error("crm_social_post_failed", (e as Error).message.slice(0, 200)));
    }
    whatsapp.push(...(await tarefasWhatsApp(companyId).catch(() => [])));
  }
  return NextResponse.json({ ok: true, whatsapp });
}
