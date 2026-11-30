// Chamado pelo worker do WhatsApp (QR) quando chega mensagem numa conversa com a IA ligada.
import { NextResponse } from "next/server";
import { z } from "zod";
import { respostaInteligente } from "@/lib/server/ai-reply";
import { claimReply, finishWhatsAppReply, getSecrets, getWorkspace, ingest, serverTokenOk } from "@/lib/server/db";
import { aplicarInteligencia } from "@/lib/server/lead-intel";
import { replyDelay } from "@/lib/knowledge";
import { conversationClient } from "@/lib/chat";

export const maxDuration = 90;

export async function POST(req: Request) {
  if (!serverTokenOk(req.headers.get("x-crm-server-token"))) return new NextResponse("Forbidden", { status: 403 });
  const b = z.object({ companyId: z.string().max(40), conversationId: z.string().max(80), messageId: z.string().max(80) }).safeParse(await req.json().catch(() => null));
  if (!b.success) return new NextResponse("Bad request", { status: 400 });
  const { companyId, conversationId, messageId } = b.data;

  const ws0 = await getWorkspace(companyId);
  const espera = replyDelay(ws0?.data.aiBehavior?.esperaAgruparSeg);
  await new Promise((r) => setTimeout(r, espera * 1000)); // junta mensagens “picadas”

  const ws = await getWorkspace(companyId);
  if (!ws) return NextResponse.json({ ok: false });
  const conv = ws.data.conversations.find((c) => c.id === conversationId);
  const ultima = ws.data.messages.filter((m) => m.conversationId === conversationId && m.autor !== "sistema").at(-1);
  if (!conv?.iaAutomatica || ultima?.id !== messageId) return NextResponse.json({ ok: true, pulado: true });
  // Resposta curta ao lembrete (1/2) ou à pesquisa (0–10): quem responde é a rotina de Recursos, não a IA.
  if (/^\s*(10|[0-9]|sim|ok|confirmo|confirmado)\s*[.!]?\s*$/i.test(ultima?.texto ?? "")) {
    const cli = conversationClient(ws.data.clients, conv);
    const pendente = cli && ws.data.appointments.some((a) => a.clientId === cli.id && ((a.lembrete && !a.lembrete.resposta && Date.now() - new Date(a.lembrete.enviadoEm).getTime() < 72 * 3600_000) || (a.pesquisa && a.pesquisa.nota == null && Date.now() - new Date(a.pesquisa.enviadaEm).getTime() < 5 * 86_400_000)));
    if (pendente) return NextResponse.json({ ok: true, pulado: true, motivo: "resposta de lembrete/pesquisa" });
  }

  let phase = "claim";
  try {
    if (!(await claimReply(companyId, conversationId, messageId))) return NextResponse.json({ ok: true, pulado: true });
    phase = "secrets";
    const secrets = await getSecrets(companyId);
    phase = "generation";
    const { s, intel, plano } = await respostaInteligente(ws.data, conv.id, secrets);
    if (s.simulado) throw new Error("Chave da IA indisponível.");
    phase = "queue";
    await finishWhatsAppReply(companyId, conversationId, messageId, s);
    phase = "intel";
    await aplicarInteligencia(companyId, conversationId, intel, plano).catch((e) => console.error("crm_intel_failed", (e as Error).message));
    return NextResponse.json({ ok: true });
  } catch (e) {
    const error = (e instanceof Error ? e.message : "Falha desconhecida").replace(/nvapi-[\w-]+|AIza[\w-]+|[\w.+-]+@[\w.-]+|\d{10,}/g, "[redacted]").slice(0, 300);
    console.error("crm_ai_reply_failed", { phase, error });
    await ingest({ companyId, canal: "whatsapp", ident: conv.identificador, autor: "sistema", texto: "A IA não conseguiu responder. Atendimento encaminhado à equipe para resposta manual.", convPatch: { iaAutomatica: false, status: "aguardando" } }).catch(() => null);
    return NextResponse.json({ ok: false });
  }
}
