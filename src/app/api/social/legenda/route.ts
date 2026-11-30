// Legenda com IA: cria ou melhora a legenda no tom da empresa, com chamada para ação e hashtags.
import { NextResponse } from "next/server";
import { z } from "zod";
import { UUID_RE } from "@/lib/chat";
import { requireUser } from "@/lib/server/guard";
import { getSecrets, getWorkspace, userRole } from "@/lib/server/db";
import { llmJson } from "@/lib/server/lead-intel";

const Corpo = z.object({ companyId: z.string().regex(UUID_RE), ideia: z.string().trim().max(1500), legendaAtual: z.string().max(2200).optional(), redes: z.array(z.string().max(30)).max(6), tom: z.enum(["vendedor", "informativo", "divertido", "elegante"]).default("vendedor") });

export async function POST(req: Request) {
  const auth = await requireUser();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const b = Corpo.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
  const role = await userRole(b.data.companyId);
  if (!role || role === "Somente leitura") return NextResponse.json({ error: "Sem permissão." }, { status: 403 });
  const ws = await getWorkspace(b.data.companyId);
  if (!ws) return NextResponse.json({ error: "Empresa não encontrada." }, { status: 404 });
  const d = ws.data;
  const secrets = await getSecrets(b.data.companyId);
  const pe = d.perfilEmpresa ?? {};
  const system = [
    `Você é social media da empresa "${d.company.nome}" (ramo: ${d.company.segmento || "não informado"}). Escreva em português do Brasil.`,
    pe.descricao ? `Sobre a empresa: ${pe.descricao}` : "",
    pe.diferenciais ? `Diferenciais: ${pe.diferenciais}` : "",
    `Redes: ${b.data.redes.join(", ") || "Instagram"}. Tom: ${b.data.tom}.`,
    "Crie uma legenda curta e envolvente (até 900 caracteres), com gancho na primeira linha, quebras de linha, uma chamada para ação clara (ex.: chamar no WhatsApp/Direct ou agendar) e de 5 a 12 hashtags relevantes em português no final.",
    "Não invente preços, promoções ou prazos que não estejam na ideia. Pode usar poucos emojis.",
    'Responda SOMENTE JSON: {"legenda": string}',
  ].filter(Boolean).join("\n");
  const user = b.data.legendaAtual?.trim() ? `Melhore esta legenda mantendo a ideia:\n${b.data.legendaAtual}\n\nIdeia/observações: ${b.data.ideia}` : `Ideia do post: ${b.data.ideia || "post institucional apresentando a empresa"}`;
  const r = (await llmJson(d, secrets, system, user, 900).catch(() => null)) as { legenda?: string } | null;
  if (!r?.legenda) return NextResponse.json({ error: "A IA não respondeu agora. Confira o Provedor de IA em Configurações." }, { status: 502 });
  return NextResponse.json({ legenda: String(r.legenda).slice(0, 2200) });
}
