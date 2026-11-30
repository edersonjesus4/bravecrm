import { UUID_RE } from "@/lib/chat";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser, supabaseServer } from "@/lib/server/guard";
import { GESTAO, getSecrets, getWorkspace, userRole } from "@/lib/server/db";
import { extractKnowledge } from "@/lib/server/knowledge-files";

export const maxDuration = 300;

export async function POST(req: Request) {
  const auth = await requireUser();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const body = z.object({ companyId: z.string().regex(UUID_RE), caminho: z.string().max(250), nome: z.string().max(250), tipo: z.string().max(150) }).safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Arquivo inválido." }, { status: 400 });
  const b = body.data;
  const role = await userRole(b.companyId);
  if (!role || !GESTAO.includes(role) || b.caminho.split("/")[0] !== b.companyId || b.caminho.includes("..")) {
    return NextResponse.json({ error: "Acesso indisponível." }, { status: 403 });
  }
  try {
    const sb = await supabaseServer();
    const { data, error } = await sb.storage.from("crm-knowledge").download(b.caminho);
    if (error || !data) throw new Error("Não foi possível abrir o arquivo enviado.");
    if (data.size > 20 * 1024 * 1024) return NextResponse.json({ error: "O limite é de 20 MB por arquivo." }, { status: 413 });
    const [secrets, workspace] = await Promise.all([getSecrets(b.companyId), getWorkspace(b.companyId)]);
    const gemini = workspace?.data.aiModel.startsWith("gemini:") ? workspace.data.aiModel.slice(7) : undefined;
    const text = (await extractKnowledge(Buffer.from(await data.arrayBuffer()), b.nome, b.tipo, gemini ? secrets.gemini_api_key : secrets.nvidia_api_key, gemini)).trim();
    if (text.length > 120_000) return NextResponse.json({ error: "O conteúdo excede 120 mil caracteres. Divida o documento para preservar todas as informações." }, { status: 422 });
    return NextResponse.json({ texto: text, aviso: text ? "Revise o conteúdo extraído antes de aprovar." : "Arquivo guardado. Preencha o conteúdo para a IA usar. PDFs digitalizados e formatos sem leitor precisam de transcrição." });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 422 });
  }
}
