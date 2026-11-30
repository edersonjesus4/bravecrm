"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Flame } from "lucide-react";
import { MascoteDaPessoa } from "@/components/mascote-pessoa";
import { brl, calcularIndicadores, dataLonga, duracaoTexto, hora, producaoPorPeriodo } from "@/lib/domain";
import { useStore } from "@/lib/store";
import { CANAL_INFO, I } from "@/components/icons";
import { useOverlay } from "@/components/overlays";
import { Avatar, Empty } from "@/components/ui";
import { Mascote } from "@/components/mascote";
import { ResumoRedes } from "@/components/resumo-redes";
import type { Canal } from "@/lib/types";

type Periodo = "7d" | "30d" | "90d";

function saudacao() {
  const h = new Date().getHours();
  return h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite";
}

function LineChart({ serie }: { serie: { rotulo: string; valor: number }[] }) {
  const W = 520, H = 200, P = 28;
  const max = Math.max(1, ...serie.map((s) => s.valor));
  const pts = serie.map((s, i) => [P + (i * (W - 2 * P)) / Math.max(1, serie.length - 1), H - P - (s.valor / max) * (H - 2 * P)] as const);
  const path = pts.map((p, i) => {
    if (i === 0) return `M${p[0]},${p[1]}`;
    const prev = pts[i - 1]!;
    const cx = (prev[0] + p[0]) / 2;
    return `C${cx},${prev[1]} ${cx},${p[1]} ${p[0]},${p[1]}`;
  }).join(" ");
  const area = `${path} L${pts.at(-1)![0]},${H - P} L${pts[0]![0]},${H - P} Z`;
  const step = Math.ceil(serie.length / 7);
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Receita por período: ${serie.map((s) => `${s.rotulo} ${brl(s.valor)}`).join(", ")}`}>
      <defs>
        <linearGradient id="gradArea" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="#D6C9F4" stopOpacity="0.75" />
          <stop offset="100%" stopColor="#D6C9F4" stopOpacity="0" />
        </linearGradient>
      </defs>
      {[0, 0.5, 1].map((f) => <line key={f} className="grid-line" x1={P} x2={W - P} y1={P + f * (H - 2 * P)} y2={P + f * (H - 2 * P)} />)}
      <path className="area" d={area} />
      <path className="line" d={path} style={{ ["--len" as string]: 2000 }} />
      {pts.map((p, i) => (i % step === 0 || i === pts.length - 1) && <text key={i} x={p[0]} y={H - 6} textAnchor="middle">{serie[i]!.rotulo}</text>)}
      {pts.map((p, i) => serie[i]!.valor > 0 && <circle key={"c" + i} cx={p[0]} cy={p[1]} r="4" fill="var(--card-solid)" stroke="var(--plum)" strokeWidth="2" />)}
    </svg>
  );
}

function Ring({ valor }: { valor: number | null }) {
  const r = 52, c = 2 * Math.PI * r;
  const v = valor ?? 0;
  return (
    <div style={{ position: "relative", width: 132, height: 132 }}>
      <svg className="ring" width="132" height="132" viewBox="0 0 132 132" aria-hidden="true">
        <circle className="track" cx="66" cy="66" r={r} />
        <circle className="val" cx="66" cy="66" r={r} strokeDasharray={`${v * c} ${c}`} />
      </svg>
      <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", textAlign: "center" }}>
        <div><b style={{ fontFamily: "var(--heading)", fontSize: 28 }}>{valor === null ? "—" : `${Math.round(v * 100)}%`}</b><br /><span className="small muted">conversão</span></div>
      </div>
    </div>
  );
}

/** Produção em reais (semana a semana ou mês a mês), funil a qualificar e interesses detectados pela IA. */
function Producao() {
  const s = useStore();
  const { open } = useOverlay();
  const d = s.data!;
  const [modo, setModo] = useState<"semana" | "mes">("mes");
  const [foco, setFoco] = useState<number | null>(null);
  const serie = useMemo(() => producaoPorPeriodo(d, modo, modo === "mes" ? 12 : 12), [d, modo]);
  const atual = serie[foco ?? serie.length - 1]!;
  const anterior = serie[(foco ?? serie.length - 1) - 1];
  const variacao = anterior && anterior.realizado > 0 ? (atual.realizado - anterior.realizado) / anterior.realizado : null;
  const max = Math.max(1, ...serie.map((b) => b.realizado + b.agendado));
  const tipo = (id: string) => d.stages.find((x) => x.id === id)?.tipo;
  const ativos = new Set(d.clients.filter((c) => !c.arquivado).map((c) => c.id));
  const abertas = d.opportunities.filter((o) => !o.arquivada && ativos.has(o.clientId) && (tipo(o.stageId) === "aberta" || tipo(o.stageId) === "agendamento"));
  const qualificar = abertas.reduce((t, o) => t + o.valor, 0);
  const interesses = abertas.filter((o) => o.interesseIa).sort((a, b) => b.interesseIa!.quando.localeCompare(a.interesseIa!.quando));
  const quentes = d.clients.filter((c) => !c.arquivado && c.temperatura === "quente").length;
  const ticket = atual.atendimentos ? atual.realizado / atual.atendimentos : 0;

  return (
    <section className="card producao" style={{ marginTop: 18 }} aria-labelledby="prod-t">
      <div className="card-head wrap">
        <div><h2 id="prod-t">Produção em reais</h2><span className="small muted">Atendimentos concluídos e registrados (inclui o que for lançado na Carteira)</span></div>
        <div className="segmented" role="group" aria-label="Agrupar por">
          <button aria-pressed={modo === "semana"} onClick={() => { setModo("semana"); setFoco(null); }}>Semana a semana</button>
          <button aria-pressed={modo === "mes"} onClick={() => { setModo("mes"); setFoco(null); }}>Mês a mês</button>
        </div>
      </div>
      <div className="producao-grid">
        <div className="stack" style={{ gap: 14 }}>
          <div>
            <span className="small muted">{modo === "mes" ? "Mês" : "Semana de"} {atual.rotulo}{foco === null ? " (atual)" : ""}</span>
            <div className="metric" style={{ fontSize: "clamp(30px, 4vw, 44px)" }}>{brl(atual.realizado)}</div>
            <span className="small">{variacao === null ? "Sem base de comparação" : <span className={variacao >= 0 ? "txt-ok" : "txt-err"}>{variacao >= 0 ? "▲" : "▼"} {Math.abs(Math.round(variacao * 100))}% vs. período anterior</span>}</span>
          </div>
          <div className="grid g-2" style={{ gap: 8 }}>
            <div className="kpi-mini"><span className="small muted">Atendimentos</span><b>{atual.atendimentos}</b></div>
            <div className="kpi-mini"><span className="small muted">Ticket médio</span><b style={{ fontSize: 18 }}>{brl(ticket)}</b></div>
            <div className="kpi-mini"><span className="small muted">Agendado no período</span><b style={{ fontSize: 18 }}>{brl(atual.agendado)}</b></div>
            <Link href="/funil" className="kpi-mini hoverable" style={{ textDecoration: "none" }}><span className="small muted">No funil p/ qualificar</span><b style={{ fontSize: 18 }}>{brl(qualificar)}</b><span className="small muted">{abertas.length} oportunidade(s)</span></Link>
          </div>
        </div>
        <div className="prod-bars" role="list" aria-label="Produção por período">
          {serie.map((b, i) => (
            <button key={b.rotulo + i} role="listitem" className={`prod-bar${(foco ?? serie.length - 1) === i ? " on" : ""}`} onClick={() => setFoco(i === serie.length - 1 ? null : i)}
              aria-label={`${b.rotulo}: ${brl(b.realizado)} realizado, ${brl(b.agendado)} agendado`}>
              <span className="prod-stack">
                {b.agendado > 0 && <span className="prod-ag" style={{ height: `${(b.agendado / max) * 100}%` }} />}
                <span className="prod-ok" style={{ height: `${(b.realizado / max) * 100}%`, animationDelay: `${i * 0.03}s` }} />
              </span>
              <small>{b.rotulo}</small>
            </button>
          ))}
          <div className="prod-legend small muted"><span><i className="dot ok" /> Realizado</span><span><i className="dot ag" /> Agendado</span></div>
        </div>
        <div className="stack" style={{ gap: 8 }}>
          <div className="row between"><b>Interesses nas conversas</b><span className="chip temp-quente" style={{ gap: 4 }}><Flame size={13} strokeWidth={2.2} aria-hidden="true" /> {quentes} quente(s)</span></div>
          {interesses.slice(0, 5).map((o) => {
            const c = d.clients.find((x) => x.id === o.clientId);
            return (
              <button key={o.id} className="day-item" style={{ gridTemplateColumns: "32px 1fr auto" }} onClick={() => c && open({ t: "ficha", id: c.id })}>
                <Avatar nome={c?.nome ?? "?"} size="sm" />
                <span style={{ minWidth: 0 }}><b style={{ display: "block", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{c?.nome}</b><small className="muted">{o.interesseIa!.servico}</small></span>
                <b className="num">{brl(o.interesseIa!.valor || o.valor)}</b>
              </button>
            );
          })}
          {!interesses.length && <p className="small muted">Quando um cliente se interessar por um serviço e um valor for apresentado na conversa, ele aparece aqui automaticamente.</p>}
        </div>
      </div>
    </section>
  );
}

export default function Painel() {
  const s = useStore();
  const { open } = useOverlay();
  const d = s.data!;
  const [periodo, setPeriodo] = useState<Periodo>("30d");
  const [calc, setCalc] = useState(false);
  const k = useMemo(() => calcularIndicadores(d, periodo), [d, periodo]);
  const hoje = new Date();
  const fila = d.followUps.filter((f) => f.status === "pendente" && new Date(f.prazo) <= new Date(new Date().setHours(23, 59, 59))).sort((a, b) => a.prazo.localeCompare(b.prazo));
  // Fila do painel: todos os retornos pendentes, do mais antigo/urgente para o mais distante.
  const proximos = d.followUps.filter((f) => f.status === "pendente" && !d.clients.find((c) => c.id === f.clientId)?.arquivado).sort((a, b) => a.prazo.localeCompare(b.prazo));
  const [verTodos, setVerTodos] = useState(false);
  const nomeCliente = (id: string) => d.clients.find((c) => c.id === id);
  const maxEtapa = Math.max(1, ...k.funil.porEtapa.map((e) => e.quantidade));

  return (
    <>
      <div className="page-head">
        <div>
          <h1>{saudacao()}, {s.me!.nome.split(" ")[0]}.</h1>
          <p>Conversas e atendimentos do {d.company.nome}.</p>
        </div>
        <div className="row wrap">
          <div className="segmented" role="group" aria-label="Período">
            {(["7d", "30d", "90d"] as Periodo[]).map((p) => <button key={p} aria-pressed={periodo === p} onClick={() => setPeriodo(p)}>{p === "7d" ? "7 dias" : p === "30d" ? "30 dias" : "90 dias"}</button>)}
          </div>
          <span className="btn btn-ghost btn-sm" style={{ cursor: "default" }}><I.cal size={16} /> {hoje.toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "short", year: "numeric" })}</span>
        </div>
      </div>

      <div className="grid g-hero stagger">
        <section className="card card-dark hero" aria-labelledby="k-ret">
          <div className="hero-mascote"><MascoteDaPessoa tamanho={190} /></div>
          <div>
            <p id="k-ret" className="eyebrow" style={{ opacity: 0.8 }}>Retornos de hoje</p>
            <div className="metric" style={{ marginTop: 6 }}>{String(fila.length).padStart(2, "0")}</div>
            <p className="small" style={{ opacity: 0.7 }}>{k.followUps.vencidas} vencidos · {k.followUps.concluidas} concluídos</p>
          </div>
          <Link href="/follow-ups" className="hero-link">Ver contatos <I.arrow size={18} /></Link>
        </section>
        <Link href="/funil" className="card card-iris hoverable" style={{ textDecoration: "none" }}>
          <div className="row"><span className="kpi-icon"><I.funnel size={16} /></span><b>Oportunidades</b></div>
          <div className="metric" style={{ marginTop: 20 }}>{String(k.funil.abertas).padStart(2, "0")}</div>
          <p className="small" style={{ marginTop: 10 }}>Em aberto no funil · {brl(k.funil.valorAberto)}</p>
        </Link>
        <Link href="/agenda" className="card hoverable" style={{ textDecoration: "none" }}>
          <div className="row"><span className="kpi-icon"><I.cal size={16} /></span><b>Atendimentos</b></div>
          <div className="metric" style={{ marginTop: 20 }}>{String(k.agenda.hoje.length).padStart(2, "0")}</div>
          <p className="small muted" style={{ marginTop: 10 }}>Agendados para hoje · {k.agenda.semana} na semana</p>
        </Link>
      </div>

      <Producao />

      <div className="grid g-main stagger" style={{ marginTop: 18 }}>
        <section className="card">
          <div className="card-head"><h2>Funil comercial</h2><span className="small muted">{k.funil.novosLeads} novos leads no período</span></div>
          <div className="bars">
            {k.funil.porEtapa.map(({ etapa, quantidade }, i) => (
              <Link key={etapa.id} href="/funil" className="bar-row" style={{ textDecoration: "none" }}>
                <span>{etapa.nome}</span>
                <span className="bar-track"><span className="bar-fill" style={{ display: "block", width: `${(quantidade / maxEtapa) * 100}%`, animationDelay: `${i * 0.08}s`, opacity: etapa.tipo === "perda" ? 0.45 : 1 }} /></span>
                <b>{quantidade}</b>
              </Link>
            ))}
          </div>
          <div className="row wrap" style={{ marginTop: 22, gap: 24 }}>
            <Ring valor={k.funil.conversao} />
            <div className="stack" style={{ gap: 6 }}>
              <span><span className="chip ok">{k.funil.ganhos} ganhos</span> <span className="chip err">{k.funil.perdas} perdas</span></span>
              <p className="small muted" style={{ maxWidth: 280 }}>
                {k.funil.conversao === null ? "Ainda não há oportunidades encerradas no período para calcular a conversão." : "Ganhos ÷ (ganhos + perdas) das oportunidades encerradas no período."}
              </p>
            </div>
          </div>
        </section>

        <section className="card">
          <div className="card-head"><h2>Agenda de hoje</h2><Link href="/agenda" className="icon-btn sm" aria-label="Abrir agenda"><I.cal size={18} /></Link></div>
          {k.agenda.hoje.length ? (
            <div className="day-list">
              {k.agenda.hoje.map((a) => {
                const c = nomeCliente(a.clientId);
                return (
                  <button key={a.id} className="day-item" onClick={() => c && open({ t: "ficha", id: c.id })}>
                    <time>{hora(a.inicio)}</time>
                    <span className="info"><b>{a.itens.map((i) => i.nome).join(" + ")}</b><small>{c?.nome} · {duracaoTexto(a.itens.reduce((t, i) => t + i.duracaoMin, 0))}</small></span>
                    <span className={`chip ${a.status === "confirmado" ? "ok" : a.status === "concluido" ? "iris" : "warn"}`}>{a.status === "confirmado" ? "Confirmado" : a.status === "concluido" ? "Concluído" : "A confirmar"}</span>
                  </button>
                );
              })}
            </div>
          ) : <Empty titulo="Nenhum atendimento hoje" texto="Os agendamentos do dia aparecem aqui." />}
          <div className="grid g-3" style={{ marginTop: 20, gap: 10 }}>
            <div className="kpi-mini"><span className="small muted">Concluídos</span><b>{k.agenda.concluidos}</b></div>
            <div className="kpi-mini"><span className="small muted">Cancelados</span><b>{k.agenda.cancelados}</b></div>
            <div className="kpi-mini"><span className="small muted">Tempo na semana</span><b style={{ fontSize: 20 }}>{duracaoTexto(k.agenda.minutosAgendados)}</b></div>
          </div>
        </section>
      </div>

      <div className="grid g-3 stagger" style={{ marginTop: 18 }}>
        <section className="card">
          <div className="card-head"><h2>Receita</h2><span className="small muted">{brl(k.receitaPeriodo)}</span></div>
          <LineChart serie={k.serieReceita} />
        </section>
        <Link href="/chat" className="card hoverable" style={{ textDecoration: "none" }}>
          <div className="card-head"><h2>Conversas</h2><span className="chip lime">{k.chat.naoLidas} não lidas</span></div>
          <div className="grid g-3" style={{ gap: 8, marginBottom: 18 }}>
            <div className="kpi-mini"><span className="small muted">Abertas</span><b>{k.chat.abertas}</b></div>
            <div className="kpi-mini"><span className="small muted">Aguardando</span><b>{k.chat.aguardando}</b></div>
            <div className="kpi-mini"><span className="small muted">Com atendente</span><b>{k.chat.humano}</b></div>
          </div>
          <div className="stack" style={{ gap: 8 }}>
            {(Object.keys(CANAL_INFO) as Canal[]).map((c) => {
              const info = CANAL_INFO[c];
              const v = k.chat.porCanal[c] ?? 0;
              return (
                <div key={c} className="row" style={{ gap: 10 }}>
                  <span className="social" style={{ width: 28, height: 28, borderRadius: 8, background: info.fundo }}><info.Logo size={15} /></span>
                  <span style={{ flex: 1 }}>{info.nome}</span>
                  <span className="bar-track" style={{ width: "40%" }}><span className="bar-fill" style={{ display: "block", width: `${(v / Math.max(1, k.chat.abertas)) * 100}%` }} /></span>
                  <b className="num" style={{ width: 20, textAlign: "right" }}>{v}</b>
                </div>
              );
            })}
          </div>
        </Link>
        <section className="card">
          <div className="card-head"><h2>Carteira</h2><Link href="/carteira" className="small muted">Ver todos</Link></div>
          <div className="grid g-2" style={{ gap: 8, marginBottom: 16 }}>
            <div className="kpi-mini"><span className="small muted">Cadastrados</span><b>{k.carteira.total}</b></div>
            <div className="kpi-mini"><span className="small muted">Já atendidos</span><b>{k.carteira.atendidos}</b></div>
          </div>
          <p className="small muted" style={{ marginBottom: 8 }}>Há mais tempo sem atendimento</p>
          <div className="stack" style={{ gap: 8 }}>
            {k.carteira.maisTempoSem.map(({ client, dias }) => (
              <button key={client.id} className="day-item" style={{ gridTemplateColumns: "32px 1fr auto" }} onClick={() => open({ t: "ficha", id: client.id })}>
                <Avatar nome={client.nome} size="sm" />
                <span>{client.nome}</span>
                <span className="chip warn num">{dias} dias</span>
              </button>
            ))}
            {!k.carteira.maisTempoSem.length && <p className="small muted">Sem atendimentos registrados ainda.</p>}
          </div>
        </section>
      </div>

      <div style={{ marginTop: 18 }}><ResumoRedes /></div>

      <section className="card" style={{ marginTop: 18 }}>
        <div className="card-head"><h2>Fila de retornos</h2><Link href="/follow-ups" className="small muted">Todos os próximos · abrir Follow-ups</Link></div>
        <div className="list">
          {(verTodos ? proximos : proximos.slice(0, 8)).map((f) => {
            const c = nomeCliente(f.clientId);
            if (!c) return null;
            const ini = new Date(new Date().setHours(0, 0, 0, 0)).getTime();
            const t = new Date(f.prazo).getTime();
            const [rotulo, cls] = t < ini ? ["Vencido", "err"] : t < ini + 86_400_000 ? ["Hoje", "warn"] : [dataLonga(f.prazo), ""];
            return (
              <div key={f.id} className="list-row">
                <div className="person"><Avatar nome={c.nome} /><div><b>{c.nome}</b><small>{dataLonga(f.prazo)}</small></div></div>
                <span className="hide-sm">{f.titulo}</span>
                <span className={`chip ${cls} hide-sm`}>{rotulo}</span>
                <button className="icon-btn" onClick={() => open({ t: "ficha", id: c.id })} aria-label={`Abrir ficha de ${c.nome}`}><I.up size={18} /></button>
              </div>
            );
          })}
          {proximos.length > 8 && <button className="link-btn small" style={{ justifySelf: "center", padding: 10 }} onClick={() => setVerTodos(!verTodos)}>{verTodos ? "Mostrar menos" : `Ver todos os ${proximos.length} retornos`}</button>}
          {!proximos.length && <Empty titulo="Nenhum retorno pendente" texto="Quando um atendimento for concluído, o retorno aparece aqui automaticamente." />}
        </div>
      </section>

      <details className="card" style={{ marginTop: 18 }} open={calc} onToggle={(e) => setCalc((e.target as HTMLDetailsElement).open)}>
        <summary style={{ cursor: "pointer", fontWeight: 650 }}>Como cada indicador é calculado</summary>
        <ul className="small muted" style={{ lineHeight: 1.8, marginTop: 12 }}>
          <li><b>Novos leads:</b> oportunidades criadas no período escolhido.</li>
          <li><b>Oportunidades em aberto:</b> etapas classificadas como “aberta” ou “agendamento”, fichas não arquivadas.</li>
          <li><b>Conversão:</b> ganhos ÷ (ganhos + perdas) entre oportunidades que chegaram a uma etapa de “atendimento concluído” ou “perda” no período. Sem encerramentos, mostramos “—”.</li>
          <li><b>Agenda:</b> hoje e semana atual (domingo a sábado), sem cancelados. Concluídos e cancelados contam no período.</li>
          <li><b>Carteira:</b> fichas ativas; “já atendidos” têm ao menos um atendimento com data.</li>
          <li><b>Conversas:</b> todas não encerradas; “aguardando” = cliente esperando resposta.</li>
          <li><b>Retornos de hoje:</b> follow-ups pendentes com prazo até o fim de hoje (inclui vencidos).</li>
          <li><b>Receita:</b> soma dos atendimentos registrados com data no período (registros sem data ficam de fora).</li>
        </ul>
      </details>
    </>
  );
}
