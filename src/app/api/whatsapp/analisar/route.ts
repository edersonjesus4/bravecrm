// Conversa com a IA desligada: mesmo assim a IA lê a mensagem para etiquetar o lead (quente/frio),
// registrar interesse no funil e mostrar à equipe o botão de agendar o horário pedido.
import { NextResponse } from "next/server";
import { z } from "zod";
import { getSecrets, getWorkspace, serverTokenOk } from "@/lib/server/db";
import { aplicarInteligencia, analisarConversa, planejarHorario } from "@/lib/server/lead-intel";

export const maxDuration = 60;

export async function POST(req: Request) {
  if (!serverTokenOk(req.headers.get("x-crm-server-token"))) return new NextResponse("Forbidden", { status: 403 });
  const b = z.object({ companyId: z.string().max(40), conversationId: z.string().max(80) }).safeParse(await req.json().catch(() => null));
  if (!b.success) return new NextResponse("Bad request", { status: 400 });
  try {
    const [ws, secrets] = await Promise.all([getWorkspace(b.data.companyId), getSecrets(b.data.companyId)]);
    const conv = ws?.data.conversations.find((c) => c.id === b.data.conversationId);
    if (!ws || !conv) return NextResponse.json({ ok: false });
    const intel = await analisarConversa(ws.data, conv, secrets);
    await aplicarInteligencia(b.data.companyId, conv.id, intel, planejarHorario(ws.data, intel));
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("crm_intel_failed", (e as Error).message.slice(0, 200));
    return NextResponse.json({ ok: false });
  }
}
