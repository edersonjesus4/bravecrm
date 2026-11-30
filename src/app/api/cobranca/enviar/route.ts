// Envia uma cobrança pelo WhatsApp conectado (QR) para o número do cliente e registra na conversa.
import { NextResponse } from "next/server";
import { z } from "zod";
import { UUID_RE } from "@/lib/chat";
import { requireUser } from "@/lib/server/guard";
import { getWorkspace, ingest, userRole, waEnqueue } from "@/lib/server/db";
import { normalizarTelefone, telefoneValido } from "@/lib/domain";

const Corpo = z.object({ companyId: z.string().regex(UUID_RE), telefone: z.string().min(10).max(25), nome: z.string().max(120), texto: z.string().trim().min(5).max(4000), chave: z.string().max(80) });

export async function POST(req: Request) {
  const auth = await requireUser();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const b = Corpo.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
  const role = await userRole(b.data.companyId);
  if (!role || role === "Somente leitura") return NextResponse.json({ error: "Seu cargo não permite enviar cobranças." }, { status: 403 });
  if (!telefoneValido(b.data.telefone)) return NextResponse.json({ error: "WhatsApp do cliente inválido. Confira o número na ficha." }, { status: 400 });
  const ws = await getWorkspace(b.data.companyId);
  const wa = ws?.data.channels.find((c) => c.canal === "whatsapp");
  if (wa?.estado !== "conectado" || wa.contaId !== "qr") return NextResponse.json({ error: "Conecte o WhatsApp por QR Code em Configurações › Canais para enviar cobranças." }, { status: 400 });
  const tel = normalizarTelefone(b.data.telefone);
  await waEnqueue(b.data.companyId, tel, b.data.texto);
  await ingest({ companyId: b.data.companyId, canal: "whatsapp", ident: tel, nome: b.data.nome || tel, texto: b.data.texto, externalId: `cobranca:${b.data.chave}:${Date.now()}`, autor: "humano", convPatch: { naoLidas: 0 } }).catch(() => null);
  return NextResponse.json({ ok: true });
}
