// Uma conversa na versão leve: mensagens, responder, ligar/desligar IA e confirmar pedido de horário.
import { notFound } from "next/navigation";
import { contexto, horaF, diaF, telF } from "@/lib/server/leve";
import { conversationClient } from "@/lib/chat";
import { horarioTexto } from "@/lib/agenda-rules";
import { Avisos, Rodape, Topo } from "../../ui";

export const dynamic = "force-dynamic";

export default async function ConversaLeve({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { id } = await params;
  const sp = await searchParams;
  const ctx = await contexto();
  const d = ctx.data;
  const conv = d.conversations.find((c) => c.id === decodeURIComponent(id));
  if (!conv) notFound();
  const cli = conversationClient(d.clients, conv);
  const msgs = d.messages.filter((m) => m.conversationId === conv.id).slice(-60);
  const voltar = `/leve/conversas/${encodeURIComponent(conv.id)}`;
  const canal = d.channels.find((c) => c.canal === conv.canal);

  return (
    <>
      <Topo ctx={ctx} ativo="/leve/conversas" />
      <main className="lv-conteudo">
        <Avisos sp={sp} />
        <p><a href="/leve/conversas">‹ Voltar às conversas</a> · <a href={voltar}>Atualizar</a></p>
        <h1 style={{ marginBottom: 4 }}>{cli?.nome ?? conv.nomeExibicao}</h1>
        <p className="lv-pequeno" style={{ marginBottom: 10 }}>{telF(conv.identificador)} · {conv.iaAutomatica ? "IA atendendo" : "Atendimento da equipe"}{cli && <> · <a href={`/leve/clientes/${encodeURIComponent(cli.id)}`}>ver ficha</a></>}</p>
        <form method="post" action="/leve/acao" style={{ marginBottom: 12 }}>
          <input type="hidden" name="op" value="ia" /><input type="hidden" name="id" value={conv.id} /><input type="hidden" name="voltar" value={voltar} />
          <input type="hidden" name="ligar" value={conv.iaAutomatica ? "0" : "1"} />
          <button className={`lv-btn pequeno ${conv.iaAutomatica ? "leve" : ""}`} type="submit">{conv.iaAutomatica ? "Desligar a IA (eu atendo)" : "Ligar a IA nesta conversa"}</button>
        </form>

        <section className="lv-card lv-msgs lv-clear">
          {msgs.map((m) => m.acao?.tipo === "agendar" ? (
            <div key={m.id} className="lv-sug">
              <b>{m.acao.estado === "agendado" ? "Agendado" : m.acao.estado === "dispensado" ? "Pedido dispensado" : "Cliente pediu"}: {horarioTexto(m.acao.inicio, ctx.fuso)}</b>
              <div className="lv-pequeno">Só a equipe vê esta mensagem.</div>
              {m.acao.estado === "pendente" && (
                <div style={{ marginTop: 6 }}>
                  <form method="post" action="/leve/acao" style={{ display: "inline" }}><input type="hidden" name="op" value="sugestao" /><input type="hidden" name="id" value={m.id} /><input type="hidden" name="decisao" value="agendar" /><input type="hidden" name="voltar" value={voltar} /><button className="lv-btn pequeno escuro" type="submit">Agendar este dia e hora</button></form>
                  <form method="post" action="/leve/acao" style={{ display: "inline" }}><input type="hidden" name="op" value="sugestao" /><input type="hidden" name="id" value={m.id} /><input type="hidden" name="decisao" value="dispensar" /><input type="hidden" name="voltar" value={voltar} /><button className="lv-btn pequeno leve" type="submit">Dispensar</button></form>
                </div>
              )}
            </div>
          ) : (
            <div key={m.id} className={`lv-msg ${m.autor === "cliente" ? "cliente" : m.autor === "sistema" ? "sistema" : "equipe"}`}>
              {m.anexo && <div className="lv-pequeno">Anexo: {m.anexo.nome}</div>}
              {m.texto}
              {m.autor !== "sistema" && <small>{m.autor === "ia" ? "Assistente virtual · " : m.autor === "humano" ? `${m.autorNome ?? "Equipe"} · ` : ""}{diaF(m.criadoEm, ctx.fuso)} {horaF(m.criadoEm, ctx.fuso)}</small>}
            </div>
          ))}
          {!msgs.length && <p className="lv-pequeno">Sem mensagens.</p>}
        </section>

        <form className="lv-card" method="post" action="/leve/acao">
          <input type="hidden" name="op" value="responder" /><input type="hidden" name="id" value={conv.id} /><input type="hidden" name="voltar" value={voltar} />
          <label className="lv-campo"><span>Sua resposta</span><textarea name="texto" maxLength={4000} required placeholder="Digite sua mensagem" /></label>
          <button className="lv-btn escuro" type="submit">Enviar</button>
          {canal?.estado !== "conectado" && <p className="lv-pequeno">Canal não conectado: a mensagem fica registrada só no CRM.</p>}
          <p className="lv-pequeno">Ao responder, a IA pausa nesta conversa (você assume o atendimento).</p>
        </form>
      </main>
      <Rodape ctx={ctx} />
    </>
  );
}
