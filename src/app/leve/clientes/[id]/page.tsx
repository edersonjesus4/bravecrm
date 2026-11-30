// Ficha do cliente na versão leve.
import { notFound } from "next/navigation";
import { contexto, horaF, diaF, brlF, telF } from "@/lib/server/leve";
import { diasSemAtendimento, ultimoAtendimentoDe } from "@/lib/domain";
import { Avisos, Rodape, Topo } from "../../ui";

export const dynamic = "force-dynamic";

export default async function ClienteLeve({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { id } = await params;
  const sp = await searchParams;
  const ctx = await contexto();
  const d = ctx.data;
  const c = d.clients.find((x) => x.id === decodeURIComponent(id));
  if (!c) notFound();
  const tipo = (sid: string) => d.stages.find((s) => s.id === sid);
  const op = d.opportunities.filter((o) => o.clientId === c.id && !o.arquivada).sort((a, b) => b.atualizadoEm.localeCompare(a.atualizadoEm))[0];
  const proximos = d.appointments.filter((a) => a.clientId === c.id && a.status !== "cancelado" && a.status !== "concluido").sort((a, b) => a.inicio.localeCompare(b.inicio));
  const registros = d.records.filter((r) => r.clientId === c.id).sort((a, b) => (b.data ?? "").localeCompare(a.data ?? "")).slice(0, 10);
  const hist = d.timeline.filter((t) => t.clientId === c.id).slice(0, 12);
  const ult = ultimoAtendimentoDe(c);
  const conv = d.conversations.find((x) => x.clientId === c.id);

  return (
    <>
      <Topo ctx={ctx} ativo="/leve/clientes" />
      <main className="lv-conteudo">
        <Avisos sp={sp} />
        <p><a href="/leve/clientes">‹ Voltar aos clientes</a></p>
        <h1 style={{ marginBottom: 4 }}>{c.nome}</h1>
        <p className="lv-pequeno" style={{ marginBottom: 12 }}>{telF(c.whatsapp)}{c.etiquetas.length ? ` · ${c.etiquetas.join(", ")}` : ""}{conv && <> · <a href={`/leve/conversas/${encodeURIComponent(conv.id)}`}>abrir conversa</a></>}</p>
        <div className="lv-colunas">
          <section className="lv-card">
            <h2>Resumo</h2>
            <div className="lv-linha"><div>Etapa no funil</div><b>{op ? tipo(op.stageId)?.nome ?? "—" : "Sem oportunidade"}</b></div>
            <div className="lv-linha"><div>Valor</div><b>{op ? brlF(op.valor) : "—"}</b></div>
            {op?.interesseIa && <div className="lv-linha"><div>Interesse (IA)</div><b>{op.interesseIa.servico}</b></div>}
            <div className="lv-linha"><div>Último atendimento</div><b>{ult ? `${diaF(ult, ctx.fuso)} · ${diasSemAtendimento(c)} dias` : "Ainda não"}</b></div>
            {c.notas && <p className="lv-pequeno" style={{ whiteSpace: "pre-wrap", marginTop: 8 }}>{c.notas}</p>}
          </section>
          <section className="lv-card">
            <h2>Próximos agendamentos</h2>
            {proximos.map((a) => <div key={a.id} className="lv-linha"><div><b>{diaF(a.inicio, ctx.fuso)} às {horaF(a.inicio, ctx.fuso)}</b><div className="lv-pequeno">{a.itens.map((i) => i.nome).join(" + ")}</div></div></div>)}
            {!proximos.length && <p className="lv-pequeno">Nenhum agendamento futuro. <a href="/leve/agenda">Agendar</a></p>}
          </section>
        </div>
        <section className="lv-card">
          <h2>Atendimentos realizados</h2>
          {registros.map((r) => <div key={r.id} className="lv-linha"><div>{r.data ? diaF(r.data, ctx.fuso) : "Data não registrada"} · {r.servicos.join(" + ")}</div><b>{brlF(r.valor)}</b></div>)}
          {!registros.length && <p className="lv-pequeno">Nenhum atendimento registrado.</p>}
        </section>
        <section className="lv-card">
          <h2>Histórico</h2>
          {hist.map((t) => <div key={t.id} className="lv-linha"><div>{t.texto}<div className="lv-pequeno">{t.quando ? `${diaF(t.quando, ctx.fuso)} ${horaF(t.quando, ctx.fuso)}` : "Data não registrada"} · {t.autor}</div></div></div>)}
          {!hist.length && <p className="lv-pequeno">Sem eventos.</p>}
        </section>
      </main>
      <Rodape ctx={ctx} />
    </>
  );
}
