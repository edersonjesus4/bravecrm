import { NextResponse } from "next/server";
import { z } from "zod";
import { replyFor } from "@/lib/server/ai-reply";
import { getSecrets, getWorkspace, userRole } from "@/lib/server/db";
import { requireUser, supabaseConfigured } from "@/lib/server/guard";
import { SuggestInput, suggestReply } from "@/lib/server/nvidia";

export const maxDuration = 60;

const Remote = z.object({ companyId: z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i), conversationId: z.string().max(80) });

export async function POST(req: Request) {
  const auth = await requireUser();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const json = await req.json().catch(() => null);
  try {
    // Produção: o servidor monta o contexto com os dados reais da empresa e a chave dela.
    const r = Remote.safeParse(json);
    if (supabaseConfigured() && r.success) {
      if (!(await userRole(r.data.companyId))) return NextResponse.json({ error: "Acesso indisponível." }, { status: 403 });
      const [ws, secrets] = await Promise.all([getWorkspace(r.data.companyId), getSecrets(r.data.companyId)]);
      if (!ws) return NextResponse.json({ error: "Empresa não encontrada." }, { status: 404 });
      return NextResponse.json(await replyFor(ws.data, r.data.conversationId, secrets));
    }
    const body = SuggestInput.safeParse(json);
    if (!body.success) return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
    return NextResponse.json(await suggestReply(body.data));
  } catch (e) {
    // Falha do provedor nunca derruba o atendimento: o atendente segue manualmente.
    return NextResponse.json({ error: (e as Error).message, transferir: true }, { status: 502 });
  }
}
