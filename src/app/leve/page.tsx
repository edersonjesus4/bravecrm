// Início da versão leve: o essencial do dia.
import { contexto, horaF, diaIsoF, brlF } from "@/lib/server/leve";
import { Avisos, Rodape, Topo } from "./ui";

export const dynamic = "force-dynamic";

export default async function InicioLeve({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const ctx = await contexto();
  const d = ctx.data;
  const hoje = diaIsoF(new Date().toISOString(), ctx.fuso);
  const nome = (id: string) => d.clients.find((c) => c.id === id)?.nome ?? "Cliente";
  const agenda = d.appointments.filter((a) => a.status !== "cancelado" && diaIsoF(a.inicio, ctx.fuso) === hoje).sort((a, b) => a.inicio.localeCompare(b.inicio));
  const retornos = d.followUps.filter((f) => f.status === "pendente" && diaIsoF(f.prazo, ctx.fuso) <= hoje);
  const aguardando = d.conversations.filter((c) => c.status === "aguardando" || c.naoLidas > 0);
  const pedidos = d.messages.filter((m) => m.acao?.tipo === "agendar" && m.acao.estado === "pendente");
  const membro = d.members.find((m) => m.id === ctx.userId);

  return (
    <>
      <Topo ctx={ctx} ativo="/leve" />
      <main className="lv-conteudo">
        <Avisos sp={sp} />
        <h1>Olá, {membro?.nome.split(" ")[0] ?? ""}!</h1>
        <div className="lv-colunas">
          <a className="lv-card escuro" href="/leve/agenda" style={{ textDecoration: "none" }}><div>Atendimentos hoje</div><div className="lv-num">{agenda.length}</div><div style={{ color: "#c9c4cf" }}>{brlF(agenda.reduce((t, a) => t + a.itens.reduce((s, i) => s + i.preco, 0), 0))} previstos</div></a>
          <a className="lv-card" href="/leve/conversas" style={{ textDecoration: "none", color: "#201d26" }}><div>Conversas esperando</div><div className="lv-num">{aguardando.length}</div><div className="lv-pequeno">{pedidos.length} pedido(s) de horário para confirmar</div></a>
          <div className="lv-card"><div>Retornos para hoje</div><div className="lv-num">{retornos.length}</div><div className="lv-pequeno">follow-ups pendentes</div></div>
        </div>

        <section className="lv-card">
          <h2>Agenda de hoje</h2>
          {agenda.map((a) => (
            <div key={a.id} className="lv-linha">
              <div><b>{horaF(a.inicio, ctx.fuso)} · {nome(a.clientId)}</b><div className="lv-pequeno">{a.itens.map((i) => i.nome).join(" + ")}</div></div>
              <span className={`lv-chip ${a.status === "confirmado" ? "ok" : a.status === "concluido" ? "" : "alerta"}`}>{a.status === "confirmado" ? "Confirmado" : a.status === "concluido" ? "Concluído" : "A confirmar"}</span>
            </div>
          ))}
          {!agenda.length && <p className="lv-pequeno">Nenhum atendimento hoje.</p>}
        </section>

        <section className="lv-card">
          <h2>Retornos (follow-ups)</h2>
          {retornos.map((f) => (
            <div key={f.id} className="lv-linha">
              <div><b>{nome(f.clientId)}</b><div className="lv-pequeno">{f.titulo}</div></div>
              <form method="post" action="/leve/acao"><input type="hidden" name="op" value="followup" /><input type="hidden" name="id" value={f.id} /><input type="hidden" name="voltar" value="/leve" /><button className="lv-btn pequeno" type="submit">Feito</button></form>
            </div>
          ))}
          {!retornos.length && <p className="lv-pequeno">Nenhum retorno pendente para hoje.</p>}
        </section>
      </main>
      <Rodape ctx={ctx} />
    </>
  );
}
