// Base de conhecimento: a IA lê o site e as redes do negócio e sugere perguntas e respostas para revisão.
import { NextResponse } from "next/server";
import { z } from "zod";
import { UUID_RE } from "@/lib/chat";
import { requireUser } from "@/lib/server/guard";
import { GESTAO, getSecrets, getWorkspace, serverMutate, userRole } from "@/lib/server/db";
import { gerarConhecimento, lerInstagramConectado, lerPagina } from "@/lib/server/aprender";
import { uid } from "@/lib/domain";

export const maxDuration = 120;

export async function POST(req: Request) {
  const auth = await requireUser();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const b = z.object({ companyId: z.string().regex(UUID_RE), urls: z.array(z.string().trim().min(4).max(500)).max(8) }).safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Informe até 8 endereços." }, { status: 400 });
  const role = await userRole(b.data.companyId);
  if (!role || !GESTAO.includes(role)) return NextResponse.json({ error: "Editar a base de conhecimento exige um cargo de gestão." }, { status: 403 });
  const [ws, secrets] = await Promise.all([getWorkspace(b.data.companyId), getSecrets(b.data.companyId)]);
  if (!ws) return NextResponse.json({ error: "Empresa não encontrada." }, { status: 404 });

  const material: { fonte: string; texto: string }[] = [];
  const status: { url: string; lidoEm?: string; erro?: string }[] = [];
  for (const url of b.data.urls) {
    try {
      const p = await lerPagina(url);
      const pouco = p.texto.replace(/\s+/g, " ").length < 120;
      if (!pouco) material.push({ fonte: p.titulo || url, texto: p.texto });
      status.push(pouco ? { url, erro: /instagram|facebook|tiktok/i.test(url) ? "A rede social não mostra o conteúdo sem login. Conecte o Instagram em Canais para a IA ler pelo acesso oficial." : "Pouco texto encontrado nesta página." } : { url, lidoEm: new Date().toISOString() });
    } catch (e) { status.push({ url, erro: (e as Error).message.slice(0, 160) }); }
  }
  const ig = await lerInstagramConectado(ws.data, secrets).catch(() => "");
  if (ig) material.push({ fonte: "Instagram conectado", texto: ig });

  let itens: Awaited<ReturnType<typeof gerarConhecimento>> = [];
  if (material.length) {
    try { itens = await gerarConhecimento(ws.data, secrets, material); }
    catch { return NextResponse.json({ error: "A IA não conseguiu ler agora. Confira a chave do provedor em Configurações → Provedor de IA.", status }, { status: 502 }); }
    if (!itens.length && !(secrets.nvidia_api_key || secrets.gemini_api_key || process.env.NVIDIA_API_KEY)) return NextResponse.json({ error: "Cadastre a chave da IA em Configurações → Provedor de IA para ela aprender sozinha.", status }, { status: 400 });
  }
  let novos = 0;
  await serverMutate(b.data.companyId, (d) => {
    d.redesNegocio = status;
    const existentes = new Set(d.knowledge.map((k) => k.pergunta.trim().toLowerCase()));
    for (const it of itens) {
      if (existentes.has(it.pergunta.trim().toLowerCase())) continue;
      d.knowledge.push({ id: uid("kb"), companyId: b.data.companyId, categoria: it.categoria, pergunta: it.pergunta, resposta: it.resposta, aprovado: false, fonte: it.fonte });
      novos++;
    }
  });
  return NextResponse.json({ ok: true, novos, status, leuInstagram: Boolean(ig) });
}
