// Link público de agendamento: o cliente escolhe serviço, dia e horário livre e já fica na Agenda.
// Proteções: só funciona com o recurso ligado, valida tudo no servidor, limita pedidos por IP e por telefone,
// e confere de novo se o horário continua livre na hora de gravar.
import { NextResponse } from "next/server";
import { z } from "zod";
import { companyBySlug, getWorkspace, ingest, serverMutate, waEnqueue } from "@/lib/server/db";
import { FUSO_PADRAO, horariosDoDia, horarioTexto, partesNoFuso, textoConfirmacaoAgendamento, verificarHorario } from "@/lib/agenda-rules";
import { congelarItens, normalizarTelefone, telefoneValido, uid } from "@/lib/domain";
import { chatPhone } from "@/lib/chat";
import { pixCopiaECola } from "@/lib/pix";
import type { CompanyData } from "@/lib/types";

export const dynamic = "force-dynamic";

const tentativas = new Map<string, number[]>();
function limitado(chave: string, max: number, janelaMs: number) {
  const agora = Date.now();
  const lista = (tentativas.get(chave) ?? []).filter((t) => agora - t < janelaMs);
  lista.push(agora);
  tentativas.set(chave, lista);
  if (tentativas.size > 5000) tentativas.clear();
  return lista.length > max;
}

async function carregar(slug: string) {
  if (!/^[a-z0-9-]{3,40}$/.test(slug)) return null;
  const id = await companyBySlug(slug).catch(() => null);
  if (!id) return null;
  const ws = await getWorkspace(id);
  const cfg = ws?.data.recursos?.agendamentoOnline;
  if (!ws || !cfg?.ativo) return null;
  return { id, d: ws.data, cfg };
}

function servicosDisponiveis(d: CompanyData) {
  const cfg = d.recursos?.agendamentoOnline;
  return d.services.filter((s) => s.ativo && (!cfg?.servicos?.length || cfg.servicos.includes(s.id)));
}

export async function GET(req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  const e = await carregar(slug.toLowerCase());
  if (!e) return NextResponse.json({ error: "Agendamento online indisponível." }, { status: 404 });
  const { d, cfg } = e;
  const u = new URL(req.url);
  const data = u.searchParams.get("data"), servico = u.searchParams.get("servico");
  const fuso = d.company.fuso || FUSO_PADRAO;
  if (data && servico) {
    const sv = servicosDisponiveis(d).find((s) => s.id === servico);
    const m = data.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!sv || !m) return NextResponse.json({ horarios: [] });
    const lim = Date.now() + (cfg.diasAFrente ?? 30) * 86_400_000;
    if (Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!) > lim) return NextResponse.json({ horarios: [] });
    const lista = horariosDoDia(d, +m[1]!, +m[2]!, +m[3]!, sv.duracaoMin || 60, (cfg.antecedenciaHoras ?? 2) * 60);
    return NextResponse.json({ horarios: lista.map((iso) => { const p = partesNoFuso(new Date(iso), fuso); return { iso, hora: `${String(p.hora).padStart(2, "0")}:${String(p.min).padStart(2, "0")}` }; }) }, { headers: { "Cache-Control": "no-store" } });
  }
  const pe = d.perfilEmpresa ?? {};
  const pix = d.recursos?.pix;
  return NextResponse.json({
    empresa: { nome: d.company.nome, segmento: d.company.segmento, endereco: [pe.endereco, pe.cidade].filter(Boolean).join(" · "), referencia: pe.referencia, horarios: pe.horarios, instagram: pe.instagram, mensagem: cfg.mensagem },
    servicos: servicosDisponiveis(d).map((s) => ({ id: s.id, nome: s.nome, preco: s.preco, duracaoMin: s.duracaoMin })),
    diasAFrente: cfg.diasAFrente ?? 30,
    folgas: (d.availability ?? []).filter((a) => a.folga).map((a) => a.diaSemana),
    sinal: cfg.exigirSinal && pix?.ativo ? pix.sinalPercentual ?? 0 : 0,
    mascote: d.preferencias?.[d.members.find((m) => m.cargo === "Dono")?.id ?? ""]?.mascote === "f" ? "f" : "m",
  }, { headers: { "Cache-Control": "no-store" } });
}

const Corpo = z.object({
  servico: z.string().min(1).max(60),
  inicio: z.string().datetime(),
  nome: z.string().trim().min(3).max(80),
  whatsapp: z.string().trim().min(10).max(25),
  obs: z.string().trim().max(300).optional(),
  aceite: z.literal(true),
  site: z.string().max(0).optional(), // armadilha para robôs (campo invisível)
});

export async function POST(req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0]?.trim() || "?";
  if (limitado(`ip:${ip}`, 6, 3600_000)) return NextResponse.json({ error: "Muitas tentativas. Tente de novo mais tarde." }, { status: 429 });
  const b = Corpo.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Confira os dados: nome, WhatsApp e o aceite são obrigatórios." }, { status: 400 });
  if (!telefoneValido(b.data.whatsapp)) return NextResponse.json({ error: "WhatsApp inválido. Use DDD + número." }, { status: 400 });
  const tel = normalizarTelefone(b.data.whatsapp);
  if (limitado(`tel:${slug}:${tel}`, 3, 86_400_000)) return NextResponse.json({ error: "Este número já fez agendamentos hoje. Fale com a gente pelo WhatsApp." }, { status: 429 });
  const e = await carregar(slug.toLowerCase());
  if (!e) return NextResponse.json({ error: "Agendamento online indisponível." }, { status: 404 });
  const { id: companyId, d, cfg } = e;
  const sv = servicosDisponiveis(d).find((s) => s.id === b.data.servico);
  if (!sv) return NextResponse.json({ error: "Serviço indisponível." }, { status: 400 });
  const antecedencia = (cfg.antecedenciaHoras ?? 2) * 3600_000;
  if (new Date(b.data.inicio).getTime() < Date.now() + antecedencia || new Date(b.data.inicio).getTime() > Date.now() + (cfg.diasAFrente ?? 30) * 86_400_000) return NextResponse.json({ error: "Escolha outro horário." }, { status: 400 });

  const fuso = d.company.fuso || FUSO_PADRAO;
  const pix = d.recursos?.pix;
  let erro = "", agId = "", sinal = 0, clienteNome = b.data.nome;
  await serverMutate(companyId, (dd) => {
    if (!verificarHorario(dd, b.data.inicio, sv.duracaoMin || 60).livre) { erro = "Esse horário acabou de ser ocupado. Escolha outro."; return false; }
    const agora = new Date().toISOString();
    let c = dd.clients.find((x) => !x.arquivado && x.whatsapp && chatPhone(x.whatsapp) === chatPhone(tel));
    if (!c) {
      c = { id: uid("cl"), companyId, nome: b.data.nome.slice(0, 80), whatsapp: tel, origem: "agendamento online", etiquetas: ["Agendou online"], identidades: [{ canal: "whatsapp", identificador: tel }], notas: "", consentimentoMarketing: false, criadoEm: agora, atualizadoEm: agora, arquivado: false, ultimoAtendimento: null };
      dd.clients.unshift(c);
    }
    clienteNome = c.nome;
    const itens = congelarItens(dd.services, [sv.id]);
    const total = itens.reduce((t, i) => t + i.preco, 0);
    sinal = cfg.exigirSinal && pix?.ativo && (pix.sinalPercentual ?? 0) > 0 && total > 0 ? Math.max(1, Math.round((total * (pix.sinalPercentual ?? 0)) / 100)) : 0;
    const stAg = [...dd.stages].sort((x, y) => x.ordem - y.ordem).find((s) => s.tipo === "agendamento") ?? [...dd.stages].sort((x, y) => x.ordem - y.ordem).find((s) => s.tipo === "aberta");
    let op = dd.opportunities.find((o) => o.clientId === c!.id && !o.arquivada && ["aberta", "agendamento"].includes(dd.stages.find((s) => s.id === o.stageId)?.tipo ?? ""));
    if (!op && stAg) { op = { id: uid("op"), companyId, clientId: c.id, stageId: stAg.id, serviceIds: [sv.id], valor: total, criadoEm: agora, atualizadoEm: agora, versao: 1, arquivada: false }; dd.opportunities.unshift(op); }
    else if (op && stAg && dd.stages.find((s) => s.id === op!.stageId)?.tipo === "aberta" && stAg.tipo === "agendamento") { op.stageId = stAg.id; op.atualizadoEm = agora; op.versao++; }
    agId = uid("ag");
    dd.appointments.push({ id: agId, companyId, clientId: c.id, opportunityId: op?.id, inicio: b.data.inicio, itens, status: "agendado", observacao: `Agendado pelo link online${b.data.obs ? ` — ${b.data.obs}` : ""}`, versao: 1, online: true, ...(sinal ? { pagamento: { sinal, recebimentos: [] } } : {}) });
    dd.timeline.unshift({ id: uid("tl"), companyId, clientId: c.id, quando: agora, autor: "Agendamento online", texto: `Agendou ${sv.nome} para ${horarioTexto(b.data.inicio, fuso)} pelo link online` });
    dd.alertas = [{ id: uid("al"), tipo: "online" as const, titulo: `Novo agendamento online: ${c.nome}`, texto: `${sv.nome} · ${horarioTexto(b.data.inicio, fuso)}${sinal ? ` · sinal de R$ ${sinal} pendente` : ""}`, quando: agora, clientId: c.id }, ...(dd.alertas ?? [])].slice(0, 100);
  });
  if (erro) return NextResponse.json({ error: erro }, { status: 409 });
  if (!agId) return NextResponse.json({ error: "Não foi possível agendar agora. Tente de novo." }, { status: 500 });

  const codigoPix = sinal && pix?.ativo ? pixCopiaECola(pix, sinal, `AG${agId.replace(/\W/g, "").slice(-12)}`, d.company.nome) : "";
  // Confirmação pelo WhatsApp (quando conectado por QR Code).
  const wa = d.channels.find((c) => c.canal === "whatsapp");
  if (wa?.estado === "conectado" && wa.contaId === "qr") {
    let texto = textoConfirmacaoAgendamento(d, clienteNome, b.data.inicio, [sv.id]);
    if (codigoPix) texto += `\n\nPara garantir seu horário, pague o sinal de R$ ${sinal},00 pelo Pix copia e cola:\n\n${codigoPix}\n\nDepois é só mandar o comprovante por aqui.`;
    await waEnqueue(companyId, tel, texto).catch(() => null);
    await ingest({ companyId, canal: "whatsapp", ident: tel, nome: clienteNome, texto, externalId: `online:${agId}`, autor: "ia" }).catch(() => null);
  }
  return NextResponse.json({ ok: true, quando: horarioTexto(b.data.inicio, fuso), servico: sv.nome, sinal, pix: codigoPix || undefined });
}
