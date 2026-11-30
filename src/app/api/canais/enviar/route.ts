import { UUID_RE } from "@/lib/chat";
// Resposta do atendente pelo CRM → sai pelo canal oficial do cliente.
import { NextResponse } from "next/server";
import { z } from "zod";
import { getSecrets, getWorkspace, ingest, sendChatAttachment, userRole, waEnqueue } from "@/lib/server/db";
import { requireUser, supabaseServer } from "@/lib/server/guard";
import { SECRET, foraDaJanela, sendText } from "@/lib/server/channels";
import { CHAT_BUCKET, CHAT_FILE_LIMIT } from "@/lib/chat";

const Body = z.object({ companyId: z.string().regex(UUID_RE), conversationId: z.string().min(1).max(80), texto: z.string().trim().max(4000), autor: z.enum(["humano", "ia"]).default("humano"), requestId: z.string().regex(UUID_RE).optional(), anexo: z.object({ caminho: z.string().max(400), nome: z.string().min(1).max(250), tipo: z.string().max(150), tamanho: z.number().min(0).max(CHAT_FILE_LIMIT) }).optional() }).refine((body) => body.texto.length > 0 || !!(body.anexo && body.requestId));

export async function POST(req: Request) {
  const auth = await requireUser();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const b = Body.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Mensagem inválida." }, { status: 400 });
  const role = await userRole(b.data.companyId);
  if (!role || role === "Somente leitura") return NextResponse.json({ error: "Seu cargo não permite responder." }, { status: 403 });
  const ws = await getWorkspace(b.data.companyId);
  const conv = ws?.data.conversations.find((c) => c.id === b.data.conversationId);
  if (!ws || !conv) return NextResponse.json({ error: "Conversa não encontrada." }, { status: 404 });
  const canal = ws.data.channels.find((c) => c.canal === conv.canal);
  if (b.data.anexo && b.data.requestId) {
    if (conv.canal !== "whatsapp" || canal?.estado !== "conectado" || canal.contaId !== "qr") return NextResponse.json({ error: "Conecte o WhatsApp por QR Code para enviar arquivos nesta conversa." }, { status: 400 });
    const expected = `${b.data.companyId}/${conv.id}/${b.data.requestId}/`;
    if (!b.data.anexo.caminho.startsWith(expected) || b.data.anexo.caminho.includes("..")) return NextResponse.json({ error: "Anexo inválido." }, { status: 400 });
    const sb = await supabaseServer();
    const { error } = await sb.storage.from(CHAT_BUCKET).createSignedUrl(b.data.anexo.caminho, 60);
    if (error) return NextResponse.json({ error: "Arquivo indisponível. Anexe novamente." }, { status: 400 });
    try {
      await sendChatAttachment(b.data.companyId, conv.id, b.data.requestId, b.data.texto, b.data.anexo, auth.userId);
      return NextResponse.json({ ok: true, enviado: true });
    } catch { return NextResponse.json({ error: "Não foi possível colocar o anexo na fila de envio. Tente novamente." }, { status: 502 }); }
  }
  let externalId: string | undefined;
  let enviado = false;
  if (conv.canal === "whatsapp" && canal?.estado === "conectado" && canal.contaId === "qr") {
    // WhatsApp por QR Code: vai para a fila e o worker envia em segundos.
    await waEnqueue(b.data.companyId, conv.identificador, b.data.texto);
    enviado = true;
  } else if (canal?.estado === "conectado" && canal.contaId) {
    const ultimaDoCliente = [...ws.data.messages].reverse().find((m) => m.conversationId === conv.id && m.autor === "cliente")?.criadoEm;
    const janela = foraDaJanela(conv.canal, ultimaDoCliente);
    if (janela) return NextResponse.json({ error: janela }, { status: 400 });
    const secrets = await getSecrets(b.data.companyId);
    const token = secrets[SECRET[conv.canal]];
    if (!token) return NextResponse.json({ error: "Canal sem token. Reconecte em Configurações → Canais." }, { status: 400 });
    try { externalId = await sendText(conv.canal, canal.contaId, token, conv.identificador, b.data.texto); enviado = true; }
    catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 502 }); }
  }
  // Quem responde é uma pessoa: a IA pausa nesta conversa.
  await ingest({
    companyId: b.data.companyId, canal: conv.canal, ident: conv.identificador, texto: b.data.texto, externalId, autor: b.data.autor,
    convPatch: b.data.autor === "humano" ? { status: "humano", iaAutomatica: false, naoLidas: 0, responsavelId: conv.responsavelId ?? auth.userId } : { naoLidas: 0 },
  });
  return NextResponse.json({ ok: true, enviado });
}
