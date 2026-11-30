// Negócio FICTÍCIO para contas de teste: parte da demonstração e ganha dados das novidades
// (leads quentes/frios, pedido de horário na conversa, campanha, indisponibilidade, produção em reais).
// Nenhum dado real: nomes e telefones são inventados (faixa 11 9xxxx-xxxx sem dono conhecido).
import type { Campaign, CompanyData, Temperatura } from "../types";
import { criarEmpresaDemo } from "./seed";

export function criarNegocioTeste(companyId: string, dono: { id: string; nome: string; email: string }, nomeNegocio = "Espaço Aurora (teste)"): CompanyData {
  const base = criarEmpresaDemo();
  // Troca o identificador da empresa e as pessoas fictícias da equipe pelo dono da conta de teste.
  const json = JSON.stringify(base)
    .replaceAll('"emp_aurora"', JSON.stringify(companyId))
    .replaceAll('"usr_ana"', JSON.stringify(dono.id))
    .replaceAll('"usr_bia"', JSON.stringify(dono.id))
    .replaceAll('"usr_leo"', JSON.stringify(dono.id));
  const d = JSON.parse(json) as CompanyData;
  const agora = Date.now();
  const iso = (dias: number, h = 10, m = 0) => { const x = new Date(agora + dias * 86_400_000); x.setHours(h, m, 0, 0); return x.toISOString(); };

  d.company = { ...d.company, id: companyId, nome: nomeNegocio, criadoEm: iso(-120) };
  d.members = [{ id: dono.id, companyId, nome: dono.nome, email: dono.email, cargo: "Dono", corAvatar: "#D7F465" }];
  d.channels = d.channels.map((c) => ({ ...c, estado: "desconectado" as const, rotulo: undefined, contaId: undefined }));
  d.audit = [];
  d.aiModel = "nvidia/nemotron-3.5-lightning-30b-a3b";

  // Temperatura dos leads e etiquetas.
  const temp: Record<string, Temperatura> = { cl_1: "quente", cl_2: "quente", cl_3: "morno", cl_4: "quente", cl_6: "frio", cl_8: "morno", cl_9: "frio", cl_11: "morno" };
  const rot = { quente: "Lead quente", morno: "Lead morno", frio: "Lead frio" };
  for (const c of d.clients) {
    const t = temp[c.id];
    if (t) { c.temperatura = t; c.etiquetas = [...c.etiquetas, rot[t]]; }
  }
  // Clientes antigos com último atendimento informado à mão (aparecem com a etiqueta vermelha).
  const antigos: [string, string, number][] = [["Gabriela Fontes", "5511961234501", 140], ["Tânia Correia", "5511961234502", 75], ["Vitória Batista", "5511961234503", 220], ["Rosana Pires", "5511961234504", 35]];
  antigos.forEach(([nome, tel, dias], i) => d.clients.push({
    id: `cl_ant_${i + 1}`, companyId, nome, whatsapp: tel, origem: "Importação", responsavelId: dono.id, etiquetas: ["Cliente antiga"],
    identidades: [{ canal: "whatsapp", identificador: tel }], notas: "", consentimentoMarketing: i !== 1, criadoEm: iso(-dias - 30),
    atualizadoEm: iso(-1), arquivado: false, ultimoAtendimento: null, ultimoAtendimentoManual: new Date(agora - dias * 86_400_000).toISOString().slice(0, 10),
  }));

  // Interesse identificado pela IA (aparece no Painel e no Funil).
  const op1 = d.opportunities.find((o) => o.clientId === "cl_1");
  if (op1) op1.interesseIa = { servico: "Furo humanizado em bebês", valor: 180, quando: iso(0, 8, 41) };
  const op3 = d.opportunities.find((o) => o.clientId === "cl_3");
  if (op3) op3.interesseIa = { servico: "Maquiagem", valor: 310, quando: iso(0, 8, 11) };

  // Produção dos últimos meses (gráfico em reais).
  const servicos = ["Maquiagem", "Unhas", "Body piercing", "Furo humanizado em bebês", "Lobuloplastia não cirúrgica"];
  const precos = [220, 90, 150, 180, 350];
  for (let i = 0; i < 46; i++) {
    const k = (i * 7) % 5;
    const cl = d.clients[(i * 5) % 12]!;
    d.records.push({ id: `rc_t${i}`, companyId, clientId: cl.id, data: iso(-(3 + i * 7 + (i % 3)), 10 + (i % 7)), servicos: [servicos[k]!], valor: precos[k]! });
  }
  for (const c of d.clients) {
    const datas = d.records.filter((r) => r.clientId === c.id && r.data).map((r) => r.data as string).sort();
    c.ultimoAtendimento = datas.at(-1) ?? null;
  }

  // Pedido de horário vindo da conversa (botão “Agendar este dia e hora”, só a equipe vê).
  const amanha10 = iso(1, 10);
  d.messages.push(
    { id: "ms_t1", companyId, conversationId: "cv_1", autor: "ia", autorNome: "Assistente virtual", texto: "Atendemos sim! O furo humanizado custa R$ 180,00 e é feito com a bebê no colo. Qual dia e horário ficam melhores para você?", criadoEm: iso(0, 8, 41) },
    { id: "ms_t2", companyId, conversationId: "cv_1", autor: "cliente", texto: "Pode ser amanhã às 10h?", criadoEm: iso(0, 8, 43) },
    { id: "ms_t3", companyId, conversationId: "cv_1", autor: "sistema", texto: "O cliente pediu amanhã às 10h. O horário está livre na agenda.", criadoEm: iso(0, 8, 43), acao: { tipo: "agendar", inicio: amanha10, serviceIds: ["sv_furo"], estado: "pendente" } },
  );

  // Indisponibilidade de exemplo (aparece listrada na Agenda).
  d.indisponibilidades = [{ id: "in_t1", inicio: iso(5).slice(0, 10), fim: iso(5).slice(0, 10), horaInicio: "12:00", horaFim: "14:00", motivo: "Curso de atualização" }];

  // Campanha de reativação em rascunho e uma lista salva.
  const camp: Campaign = {
    id: "cp_t1", nome: "Reativação — clientes sumidas", mensagem: "Oi, {nome}! Sentimos sua falta no {empresa} 💜 Esta semana temos um horário especial para você. Quer que eu reserve?",
    anexos: [], destinatarios: ["cl_ant_1", "cl_ant_3", "cl_10", "cl_6"], avulsos: [], agendadoPara: iso(1, 9), intervaloSeg: 90, variarComIa: true,
    estado: "rascunho", enviados: [], criadoEm: iso(-1), criadoPor: dono.nome,
  };
  d.campanhas = [camp];
  d.listasContatos = [{ id: "ls_t1", nome: "Clientes VIP", clientIds: d.clients.filter((c) => c.etiquetas.includes("VIP")).map((c) => c.id), avulsos: [], criadoEm: iso(-2) }];
  d.resumoDiario = { ativo: false };
  return d;
}
