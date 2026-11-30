// Agenda da versão leve: dia a dia, com confirmar/concluir/cancelar e novo agendamento.
import { contexto, horaF, diaIsoF, brlF } from "@/lib/server/leve";
import { Avisos, Rodape, Topo } from "../ui";

export const dynamic = "force-dynamic";

function somar(dia: string, n: number) {
  const [y, m, d] = dia.split("-").map(Number);
  const x = new Date(Date.UTC(y!, m! - 1, d! + n, 12));
  return x.toISOString().slice(0, 10);
}

export default async function AgendaLeve({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const ctx = await contexto();
  const d = ctx.data;
  const hoje = diaIsoF(new Date().toISOString(), ctx.fuso);
  const dia = /^\d{4}-\d{2}-\d{2}$/.test(sp.dia ?? "") ? sp.dia! : hoje;
  const [y, m, dd] = dia.split("-").map(Number);
  const tituloBruto = new Date(Date.UTC(y!, m! - 1, dd!, 12)).toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long", timeZone: "UTC" });
  const titulo = tituloBruto.charAt(0).toUpperCase() + tituloBruto.slice(1);
  const lista = d.appointments.filter((a) => diaIsoF(a.inicio, ctx.fuso) === dia).sort((a, b) => a.inicio.localeCompare(b.inicio));
  const bloqueios = (d.indisponibilidades ?? []).filter((u) => dia >= u.inicio && dia <= u.fim);
  const nome = (id: string) => d.clients.find((c) => c.id === id)?.nome ?? "Cliente";
  const voltar = `/leve/agenda?dia=${dia}`;
  const clientes = d.clients.filter((c) => !c.arquivado).sort((a, b) => a.nome.localeCompare(b.nome)).slice(0, 400);

  return (
    <>
      <Topo ctx={ctx} ativo="/leve/agenda" />
      <main className="lv-conteudo">
        <Avisos sp={sp} />
        <h1>{titulo}</h1>
        <p>
          <a className="lv-btn leve pequeno" href={`/leve/agenda?dia=${somar(dia, -1)}`}>‹ Dia anterior</a>
          <a className="lv-btn leve pequeno" href="/leve/agenda">Hoje</a>
          <a className="lv-btn leve pequeno" href={`/leve/agenda?dia=${somar(dia, 1)}`}>Próximo dia ›</a>
        </p>
        <form method="get" action="/leve/agenda" className="lv-card" style={{ padding: 12 }}>
          <label className="lv-campo" style={{ marginBottom: 6 }}><span>Ir para a data</span><input type="date" name="dia" defaultValue={dia} /></label>
          <button className="lv-btn leve pequeno" type="submit">Abrir</button>
        </form>
        {bloqueios.map((u) => <p key={u.id} className="lv-aviso info">Indisponível {u.horaInicio ? `das ${u.horaInicio} às ${u.horaFim}` : "o dia todo"}: {u.motivo}</p>)}

        <section className="lv-card">
          <h2>Atendimentos ({lista.filter((a) => a.status !== "cancelado").length})</h2>
          {lista.map((a) => (
            <div key={a.id} className="lv-linha" style={{ display: "block" }}>
              <div><b>{horaF(a.inicio, ctx.fuso)} · {nome(a.clientId)}</b> <span className={`lv-chip ${a.status === "confirmado" ? "ok" : a.status === "cancelado" ? "erro" : a.status === "concluido" ? "" : "alerta"}`}>{{ agendado: "A confirmar", confirmado: "Confirmado", concluido: "Concluído", cancelado: "Cancelado" }[a.status]}</span>
                <div className="lv-pequeno">{a.itens.map((i) => i.nome).join(" + ")} · {brlF(a.itens.reduce((t, i) => t + i.preco, 0))}</div>
              </div>
              {a.status !== "concluido" && a.status !== "cancelado" && (
                <div style={{ marginTop: 6 }}>
                  {(["confirmado", "concluido", "cancelado"] as const).filter((st) => st !== a.status).map((st) => (
                    <form key={st} method="post" action="/leve/acao" style={{ display: "inline" }}>
                      <input type="hidden" name="op" value="status" /><input type="hidden" name="id" value={a.id} /><input type="hidden" name="status" value={st} /><input type="hidden" name="voltar" value={voltar} />
                      <button className={`lv-btn pequeno ${st === "cancelado" ? "perigo" : st === "concluido" ? "escuro" : ""}`} type="submit">{st === "confirmado" ? "Confirmar" : st === "concluido" ? "Concluir atendimento" : "Cancelar"}</button>
                    </form>
                  ))}
                </div>
              )}
            </div>
          ))}
          {!lista.length && <p className="lv-pequeno">Nenhum atendimento neste dia.</p>}
        </section>

        <form className="lv-card" method="post" action="/leve/acao">
          <h2>Novo agendamento</h2>
          <input type="hidden" name="op" value="agendar" /><input type="hidden" name="voltar" value={voltar} />
          <label className="lv-campo"><span>Cliente</span><select name="clientId" required defaultValue=""><option value="" disabled>Escolha o cliente</option>{clientes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></label>
          <label className="lv-campo"><span>Serviço</span><select name="serviceId" defaultValue=""><option value="">Atendimento (60 min)</option>{d.services.filter((s) => s.ativo).map((s) => <option key={s.id} value={s.id}>{s.nome} · {brlF(s.preco)}</option>)}</select></label>
          <label className="lv-campo"><span>Data</span><input type="date" name="dia" defaultValue={dia} required /></label>
          <label className="lv-campo"><span>Horário</span><input type="time" name="hora" defaultValue="10:00" required /></label>
          <label className="lv-campo" style={{ fontWeight: 400 }}><input type="checkbox" name="forcar" value="1" /> Agendar mesmo se houver conflito ou indisponibilidade</label>
          <button className="lv-btn escuro" type="submit">Agendar</button>
        </form>
      </main>
      <Rodape ctx={ctx} />
    </>
  );
}
