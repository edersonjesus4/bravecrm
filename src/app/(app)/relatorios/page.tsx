"use client";
// Relatórios avançados: origem dos clientes, conversão por canal, ticket médio, retorno, rankings e satisfação.
import { useMemo, useState } from "react";
import { useStore } from "@/lib/store";
import { brl } from "@/lib/domain";

type Periodo = 30 | 90 | 365;

function Barras({ itens, formato = (v: number) => String(v) }: { itens: { rotulo: string; valor: number; extra?: string }[]; formato?: (v: number) => string }) {
  const max = Math.max(1, ...itens.map((i) => i.valor));
  if (!itens.length) return <p className="small muted">Sem dados no período.</p>;
  return (
    <ul className="rel-barras">
      {itens.map((i) => (
        <li key={i.rotulo}>
          <span className="rel-rotulo">{i.rotulo}</span>
          <span className="rel-trilho"><span style={{ width: `${(i.valor / max) * 100}%` }} /></span>
          <span className="rel-valor">{formato(i.valor)}{i.extra ? <small className="muted"> · {i.extra}</small> : null}</span>
        </li>
      ))}
    </ul>
  );
}

const ORIGEM: Record<string, string> = { whatsapp: "WhatsApp", instagram: "Instagram", facebook: "Facebook", tiktok: "TikTok", importacao: "Importação", manual: "Cadastro manual", indicacao: "Indicação" };

export default function Relatorios() {
  const s = useStore();
  const d = s.data!;
  const [dias, setDias] = useState<Periodo>(90);
  const r = useMemo(() => {
    const desde = Date.now() - dias * 86_400_000;
    const noPeriodo = (iso?: string | null) => !!iso && new Date(iso).getTime() >= desde;
    const clientes = d.clients.filter((c) => noPeriodo(c.criadoEm));
    const origem = new Map<string, number>();
    for (const c of clientes) { const k = ORIGEM[c.origem ?? ""] ?? (c.origem ? c.origem : "Não informado"); origem.set(k, (origem.get(k) ?? 0) + 1); }
    const tipo = (id: string) => d.stages.find((s) => s.id === id)?.tipo;
    const porCanal = new Map<string, { leads: number; ganhos: number }>();
    for (const o of d.opportunities.filter((o) => noPeriodo(o.criadoEm))) {
      const c = d.clients.find((x) => x.id === o.clientId);
      const k = ORIGEM[c?.origem ?? ""] ?? (c?.origem || "Não informado");
      const v = porCanal.get(k) ?? { leads: 0, ganhos: 0 };
      v.leads++; if (tipo(o.stageId) === "concluido") v.ganhos++;
      porCanal.set(k, v);
    }
    const registros = d.records.filter((x) => noPeriodo(x.data));
    const receita = registros.reduce((t, x) => t + x.valor, 0);
    const ticket = registros.length ? receita / registros.length : 0;
    const porCliente = new Map<string, number>();
    for (const x of d.records) porCliente.set(x.clientId, (porCliente.get(x.clientId) ?? 0) + 1);
    const atendidos = new Set(registros.map((x) => x.clientId));
    const voltaram = [...atendidos].filter((id) => (porCliente.get(id) ?? 0) >= 2).length;
    const servicos = new Map<string, { qtd: number; valor: number }>();
    for (const x of registros) for (const nome of x.servicos) { const v = servicos.get(nome) ?? { qtd: 0, valor: 0 }; v.qtd++; v.valor += x.valor / Math.max(1, x.servicos.length); servicos.set(nome, v); }
    const atendentes = new Map<string, { qtd: number; valor: number }>();
    for (const a of d.appointments.filter((a) => a.status === "concluido" && noPeriodo(a.inicio))) {
      const nome = d.members.find((m) => m.id === a.responsavelId)?.nome ?? "Sem responsável";
      const v = atendentes.get(nome) ?? { qtd: 0, valor: 0 };
      v.qtd++; v.valor += a.itens.reduce((t, i) => t + i.preco, 0);
      atendentes.set(nome, v);
    }
    const notas = d.appointments.filter((a) => a.pesquisa?.nota != null && noPeriodo(a.pesquisa.respondidaEm)).map((a) => a.pesquisa!.nota!);
    const promotores = notas.filter((n) => n >= 9).length, detratores = notas.filter((n) => n <= 6).length;
    const nps = notas.length ? Math.round(((promotores - detratores) / notas.length) * 100) : null;
    const lembretes = d.appointments.filter((a) => a.lembrete && noPeriodo(a.lembrete.enviadoEm));
    return {
      novos: clientes.length, receita, ticket, atendimentos: registros.length,
      retorno: atendidos.size ? Math.round((voltaram / atendidos.size) * 100) : null,
      origem: [...origem].map(([rotulo, valor]) => ({ rotulo, valor })).sort((a, b) => b.valor - a.valor),
      canal: [...porCanal].map(([rotulo, v]) => ({ rotulo, valor: v.leads ? Math.round((v.ganhos / v.leads) * 100) : 0, extra: `${v.ganhos}/${v.leads} leads` })).sort((a, b) => b.valor - a.valor),
      servicos: [...servicos].map(([rotulo, v]) => ({ rotulo, valor: v.valor, extra: `${v.qtd}x` })).sort((a, b) => b.valor - a.valor).slice(0, 10),
      atendentes: [...atendentes].map(([rotulo, v]) => ({ rotulo, valor: v.valor, extra: `${v.qtd} atendimento(s)` })).sort((a, b) => b.valor - a.valor),
      nps, notas: notas.length, media: notas.length ? (notas.reduce((t, n) => t + n, 0) / notas.length).toFixed(1) : null,
      lembretes: lembretes.length, confirmaram: lembretes.filter((a) => a.lembrete?.resposta === "confirmou").length,
    };
  }, [d, dias]);

  return (
    <>
      <div className="page-head">
        <div><h1>Relatórios</h1><p>Como seu negócio está indo: de onde vêm os clientes, o que mais vende e o quanto eles voltam.</p></div>
        <div className="segmented" role="group" aria-label="Período">
          {([30, 90, 365] as Periodo[]).map((p) => <button key={p} aria-pressed={dias === p} onClick={() => setDias(p)}>{p === 365 ? "12 meses" : `${p} dias`}</button>)}
        </div>
      </div>
      <div className="grid g-4 rel-kpis">
        <div className="card"><span className="small muted">Faturamento</span><b className="metric-sm">{brl(r.receita)}</b><span className="small muted">{r.atendimentos} atendimento(s)</span></div>
        <div className="card"><span className="small muted">Ticket médio</span><b className="metric-sm">{brl(r.ticket)}</b></div>
        <div className="card"><span className="small muted">Clientes novos</span><b className="metric-sm">{r.novos}</b></div>
        <div className="card"><span className="small muted">Taxa de retorno</span><b className="metric-sm">{r.retorno == null ? "—" : `${r.retorno}%`}</b><span className="small muted">atendidos que já voltaram</span></div>
      </div>
      <div className="grid g-2" style={{ marginTop: 18 }}>
        <section className="card"><h2>Origem dos clientes novos</h2><Barras itens={r.origem} /></section>
        <section className="card"><h2>Conversão por canal</h2><Barras itens={r.canal} formato={(v) => `${v}%`} /></section>
        <section className="card"><h2>Serviços que mais faturam</h2><Barras itens={r.servicos} formato={brl} /></section>
        <section className="card"><h2>Ranking da equipe</h2><Barras itens={r.atendentes} formato={brl} /></section>
        <section className="card"><h2>Satisfação (NPS)</h2>
          {r.nps == null ? <p className="small muted">Ainda sem respostas. Ligue a pesquisa em Configurações › Recursos.</p>
            : <div className="rel-nps"><b>{r.nps}</b><span className="small muted">NPS · média {r.media} · {r.notas} resposta(s)</span></div>}
        </section>
        <section className="card"><h2>Lembretes de horário</h2>
          {r.lembretes ? <div className="rel-nps"><b>{Math.round((r.confirmaram / r.lembretes) * 100)}%</b><span className="small muted">confirmaram · {r.confirmaram} de {r.lembretes} lembrete(s)</span></div> : <p className="small muted">Nenhum lembrete enviado no período.</p>}
        </section>
      </div>
    </>
  );
}
