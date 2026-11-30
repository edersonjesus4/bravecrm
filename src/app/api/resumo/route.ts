// Resumo diário: prévia do texto e envio de teste agora (cargo de gestão).
import { NextResponse } from "next/server";
import { z } from "zod";
import { UUID_RE } from "@/lib/chat";
import { requireUser } from "@/lib/server/guard";
import { GESTAO, getWorkspace, userRole, waEnqueue } from "@/lib/server/db";
import { destinosResumo, montarResumo } from "@/lib/resumo-diario";

const Corpo = z.object({ companyId: z.string().regex(UUID_RE), acao: z.enum(["previa", "enviar"]) });

export async function POST(req: Request) {
  const auth = await requireUser();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const b = Corpo.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
  const role = await userRole(b.data.companyId);
  if (!role || !GESTAO.includes(role)) return NextResponse.json({ error: "Só a gestão pode enviar o resumo." }, { status: 403 });
  const ws = await getWorkspace(b.data.companyId);
  if (!ws) return NextResponse.json({ error: "Empresa não encontrada." }, { status: 404 });
  const texto = montarResumo(ws.data);
  const { destinos, semNumero } = destinosResumo(ws.data);
  if (b.data.acao === "previa") return NextResponse.json({ texto: texto.replace("{nome}", "Fulano"), destinos: destinos.length, semNumero });
  const wa = ws.data.channels.find((c) => c.canal === "whatsapp");
  if (wa?.estado !== "conectado" || wa.contaId !== "qr") return NextResponse.json({ error: "Conecte o WhatsApp por QR Code em Configurações › Canais: é por ele que o resumo sai." }, { status: 400 });
  if (!destinos.length) return NextResponse.json({ error: "Ninguém para receber: cadastre o WhatsApp no perfil (Meu perfil) ou adicione um número extra." }, { status: 400 });
  for (const x of destinos) await waEnqueue(b.data.companyId, x.tel, texto.replace("{nome}", x.nome.split(" ")[0] ?? "").replace("Bom dia, !", "Bom dia!"));
  return NextResponse.json({ ok: true, enviados: destinos.length, semNumero });
}
