// Ações da versão leve (formulários HTML comuns → resposta com redirecionamento).
// Funciona sem JavaScript no navegador; grava com a sessão do usuário e as mesmas regras de cargo.
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { unstable_rethrow } from "next/navigation";
import { supabaseServer } from "@/lib/server/guard";
import { alterar, contexto } from "@/lib/server/leve";
import { getSecrets, ingest, waEnqueue } from "@/lib/server/db";
import { SECRET, foraDaJanela, sendText } from "@/lib/server/channels";
import { instanteLocal, horarioTexto, verificarHorario, textoConfirmacaoAgendamento } from "@/lib/agenda-rules";
import { agendarRetornos, brl, congelarItens, moverParaAgendados, uid } from "@/lib/domain";
import type { CompanyData } from "@/lib/types";

const ir = (req: Request, caminho: string, msg?: { ok?: string; erro?: string }) => {
  const u = new URL(caminho.startsWith("/leve") ? caminho : "/leve", req.url);
  if (msg?.ok) u.searchParams.set("ok", msg.ok);
  if (msg?.erro) u.searchParams.set("erro", msg.erro);
  return NextResponse.redirect(u, 303);
};

const linha = (d: CompanyData, clientId: string, autor: string, texto: string) =>
  d.timeline.unshift({ id: uid("tl"), companyId: d.company.id, clientId, quando: new Date().toISOString(), autor, texto });
const etapa = (d: CompanyData, id: string) => d.stages.find((s) => s.id === id);

/** Cria agendamento com as mesmas regras da versão completa (funil, lembrete, conflitos). */
function criarAgendamento(d: CompanyData, autor: { id: string; nome: string }, clientId: string, inicio: string, serviceIds: string[], forcar: boolean, observacao?: string) {
  let itens = congelarItens(d.services, serviceIds);
  if (!itens.length) itens = [{ serviceId: "avulso", nome: "Atendimento", preco: 0, duracaoMin: 60 }];
  if (!forcar) {
    const v = verificarHorario(d, inicio, itens.reduce((t, i) => t + i.duracaoMin, 0), new Date(Date.now() - 60 * 60_000));
    if (!v.livre) throw new Error(v.motivo === "ocupado" ? "Já existe alguém marcado nesse horário. Marque “agendar mesmo assim” para confirmar." : v.motivo === "indisponivel" ? `Horário bloqueado na agenda (${v.detalhe ?? "indisponível"}).` : v.motivo === "fora_expediente" ? "Fora do horário de atendimento. Marque “agendar mesmo assim” para confirmar." : "Esse horário já passou.");
  }
  const agora = new Date().toISOString();
  let op = d.opportunities.find((o) => o.clientId === clientId && !o.arquivada && ["aberta", "agendamento"].includes(etapa(d, o.stageId)?.tipo ?? ""));
  if (!op) {
    const first = [...d.stages].sort((a, b) => a.ordem - b.ordem)[0];
    if (first) { op = { id: uid("op"), companyId: d.company.id, clientId, stageId: first.id, serviceIds: [], valor: 0, criadoEm: agora, atualizadoEm: agora, versao: 1, arquivada: false }; d.opportunities.unshift(op); }
  }
  const ag = { id: uid("ag"), companyId: d.company.id, clientId, opportunityId: op?.id, inicio, itens, status: "agendado" as const, responsavelId: autor.id, observacao, versao: 1 };
  d.appointments.push(ag);
  const quando = horarioTexto(inicio, d.company.fuso);
  linha(d, clientId, autor.nome, `Agendou ${itens.map((i) => i.nome).join(" + ")} para ${quando}`);
  const mov = moverParaAgendados(d, clientId, itens.map((i) => i.serviceId).filter((x) => x !== "avulso"), itens.reduce((s, i) => s + i.preco, 0));
  if (mov) linha(d, clientId, autor.nome, mov);
  d.followUps.push({ id: uid("fu"), companyId: d.company.id, clientId, titulo: `Enviar lembrete do atendimento de ${quando}`, prazo: new Date(new Date(inicio).getTime() - d.lembreteHorasAntes * 3_600_000).toISOString(), responsavelId: autor.id, status: "pendente", criadoEm: agora, appointmentId: ag.id });
  return ag;
}

export async function POST(req: Request) {
  const f = await req.formData();
  const op = String(f.get("op") ?? "");
  const voltar = String(f.get("voltar") ?? "/leve");
  const sb = await supabaseServer();

  if (op === "entrar") {
    const email = String(f.get("email") ?? "").trim(), senha = String(f.get("senha") ?? "");
    try {
      const { error } = await sb.auth.signInWithPassword({ email, password: senha });
      if (error) return ir(req, `/leve/entrar?aviso=${error.status === 400 ? "credenciais" : "conexao"}`);
    } catch { return ir(req, "/leve/entrar?aviso=conexao"); }
    return ir(req, "/leve");
  }
  if (op === "sair") { await sb.auth.signOut({ scope: "local" }).catch(() => null); return ir(req, "/leve/entrar?aviso=saiu"); }
  if (op === "empresa") {
    (await cookies()).set("bravecrm-leve-empresa", String(f.get("companyId") ?? ""), { path: "/leve", httpOnly: true, sameSite: "lax", secure: true, maxAge: 60 * 60 * 24 * 365 });
    return ir(req, "/leve");
  }

  try {
    if (op === "responder") {
      const texto = String(f.get("texto") ?? "").trim().slice(0, 4000);
      if (!texto) return ir(req, voltar, { erro: "Escreva a mensagem." });
      const ctx = await contexto();
      if (ctx.cargo === "Somente leitura") return ir(req, voltar, { erro: "Seu cargo permite apenas consultar." });
      const conv = ctx.data.conversations.find((c) => c.id === String(f.get("id")));
      if (!conv) return ir(req, "/leve/conversas", { erro: "Conversa não encontrada." });
      const canal = ctx.data.channels.find((c) => c.canal === conv.canal);
      let externalId: string | undefined, enviado = false;
      if (conv.canal === "whatsapp" && canal?.estado === "conectado" && canal.contaId === "qr") { await waEnqueue(ctx.companyId, conv.identificador, texto); enviado = true; }
      else if (canal?.estado === "conectado" && canal.contaId) {
        const janela = foraDaJanela(conv.canal, [...ctx.data.messages].reverse().find((m) => m.conversationId === conv.id && m.autor === "cliente")?.criadoEm);
        if (janela) return ir(req, voltar, { erro: janela });
        const token = (await getSecrets(ctx.companyId))[SECRET[conv.canal]];
        if (!token) return ir(req, voltar, { erro: "Canal sem token. Reconecte na versão completa." });
        externalId = await sendText(conv.canal, canal.contaId, token, conv.identificador, texto); enviado = true;
      }
      await ingest({ companyId: ctx.companyId, canal: conv.canal, ident: conv.identificador, texto, externalId, autor: "humano", convPatch: { status: "humano", iaAutomatica: false, naoLidas: 0, responsavelId: conv.responsavelId ?? ctx.userId } });
      return ir(req, voltar, { ok: enviado ? "Mensagem enviada." : "Canal não conectado: mensagem registrada só no CRM." });
    }

    if (op === "ia") {
      const ligar = f.get("ligar") === "1";
      await alterar((d, ctx) => {
        const c = d.conversations.find((x) => x.id === String(f.get("id")));
        if (!c) throw new Error("Conversa não encontrada.");
        const nome = d.members.find((m) => m.id === ctx.userId)?.nome ?? "Equipe";
        if (!ligar && c.iaAutomatica) d.messages.push({ id: uid("ms"), companyId: d.company.id, conversationId: c.id, autor: "sistema", texto: `${nome} assumiu a conversa. Resposta automática pausada.`, criadoEm: new Date().toISOString() });
        Object.assign(c, ligar ? { iaAutomatica: true, status: "ia" } : { iaAutomatica: false, status: "humano", responsavelId: c.responsavelId ?? ctx.userId, naoLidas: 0 });
      });
      return ir(req, voltar, { ok: ligar ? "IA ligada nesta conversa." : "Você assumiu a conversa. A IA está pausada." });
    }

    if (op === "followup") {
      await alterar((d, ctx) => {
        const x = d.followUps.find((y) => y.id === String(f.get("id")));
        if (!x) return;
        x.status = "concluida";
        linha(d, x.clientId, d.members.find((m) => m.id === ctx.userId)?.nome ?? "Equipe", `Concluiu follow-up: ${x.titulo}`);
      });
      return ir(req, voltar, { ok: "Retorno marcado como feito." });
    }

    if (op === "mover") {
      await alterar((d, ctx) => {
        const o = d.opportunities.find((x) => x.id === String(f.get("id")));
        const st = etapa(d, String(f.get("stageId")));
        if (!o || !st) throw new Error("Oportunidade ou etapa não encontrada.");
        if (o.stageId === st.id) return;
        const motivo = String(f.get("motivo") ?? "").trim();
        if (st.exigeMotivoPerda && !motivo) throw new Error(`Para mover para “${st.nome}”, informe o motivo.`);
        linha(d, o.clientId, d.members.find((m) => m.id === ctx.userId)?.nome ?? "Equipe", `Passou de ${etapa(d, o.stageId)?.nome ?? "—"} para ${st.nome}${motivo ? ` — motivo: ${motivo}` : ""}`);
        Object.assign(o, { stageId: st.id, motivoPerda: st.tipo === "perda" ? motivo : undefined, atualizadoEm: new Date().toISOString(), versao: o.versao + 1 });
        if (st.tipo === "concluido") {
          const servicos: { serviceId?: string; nome: string }[] = o.serviceIds.map((id) => ({ serviceId: id, nome: d.services.find((s) => s.id === id)?.nome ?? "" })).filter((x) => x.nome);
          if (!servicos.length) servicos.push({ nome: o.interesseIa?.servico || "atendimento" });
          const n = agendarRetornos(d, o.clientId, servicos, null, d.clients.find((c) => c.id === o.clientId)?.responsavelId ?? ctx.userId);
          if (n) linha(d, o.clientId, d.members.find((m) => m.id === ctx.userId)?.nome ?? "Equipe", `Retorno agendado automaticamente (${n} ${n === 1 ? "follow-up" : "follow-ups"})`);
        }
      }, { acao: "Etapa alterada", detalhes: String(f.get("id")) });
      return ir(req, voltar, { ok: "Etapa atualizada." });
    }

    if (op === "status") {
      const status = String(f.get("status")) as "confirmado" | "concluido" | "cancelado";
      if (!["confirmado", "concluido", "cancelado"].includes(status)) return ir(req, voltar, { erro: "Ação inválida." });
      await alterar((d, ctx) => {
        const a = d.appointments.find((x) => x.id === String(f.get("id")));
        if (!a || a.status === status) return;
        const nome = d.members.find((m) => m.id === ctx.userId)?.nome ?? "Equipe";
        a.status = status; a.versao++;
        const nomes = a.itens.map((i) => i.nome).join(" + ");
        const valor = a.itens.reduce((s, i) => s + i.preco, 0);
        if (status !== "confirmado") d.followUps.filter((x) => x.appointmentId === a.id && x.status === "pendente").forEach((x) => (x.status = "concluida"));
        if (status === "concluido") {
          const data = new Date(a.inicio) > new Date() ? new Date().toISOString() : a.inicio;
          d.records.push({ id: uid("rc"), companyId: d.company.id, clientId: a.clientId, data, servicos: a.itens.map((i) => i.nome), valor, appointmentId: a.id });
          const c = d.clients.find((x) => x.id === a.clientId);
          if (c) c.ultimoAtendimento = d.records.filter((r) => r.clientId === c.id && r.data).map((r) => r.data as string).sort().slice(-1)[0] ?? null;
          linha(d, a.clientId, nome, `Realizou o procedimento ${nomes} por ${brl(valor)}`);
          const o = a.opportunityId ? d.opportunities.find((x) => x.id === a.opportunityId) : undefined;
          const ok = d.stages.find((s) => s.tipo === "concluido");
          if (o && ok && o.stageId !== ok.id) { linha(d, a.clientId, nome, `Passou de ${etapa(d, o.stageId)?.nome ?? "—"} para ${ok.nome}`); Object.assign(o, { stageId: ok.id, atualizadoEm: new Date().toISOString(), versao: o.versao + 1 }); }
          const n = agendarRetornos(d, a.clientId, a.itens.map((i) => ({ serviceId: i.serviceId, nome: i.nome })), data, a.responsavelId ?? ctx.userId);
          if (n) linha(d, a.clientId, nome, `Retorno agendado automaticamente (${n} ${n === 1 ? "follow-up" : "follow-ups"})`);
        } else linha(d, a.clientId, nome, `${status === "confirmado" ? "Agendamento confirmado" : "Agendamento cancelado"}: ${nomes}`);
      }, { acao: "Status do agendamento", detalhes: `${String(f.get("id"))} → ${status}` });
      return ir(req, voltar, { ok: status === "concluido" ? "Atendimento concluído e registrado." : status === "confirmado" ? "Agendamento confirmado." : "Agendamento cancelado." });
    }

    if (op === "agendar") {
      const dia = String(f.get("dia") ?? ""), hora = String(f.get("hora") ?? "");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dia) || !/^\d{2}:\d{2}$/.test(hora)) return ir(req, voltar, { erro: "Informe data e horário." });
      let quando = "";
      await alterar((d, ctx) => {
        if (!d.clients.some((c) => c.id === String(f.get("clientId")))) throw new Error("Escolha o cliente.");
        const [y, m, dd] = dia.split("-").map(Number); const [h, mi] = hora.split(":").map(Number);
        const inicio = instanteLocal(y!, m!, dd!, h!, mi!, d.company.fuso || undefined);
        const sid = String(f.get("serviceId") ?? "");
        criarAgendamento(d, { id: ctx.userId, nome: d.members.find((x) => x.id === ctx.userId)?.nome ?? "Equipe" }, String(f.get("clientId")), inicio, sid ? [sid] : [], f.get("forcar") === "1");
        quando = horarioTexto(inicio, d.company.fuso);
      }, { acao: "Agendamento criado", detalhes: String(f.get("clientId")) });
      return ir(req, `/leve/agenda?dia=${dia}`, { ok: `Agendado para ${quando}.` });
    }

    if (op === "sugestao") {
      const agendar = f.get("decisao") === "agendar";
      let quando = "";
      let confirmar: { convId: string; texto: string } | null = null;
      await alterar((d, ctx) => {
        const msg = d.messages.find((x) => x.id === String(f.get("id")));
        if (!msg?.acao || msg.acao.estado !== "pendente") return;
        if (!agendar) { msg.acao.estado = "dispensado"; return; }
        const conv = d.conversations.find((c) => c.id === msg.conversationId);
        if (!conv) throw new Error("Conversa não encontrada.");
        let clientId = conv.clientId;
        if (!clientId) {
          const agora = new Date().toISOString();
          const tel = conv.canal === "whatsapp" && !conv.identificador.startsWith("lid:") ? conv.identificador : undefined;
          clientId = uid("cl");
          d.clients.unshift({ id: clientId, companyId: d.company.id, nome: conv.nomeExibicao || "Novo contato", whatsapp: tel, origem: conv.canal, responsavelId: ctx.userId, etiquetas: [], identidades: [{ canal: conv.canal, identificador: conv.identificador }], notas: "", consentimentoMarketing: false, criadoEm: agora, atualizadoEm: agora, arquivado: false, ultimoAtendimento: null });
          conv.clientId = clientId;
        }
        const ag = criarAgendamento(d, { id: ctx.userId, nome: d.members.find((x) => x.id === ctx.userId)?.nome ?? "Equipe" }, clientId, msg.acao.inicio, msg.acao.serviceIds, true, "Agendado pela conversa");
        msg.acao.estado = "agendado"; msg.acao.appointmentId = ag.id;
        quando = horarioTexto(msg.acao.inicio, d.company.fuso);
        confirmar = { convId: conv.id, texto: textoConfirmacaoAgendamento(d, d.clients.find((c) => c.id === clientId)?.nome ?? conv.nomeExibicao ?? "", msg.acao.inicio, msg.acao.serviceIds) };
      }, agendar ? { acao: "Agendamento criado", detalhes: "Pedido de horário da conversa" } : undefined);
      // A assistente confirma o horário para o cliente.
      let avisado = false;
      const conf = confirmar as { convId: string; texto: string } | null;
      if (conf) {
        try {
          const ctx = await contexto();
          const conv = ctx.data.conversations.find((c) => c.id === conf.convId);
          const canal = conv && ctx.data.channels.find((c) => c.canal === conv.canal);
          let externalId: string | undefined;
          if (conv && canal?.estado === "conectado") {
            if (conv.canal === "whatsapp" && canal.contaId === "qr") { await waEnqueue(ctx.companyId, conv.identificador, conf.texto); avisado = true; }
            else if (canal.contaId && !foraDaJanela(conv.canal, [...ctx.data.messages].reverse().find((m) => m.conversationId === conv.id && m.autor === "cliente")?.criadoEm)) {
              const token = (await getSecrets(ctx.companyId))[SECRET[conv.canal]];
              if (token) { externalId = await sendText(conv.canal, canal.contaId, token, conv.identificador, conf.texto); avisado = true; }
            }
            if (avisado) await ingest({ companyId: ctx.companyId, canal: conv.canal, ident: conv.identificador, texto: conf.texto, externalId, autor: "ia", convPatch: { naoLidas: 0 } });
          }
        } catch { avisado = false; }
      }
      return ir(req, voltar, { ok: agendar ? `Agendado para ${quando}. ${avisado ? "A confirmação foi enviada ao cliente." : "Já está na Agenda e no Funil."}` : "Pedido dispensado." });
    }
  } catch (e) {
    unstable_rethrow(e); // redirecionamentos (ex.: sessão expirada) seguem normalmente
    return ir(req, voltar, { erro: (e as Error).message.slice(0, 200) || "Não foi possível concluir." });
  }
  return ir(req, voltar, { erro: "Ação desconhecida." });
}
