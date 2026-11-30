// Resumo diário no WhatsApp: quem recebe e o texto (usado pelo servidor e pela tela de configurações).
import { FUSO_PADRAO, diaIso, horarioTexto, partesNoFuso } from "./agenda-rules";
import { CARGOS_GESTAO, brl, diasSemAtendimento, normalizarTelefone } from "./domain";
import { conversationClient } from "./chat";
import { aReceber } from "./cobranca";
import type { CompanyData } from "./types";

export interface Destino { nome: string; tel: string; memberId?: string }

const telOk = (t: string) => /^55\d{10,11}$/.test(t);

/** Quem recebe: os escolhidos (ou toda a gestão com WhatsApp no perfil) + números extras. */
export function destinosResumo(d: CompanyData): { destinos: Destino[]; semNumero: string[] } {
  const cfg = d.resumoDiario;
  const escolhidos = cfg?.destinatarios?.length ? d.members.filter((m) => cfg.destinatarios!.includes(m.id)) : d.members.filter((m) => CARGOS_GESTAO.includes(m.cargo));
  const destinos: Destino[] = [];
  const semNumero: string[] = [];
  for (const m of escolhidos) {
    const tel = m.whatsapp ? normalizarTelefone(m.whatsapp) : "";
    if (tel && telOk(tel)) destinos.push({ nome: m.nome, tel, memberId: m.id });
    else semNumero.push(m.nome);
  }
  for (const x of cfg?.extras ?? []) {
    const tel = normalizarTelefone(x);
    if (telOk(tel) && !destinos.some((y) => y.tel === tel)) destinos.push({ nome: "", tel });
  }
  return { destinos, semNumero };
}

const CANAL: Record<string, string> = { whatsapp: "WhatsApp", instagram: "Instagram", facebook: "Facebook", tiktok: "TikTok" };

export function montarResumo(d: CompanyData, agora = new Date()): string {
  const fuso = d.company.fuso || FUSO_PADRAO;
  const p = partesNoFuso(agora, fuso);
  const hojeStr = diaIso(p);
  const ontemP = partesNoFuso(new Date(agora.getTime() - 86_400_000), fuso);
  const ontemStr = diaIso(ontemP);
  const dia = (iso?: string | null) => (iso ? diaIso(partesNoFuso(new Date(iso), fuso)) : "");
  const nomeCli = (id?: string) => d.clients.find((c) => c.id === id)?.nome ?? "Cliente";
  const nomeConv = (convId: string) => { const c = d.conversations.find((x) => x.id === convId); return c ? conversationClient(d.clients, c)?.nome ?? c.nomeExibicao : "Cliente"; };
  const hh = (iso: string) => { const q = partesNoFuso(new Date(iso), fuso); return `${String(q.hora).padStart(2, "0")}:${String(q.min).padStart(2, "0")}`; };
  const dd = (x: { dia: number; mes: number }) => `${String(x.dia).padStart(2, "0")}/${String(x.mes).padStart(2, "0")}`;
  const recente = (iso: string) => agora.getTime() - new Date(iso).getTime() < 36 * 3600_000;

  // Ontem
  const msgsOntem = d.messages.filter((m) => dia(m.criadoEm) === ontemStr);
  const convOntem = new Set(msgsOntem.filter((m) => m.autor === "cliente").map((m) => m.conversationId));
  const iaOntem = msgsOntem.filter((m) => m.autor === "ia").length;
  const novos = d.clients.filter((c) => !c.arquivado && dia(c.criadoEm) === ontemStr);
  const concluidos = d.records.filter((r) => dia(r.data) === ontemStr);
  const perda = new Set(d.stages.filter((s) => s.tipo === "perda").map((s) => s.id));
  const desistiram = d.opportunities.filter((o) => perda.has(o.stageId) && dia(o.atualizadoEm) === ontemStr);
  // Hoje
  const agendaHoje = d.appointments.filter((a) => dia(a.inicio) === hojeStr && a.status !== "cancelado").sort((a, b) => a.inicio.localeCompare(b.inicio));
  const fuAtrasados = d.followUps.filter((f) => f.status === "pendente" && dia(f.prazo) < hojeStr);
  const fuHoje = d.followUps.filter((f) => f.status === "pendente" && dia(f.prazo) === hojeStr);
  // Atenção
  const alertas = (d.alertas ?? []).filter((a) => !a.resolvido && a.tipo !== "duvida");
  const duvidas = (d.alertas ?? []).filter((a) => a.tipo === "duvida" && !a.resolvido && recente(a.quando));
  const aguardando = d.conversations.filter((c) => c.status === "aguardando" || (c.naoLidas > 0 && !c.iaAutomatica && c.status !== "encerrada"));
  const pedidos = d.messages.filter((m) => m.acao?.tipo === "agendar" && m.acao.estado === "pendente" && new Date(m.acao.inicio).getTime() > agora.getTime());
  const canaisOff = d.channels.filter((c) => c.canal !== "tiktok" && (c.estado === "falha_autenticacao" || (c.estado === "desconectado" && c.conectadoEm)));
  const sumidos = d.clients.filter((c) => !c.arquivado && (diasSemAtendimento(c, agora) ?? 0) > 30).length;
  const campanhas = (d.campanhas ?? []).filter((c) => c.estado === "enviando" || c.estado === "agendada");

  const l: string[] = [`☀️ Bom dia, {nome}! Resumo do ${d.company.nome}`, ""];
  if (alertas.length || duvidas.length || canaisOff.length || pedidos.length) {
    l.push("🚨 Precisa da sua atenção:");
    for (const a of alertas.slice(0, 6)) l.push(`• ${a.titulo} — ${a.texto}`);
    for (const a of duvidas.slice(0, 6)) {
      const conv = d.conversations.find((c) => c.id === a.conversationId);
      l.push(`• Cliente do ${CANAL[conv?.canal ?? "whatsapp"]} ${nomeCli(a.clientId)} teve uma dúvida que a IA não conseguiu responder: ${a.texto.split(" — ")[0]}`);
    }
    for (const c of canaisOff) l.push(`• ${CANAL[c.canal]} desconectado — conecte de novo em Configurações › Canais`);
    for (const m of pedidos.slice(0, 6)) l.push(`• ${nomeConv(m.conversationId)} pediu ${horarioTexto(m.acao!.inicio, fuso)} — confirme na conversa`);
    l.push("");
  }
  l.push(`🗓️ Agenda de hoje (${agendaHoje.length}):`);
  l.push(...(agendaHoje.length ? agendaHoje.slice(0, 15).map((a) => `• ${hh(a.inicio)} — ${nomeCli(a.clientId)} (${a.itens.map((i) => i.nome).join(" + ")})${a.status === "confirmado" ? " ✅" : " (a confirmar)"}`) : ["• Nenhum atendimento marcado"]));
  l.push("", `📊 Ontem (${dd(ontemP)}):`);
  l.push(`• ${convOntem.size} conversa(s) com clientes — a IA enviou ${iaOntem} resposta(s)`);
  l.push(`• ${novos.length} cliente(s) novo(s)${novos.length ? `: ${novos.slice(0, 5).map((c) => c.nome).join(", ")}${novos.length > 5 ? "…" : ""}` : ""}`);
  l.push(`• ${concluidos.length} atendimento(s) concluído(s) — ${brl(concluidos.reduce((s, r) => s + r.valor, 0))}`);
  if (desistiram.length) l.push(`• ${desistiram.length} cliente(s) desistiram: ${desistiram.slice(0, 5).map((o) => `${nomeCli(o.clientId)}${o.motivoPerda ? ` (${o.motivoPerda})` : ""}`).join(", ")}`);
  if (fuAtrasados.length || fuHoje.length) {
    l.push("", `🔁 Retornos e tarefas: ${fuHoje.length} para hoje${fuAtrasados.length ? ` · ${fuAtrasados.length} atrasado(s)` : ""}`);
    l.push(...[...fuAtrasados, ...fuHoje].slice(0, 8).map((f) => `• ${nomeCli(f.clientId)} — ${f.titulo}${dia(f.prazo) < hojeStr ? " (atrasado)" : ""}`));
  }
  if (aguardando.length) l.push("", `💬 ${aguardando.length} conversa(s) esperando resposta da equipe:`, ...aguardando.slice(0, 6).map((c) => `• ${nomeConv(c.id)} (${CANAL[c.canal]})`));
  const receber = aReceber(d);
  const vencidasR = receber.filter((x) => x.vencido);
  if (receber.length) l.push("", `💰 A receber: ${brl(receber.reduce((t, x) => t + x.valor, 0))}${vencidasR.length ? ` · ${vencidasR.length} vencida(s) (${brl(vencidasR.reduce((t, x) => t + x.valor, 0))})` : ""}`, ...vencidasR.slice(0, 5).map((x) => `• ${x.nome} — ${x.descricao}: ${brl(x.valor)}`));
  if (sumidos) l.push("", `👋 ${sumidos} cliente(s) há mais de 30 dias sem serviço — bom momento para uma campanha de retorno.`);
  if (campanhas.length) l.push("", `📣 Campanhas em andamento: ${campanhas.map((c) => `${c.nome} (${c.enviados.length}/${c.destinatarios.length + (c.avulsos?.length ?? 0)})`).join(", ")}`);
  l.push("", "Detalhes em Notificações no Brave CRM. Bom trabalho! 💪");
  return l.join("\n");
}
