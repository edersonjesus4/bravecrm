// Central de notificações: junta tudo o que pede atenção da equipe (calculado a partir dos dados da empresa).
import { diasSemAtendimento, leadsParados, telefoneTexto } from "./domain";
import { horarioTexto, FUSO_PADRAO } from "./agenda-rules";
import { conversationClient } from "./chat";
import { aReceber } from "./cobranca";
import type { Chamada } from "./chamadas";
import type { CompanyData } from "./types";

export type Prioridade = "alta" | "media" | "info";
export type TipoNotif = "agendamento" | "agenda_hoje" | "tarefa" | "retorno" | "canal" | "ia" | "chamada" | "mensagem" | "cobranca" | "parado";

export interface Notificacao {
  id: string;
  tipo: TipoNotif;
  prioridade: Prioridade;
  titulo: string;
  texto: string;
  quando: string;
  href?: string;
  /** Ação rápida dentro da central. */
  acao?: { rotulo: string; tipo: "resolver_alerta" | "concluir_tarefa"; alvo: string };
  /** Itens que mudam (ex.: contagem) trocam de id quando mudam, para aparecer de novo como não lido. */
}

export const ROTULO_TIPO: Record<TipoNotif, string> = {
  agendamento: "Pedidos de agendamento", agenda_hoje: "Agenda de hoje", tarefa: "Tarefas", retorno: "Clientes sem retorno",
  canal: "Redes sociais", ia: "Alertas da IA", chamada: "Chamadas", mensagem: "Mensagens", cobranca: "Cobrança", parado: "Leads parados no funil",
};

const inicioHoje = () => new Date(new Date().setHours(0, 0, 0, 0)).getTime();

export function calcularNotificacoes(d: CompanyData, extra: { chamadas?: Chamada[]; whatsappErro?: string | null } = {}): Notificacao[] {
  const out: Notificacao[] = [];
  const fuso = d.company.fuso || FUSO_PADRAO;
  const hoje = inicioHoje(), amanha = hoje + 86_400_000;
  const nomeCliente = (id?: string) => d.clients.find((c) => c.id === id)?.nome;
  const nomeConversa = (convId: string) => {
    const conv = d.conversations.find((c) => c.id === convId);
    if (!conv) return "Cliente";
    return conversationClient(d.clients, conv)?.nome ?? conv.nomeExibicao ?? "Cliente";
  };

  // 1) Cliente pediu dia e hora — falta confirmar na agenda.
  for (const m of d.messages) {
    if (m.acao?.tipo !== "agendar" || m.acao.estado !== "pendente") continue;
    if (new Date(m.acao.inicio).getTime() < Date.now() - 3600_000) continue; // horário já passou
    out.push({ id: `ag:${m.id}`, tipo: "agendamento", prioridade: "alta", titulo: `${nomeConversa(m.conversationId)} pediu ${horarioTexto(m.acao.inicio, fuso)}`, texto: "O horário está livre. Abra a conversa e clique em “Agendar este dia e hora”.", quando: m.criadoEm, href: `/chat?c=${m.conversationId}` });
  }

  // 2) Alertas da IA (reclamação, problema, urgência).
  for (const a of d.alertas ?? []) {
    if (a.resolvido) continue;
    if (a.tipo === "online") { out.push({ id: `al:${a.id}`, tipo: "agendamento", prioridade: "media", titulo: a.titulo, texto: a.texto, quando: a.quando, href: "/agenda", acao: { rotulo: "Marcar como visto", tipo: "resolver_alerta", alvo: a.id } }); continue; }
    out.push({ id: `al:${a.id}`, tipo: "ia", prioridade: "alta", titulo: a.titulo, texto: a.texto, quando: a.quando, href: a.conversationId ? `/chat?c=${a.conversationId}` : undefined, acao: { rotulo: "Marcar como resolvido", tipo: "resolver_alerta", alvo: a.id } });
  }

  // 3) Redes sociais desconectadas ou com erro.
  for (const ch of d.channels) {
    if (ch.canal === "tiktok") continue;
    const nome = { whatsapp: "WhatsApp", instagram: "Instagram", facebook: "Facebook", tiktok: "TikTok" }[ch.canal];
    if (ch.estado === "falha_autenticacao") out.push({ id: `cn:${ch.canal}:erro`, tipo: "canal", prioridade: "alta", titulo: `${nome} com problema de conexão`, texto: "As mensagens deste canal podem não estar chegando. Abra Configurações › Canais e conecte de novo.", quando: new Date().toISOString(), href: "/configuracoes?aba=canais" });
    else if (ch.estado === "desconectado" && ch.conectadoEm) out.push({ id: `cn:${ch.canal}:off:${ch.conectadoEm}`, tipo: "canal", prioridade: "alta", titulo: `${nome} desconectado`, texto: "Este canal estava conectado e caiu. Conecte de novo para voltar a receber as mensagens.", quando: ch.conectadoEm, href: "/configuracoes?aba=canais" });
  }
  if (extra.whatsappErro) out.push({ id: `cn:whatsapp:qr:${extra.whatsappErro}`, tipo: "canal", prioridade: "alta", titulo: "WhatsApp desconectado", texto: extra.whatsappErro, quando: new Date().toISOString(), href: "/configuracoes?aba=canais" });

  // 4) Chamadas perdidas do WhatsApp.
  for (const c of extra.chamadas ?? []) {
    if (c.status !== "perdida" || c.vista) continue;
    const conv = d.conversations.find((x) => x.canal === "whatsapp" && x.identificador === c.de);
    const nome = (conv && (conversationClient(d.clients, conv)?.nome ?? conv.nomeExibicao)) || c.nome || telefoneTexto(c.de);
    out.push({ id: `ch:${c.callId}`, tipo: "chamada", prioridade: "media", titulo: `Chamada de ${c.video ? "vídeo" : "voz"} perdida: ${nome}`, texto: "Retorne a ligação pelo WhatsApp ou mande uma mensagem.", quando: c.criadoEm, href: conv ? `/chat?c=${conv.id}` : undefined });
  }

  // 5) Tarefas (follow-ups) atrasadas e de hoje.
  for (const f of d.followUps) {
    if (f.status !== "pendente") continue;
    const cli = d.clients.find((c) => c.id === f.clientId);
    if (cli?.arquivado) continue;
    const t = new Date(f.prazo).getTime();
    if (t < hoje) out.push({ id: `tf:${f.id}`, tipo: "tarefa", prioridade: "alta", titulo: `Tarefa atrasada: ${f.titulo}`, texto: `${cli?.nome ?? "Cliente"} · prazo era ${new Date(f.prazo).toLocaleDateString("pt-BR")}`, quando: f.prazo, href: "/follow-ups", acao: { rotulo: "Concluir", tipo: "concluir_tarefa", alvo: f.id } });
    else if (t < amanha) out.push({ id: `tf:${f.id}:hoje`, tipo: "tarefa", prioridade: "media", titulo: `Para hoje: ${f.titulo}`, texto: cli?.nome ?? "", quando: f.prazo, href: "/follow-ups", acao: { rotulo: "Concluir", tipo: "concluir_tarefa", alvo: f.id } });
  }

  // 6) Agendamentos marcados para hoje.
  const deHoje = d.appointments.filter((a) => (a.status === "agendado" || a.status === "confirmado") && new Date(a.inicio).getTime() >= hoje && new Date(a.inicio).getTime() < amanha).sort((a, b) => a.inicio.localeCompare(b.inicio));
  for (const a of deHoje) {
    const servicos = a.itens.map((i) => d.services.find((s) => s.id === i.serviceId)?.nome).filter(Boolean).join(", ");
    out.push({ id: `hj:${a.id}:${a.inicio}`, tipo: "agenda_hoje", prioridade: a.status === "agendado" ? "media" : "info", titulo: `${new Date(a.inicio).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: fuso })} · ${nomeCliente(a.clientId) ?? "Cliente"}`, texto: `${servicos || "Atendimento"}${a.status === "agendado" ? " · ainda não confirmado" : " · confirmado"}`, quando: a.inicio, href: "/agenda" });
  }

  // 7) Conversas esperando resposta da equipe há mais de 30 minutos.
  for (const conv of d.conversations) {
    if (conv.naoLidas <= 0 || conv.iaAutomatica || conv.status === "encerrada") continue;
    const ultima = d.messages.filter((m) => m.conversationId === conv.id && m.autor !== "sistema").at(-1);
    if (ultima?.autor !== "cliente" || Date.now() - new Date(ultima.criadoEm).getTime() < 30 * 60_000) continue;
    out.push({ id: `ms:${ultima.id}`, tipo: "mensagem", prioridade: "media", titulo: `${nomeConversa(conv.id)} está esperando resposta`, texto: ultima.texto.slice(0, 140), quando: ultima.criadoEm, href: `/chat?c=${conv.id}` });
  }

  // 8) Cobranças vencidas e atendimentos concluídos sem pagamento (um aviso agrupado por dia).
  const vencidas = aReceber(d).filter((x) => x.vencido && Date.now() - new Date(x.vencimento).getTime() < 90 * 86_400_000);
  if (vencidas.length) {
    const total = vencidas.reduce((t, x) => t + x.valor, 0);
    out.push({ id: `cb:${vencidas.length}:${Math.round(total)}:${new Date(hoje).toISOString().slice(0, 10)}`, tipo: "cobranca", prioridade: "alta", titulo: `${vencidas.length} ${vencidas.length === 1 ? "cobrança vencida" : "cobranças vencidas"} — ${total.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}`, texto: `${vencidas.slice(0, 3).map((x) => x.nome).join(", ")}${vencidas.length > 3 ? " e outros" : ""}. Envie a cobrança com Pix, cartão ou boleto em um clique.`, quando: new Date(hoje).toISOString(), href: "/cobranca" });
  }
  const sinais = aReceber(d).filter((x) => x.sinalPendente && !x.vencido);
  if (sinais.length) out.push({ id: `sn:${sinais.map((x) => x.id).join(",").slice(0, 80)}`, tipo: "cobranca", prioridade: "media", titulo: `${sinais.length} ${sinais.length === 1 ? "sinal pendente" : "sinais pendentes"}`, texto: "Agendamentos aguardando o sinal para garantir o horário.", quando: new Date(hoje).toISOString(), href: "/cobranca" });

  // 9) Clientes há mais de 30 dias sem serviço (um aviso agrupado).
  const sumidos = d.clients.filter((c) => !c.arquivado && (diasSemAtendimento(c) ?? 0) > 30).sort((a, b) => (diasSemAtendimento(b) ?? 0) - (diasSemAtendimento(a) ?? 0));
  if (sumidos.length) {
    const nomes = sumidos.slice(0, 4).map((c) => `${c.nome} (${diasSemAtendimento(c)} dias)`).join(", ");
    out.push({ id: `rt:${sumidos.length}:${new Date(hoje).toISOString().slice(0, 10)}`, tipo: "retorno", prioridade: "info", titulo: `${sumidos.length} ${sumidos.length === 1 ? "cliente está" : "clientes estão"} há mais de 30 dias sem serviço`, texto: `${nomes}${sumidos.length > 4 ? " e outros" : ""}. Que tal uma campanha de retorno?`, quando: new Date(hoje).toISOString(), href: "/carteira" });
  }

  // 10) Leads parados no funil: um aviso por oportunidade e por marco (5, 10, 15, 30 dias), que reaparece a cada marco.
  for (const { op, dias, marco } of leadsParados(d)) {
    const cli = d.clients.find((c) => c.id === op.clientId);
    const etapa = d.stages.find((s) => s.id === op.stageId)?.nome ?? "funil";
    out.push({ id: `pf:${op.id}:${marco}`, tipo: "parado", prioridade: marco >= 15 ? "alta" : marco >= 10 ? "media" : "info", titulo: `${cli?.nome ?? "Lead"} parado há ${dias} dias`, texto: `Sem movimentação em “${etapa}”. Mande uma mensagem ou mova o cartão.`, quando: op.atualizadoEm, href: "/funil?parados=1" });
  }

  const peso: Record<Prioridade, number> = { alta: 0, media: 1, info: 2 };
  return out.sort((a, b) => peso[a.prioridade] - peso[b.prioridade] || b.quando.localeCompare(a.quando));
}

/* ---------- lidas (por pessoa e empresa, no navegador) ---------- */
const chave = (companyId: string, userId: string) => `bravecrm-notif-lidas:${companyId}:${userId}`;
export function lerLidas(companyId: string, userId: string): Set<string> {
  try { return new Set(JSON.parse(localStorage.getItem(chave(companyId, userId)) || "[]")); } catch { return new Set(); }
}
export function salvarLidas(companyId: string, userId: string, ids: Set<string>) {
  localStorage.setItem(chave(companyId, userId), JSON.stringify([...ids].slice(-800)));
  window.dispatchEvent(new Event("bravecrm-notif"));
}
