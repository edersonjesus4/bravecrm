"use client";
// Agenda: mini calendário + grade semanal por horário (como em apps de calendário), visão de dia e de mês.
// Arraste um atendimento para outro dia/horário; clique num horário vazio para agendar.
import { useEffect, useMemo, useRef, useState } from "react";
import { brl, dataLonga, duracaoTexto, duracaoTotal, hora, inicioDaSemana, mesmoDia, moverParaDia, telefoneTexto, valorTotal } from "@/lib/domain";
import { ConflictError, useStore } from "@/lib/store";
import { I } from "@/components/icons";
import { useOverlay } from "@/components/overlays";
import { Avatar, Dialog, Empty, ReadOnlyNotice } from "@/components/ui";
import { ContatoCard } from "@/components/contato-card";
import type { Appointment } from "@/lib/types";
import { CalendarOff, ChevronLeft, ChevronRight, Clock, MapPin } from "lucide-react";
import { Indisponibilidade } from "../chat/indisponibilidade";
import { ConcluirAtendimento } from "@/components/cobrar";

const DIAS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const STATUS = { agendado: "A confirmar", confirmado: "Confirmado", concluido: "Concluído", cancelado: "Cancelado" } as const;
type Visao = "semana" | "dia" | "mes";
const HORA_PX = 64;
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const diaKey = (x: Date) => x.toLocaleDateString("sv-SE");

export default function Agenda() {
  const s = useStore();
  const { open } = useOverlay();
  const d = s.data!;
  const hoje = new Date();
  const [ref, setRef] = useState(() => new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate()));
  const [visao, setVisao] = useState<Visao>("semana");
  const [sel, setSel] = useState<string | null>(null);
  const [drag, setDrag] = useState<string | null>(null);
  const [escolher, setEscolher] = useState<Date | null>(null);
  const [reagendar, setReagendar] = useState<Appointment | null>(null);
  const [agora, setAgora] = useState(() => new Date());
  const [indisp, setIndisp] = useState(false);
  const [concluirId, setConcluirId] = useState<string | null>(null);
  const pode = s.can("editar");
  const grade = useRef<HTMLDivElement>(null);

  useEffect(() => { if (window.innerWidth < 760) setVisao("dia"); }, []);
  useEffect(() => { const t = setInterval(() => setAgora(new Date()), 60_000); return () => clearInterval(t); }, []);

  const ags = useMemo(() => d.appointments.filter((a) => !d.clients.find((c) => c.id === a.clientId)?.arquivado), [d.appointments, d.clients]);
  const cliente = (id: string) => d.clients.find((c) => c.id === id);
  const doDia = (dia: Date) => ags.filter((a) => mesmoDia(new Date(a.inicio), dia) && a.status !== "cancelado").sort((a, b) => a.inicio.localeCompare(b.inicio));

  // Faixa de horas a partir do expediente configurado (mínimo 8h–19h).
  const toH = (h: string) => Number(h.split(":")[0] ?? 0) + Number(h.split(":")[1] ?? 0) / 60;
  const abertos = d.availability.filter((x) => !x.folga);
  const hIni = Math.max(0, Math.min(8, ...abertos.map((x) => Math.floor(toH(x.inicio)))));
  const hFim = Math.min(24, Math.max(19, ...abertos.map((x) => Math.ceil(toH(x.fim)))));
  const horas = Array.from({ length: hFim - hIni }, (_, i) => hIni + i);

  const semanaIni = inicioDaSemana(ref);
  const colunas = visao === "dia" ? [ref] : Array.from({ length: 7 }, (_, i) => new Date(semanaIni.getFullYear(), semanaIni.getMonth(), semanaIni.getDate() + i));

  useEffect(() => {
    // Abre a grade perto do horário atual (ou do início do expediente).
    const alvo = Math.max(0, (Math.min(agora.getHours(), hFim - 3) - hIni - 1) * HORA_PX);
    grade.current?.scrollTo({ top: alvo });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visao]);

  function andar(dir: number) {
    if (visao === "mes") setRef(new Date(ref.getFullYear(), ref.getMonth() + dir, 1));
    else setRef(new Date(ref.getFullYear(), ref.getMonth(), ref.getDate() + dir * (visao === "semana" ? 7 : 1)));
  }

  function salvarMovimento(a: Appointment, inicio: string, forcar = false): boolean {
    try {
      s.saveAppointment({ id: a.id, clientId: a.clientId, inicio, serviceIds: a.itens.map((i) => i.serviceId), responsavelId: a.responsavelId, observacao: a.observacao, manterItens: true, ignorarConflito: forcar });
      return true;
    } catch (e) {
      if (e instanceof ConflictError && confirm(`${e.message}\n\nMover mesmo assim?`)) return salvarMovimento(a, inicio, true);
      return false;
    }
  }

  function horarioDoPonto(dia: Date, e: React.MouseEvent | React.DragEvent) {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const min = Math.max(0, Math.round(((e.clientY - r.top) / HORA_PX) * 60 / 15) * 15);
    return new Date(dia.getFullYear(), dia.getMonth(), dia.getDate(), hIni + Math.floor(min / 60), min % 60);
  }

  const bloqueiosDoDia = (dia: Date) => (d.indisponibilidades ?? []).filter((u) => diaKey(dia) >= u.inicio && diaKey(dia) <= u.fim);
  const selecionado = ags.find((a) => a.id === sel) ?? null;
  const titulo = visao === "mes" ? cap(ref.toLocaleDateString("pt-BR", { month: "long", year: "numeric" }))
    : visao === "dia" ? cap(ref.toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long" }))
    : `${colunas[0]!.toLocaleDateString("pt-BR", { day: "2-digit", month: "short" })} – ${colunas[6]!.toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "numeric" })}`;
  const naSemana = ags.filter((a) => a.status !== "cancelado" && new Date(a.inicio) >= colunas[0]! && new Date(a.inicio) < new Date(colunas.at(-1)!.getTime() + 86_400_000));

  return (
    <>
      <div className="page-head">
        <div><h1>Agenda</h1><p>{naSemana.length} atendimento(s) {visao === "dia" ? "no dia" : visao === "semana" ? "na semana" : "no período"} · {duracaoTexto(naSemana.reduce((t, a) => t + duracaoTotal(a.itens), 0))} ocupados · {brl(naSemana.reduce((t, a) => t + valorTotal(a.itens), 0))}</p></div>
        <div className="row wrap">
          <div className="segmented" role="group" aria-label="Visualização">
            {(["dia", "semana", "mes"] as Visao[]).map((v) => <button key={v} aria-pressed={visao === v} onClick={() => setVisao(v)}>{v === "dia" ? "Dia" : v === "semana" ? "Semana" : "Mês"}</button>)}
          </div>
          <button className="btn btn-ghost" onClick={() => setIndisp(true)}><CalendarOff size={18} /> Indisponibilidade{(d.indisponibilidades ?? []).length ? ` (${(d.indisponibilidades ?? []).length})` : ""}</button>
          {pode && <button className="btn btn-primary" onClick={() => setEscolher(new Date(ref.getFullYear(), ref.getMonth(), ref.getDate(), 10))}><I.plus size={18} /> Agendar</button>}
        </div>
      </div>
      {concluirId && <ConcluirAtendimento apptId={concluirId} onClose={() => setConcluirId(null)} />}
      {indisp && <Dialog title="Indisponibilidade" subtitle="Dias e horários em que a agenda não recebe atendimentos (férias, folgas, compromissos). A IA não oferece esses horários." onClose={() => setIndisp(false)} wide><Indisponibilidade /></Dialog>}
      <ReadOnlyNotice />

      <div className="agenda-layout">
        <aside className="agenda-side">
          <section className="card agenda-hoje">
            <div className="agenda-data">
              <span className="agenda-mes">{hoje.toLocaleDateString("pt-BR", { month: "short" }).replace(".", "").toUpperCase()}</span>
              <b>{hoje.getDate()}</b>
            </div>
            <div><b>{cap(hoje.toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" }))}</b><span className="small muted" style={{ display: "block" }}>{cap(hoje.toLocaleDateString("pt-BR", { weekday: "long" }))} · {doDia(hoje).length} atendimento(s)</span></div>
          </section>
          <MiniMes ref_={ref} onPick={(x) => { setRef(x); if (visao === "mes") setVisao("semana"); }} temEvento={(x) => doDia(x).length > 0} />
          <section className="card agenda-detalhe" aria-live="polite">
            {selecionado ? <Detalhe a={selecionado} onClose={() => setSel(null)} onReagendar={() => setReagendar(selecionado)} /> : (
              <>
                <h3 style={{ marginBottom: 10 }}>Próximos</h3>
                <div className="stack" style={{ gap: 8 }}>
                  {ags.filter((a) => new Date(a.inicio) >= agora && a.status !== "cancelado" && a.status !== "concluido").sort((a, b) => a.inicio.localeCompare(b.inicio)).slice(0, 5).map((a) => (
                    <button key={a.id} className="prox-item" onClick={() => { setSel(a.id); setRef(new Date(new Date(a.inicio).setHours(0, 0, 0, 0))); }}>
                      <time>{new Date(a.inicio).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })}<br /><b>{hora(a.inicio)}</b></time>
                      <span><b>{cliente(a.clientId)?.nome ?? "—"}</b><small>{a.itens.map((i) => i.nome).join(" + ")}</small></span>
                    </button>
                  ))}
                  {!ags.some((a) => new Date(a.inicio) >= agora && a.status !== "cancelado") && <p className="small muted">Nenhum atendimento futuro.</p>}
                </div>
              </>
            )}
          </section>
        </aside>

        <section className="card agenda-main">
          <div className="agenda-toolbar">
            <div className="row" style={{ gap: 6 }}>
              <button className="icon-btn sm" onClick={() => andar(-1)} aria-label="Anterior"><ChevronLeft size={18} /></button>
              <button className="btn btn-ghost btn-sm" onClick={() => setRef(new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate()))}>Hoje</button>
              <button className="icon-btn sm" onClick={() => andar(1)} aria-label="Próximo"><ChevronRight size={18} /></button>
            </div>
            <h2 aria-live="polite">{titulo}</h2>
            <div className="agenda-legenda small muted"><span><i className="ev-dot agendado" /> A confirmar</span><span><i className="ev-dot confirmado" /> Confirmado</span><span><i className="ev-dot concluido" /> Concluído</span></div>
          </div>

          {visao === "mes" ? <Mes ref_={ref} ags={ags} hoje={hoje} pode={pode} nome={(id) => cliente(id)?.nome ?? "—"} onPick={(a) => setSel(a.id)} onDia={(x) => { setRef(x); setVisao("dia"); }} onMover={(a, x) => salvarMovimento(a, moverParaDia(a.inicio, x))} />
          : (
            <div className="semana" style={{ ["--cols" as string]: colunas.length }}>
              <div className="semana-head">
                <span />
                {colunas.map((c) => (
                  <button key={c.toISOString()} className={`semana-dia${mesmoDia(c, hoje) ? " hoje" : ""}`} onClick={() => { setRef(c); setVisao("dia"); }}>
                    <span>{DIAS[c.getDay()]}</span><b>{c.getDate()}</b>
                  </button>
                ))}
              </div>
              <div className="semana-corpo" ref={grade}>
                <div className="semana-grade" style={{ height: horas.length * HORA_PX }}>
                  <div className="semana-horas">{horas.map((h) => <span key={h} style={{ top: (h - hIni) * HORA_PX }}>{String(h).padStart(2, "0")}:00</span>)}</div>
                  {colunas.map((c) => {
                    const disp = d.availability.find((x) => x.diaSemana === c.getDay());
                    const fechado = !disp || disp.folga;
                    return (
                      <div key={c.toISOString()} className={`semana-col${fechado ? " fechado" : ""}${mesmoDia(c, hoje) ? " hoje" : ""}`}
                        onClick={(e) => { if (pode && e.target === e.currentTarget) setEscolher(horarioDoPonto(c, e)); }}
                        onDragOver={(e) => { if (pode && drag) e.preventDefault(); }}
                        onDrop={(e) => { e.preventDefault(); const a = ags.find((x) => x.id === drag); setDrag(null); if (a) salvarMovimento(a, horarioDoPonto(c, e).toISOString()); }}>
                        {horas.map((h) => <span key={h} className="semana-linha" style={{ top: (h - hIni) * HORA_PX }} />)}
                        {!fechado && disp && <span className="semana-expediente" style={{ top: (toH(disp.inicio) - hIni) * HORA_PX, height: (toH(disp.fim) - toH(disp.inicio)) * HORA_PX }} />}
                        {bloqueiosDoDia(c).map((u) => {
                          const top = u.horaInicio ? (toH(u.horaInicio) - hIni) * HORA_PX : 0;
                          const h = u.horaInicio && u.horaFim ? (toH(u.horaFim) - toH(u.horaInicio)) * HORA_PX : horas.length * HORA_PX;
                          return <span key={u.id} className="semana-bloqueio" style={{ top, height: h }} title={`Indisponível: ${u.motivo}`}><small>{u.motivo}</small></span>;
                        })}
                        {doDia(c).map((a) => {
                          const ini = new Date(a.inicio);
                          const top = (ini.getHours() + ini.getMinutes() / 60 - hIni) * HORA_PX;
                          const alt = Math.max(26, (duracaoTotal(a.itens) / 60) * HORA_PX - 3);
                          const cl = cliente(a.clientId);
                          return (
                            <button key={a.id} className={`semana-ev ${a.status}${sel === a.id ? " sel" : ""}`} style={{ top, height: alt }}
                              draggable={pode && a.status !== "concluido"} onDragStart={(e) => { setDrag(a.id); e.dataTransfer.effectAllowed = "move"; }} onDragEnd={() => setDrag(null)}
                              onClick={() => setSel(a.id)} title={`${hora(a.inicio)} ${cl?.nome ?? ""} — ${a.itens.map((i) => i.nome).join(" + ")}`}>
                              <b>{a.itens.map((i) => i.nome).join(" + ")}</b>
                              {alt > 34 && <small>{hora(a.inicio)} · {cl?.nome.split(" ")[0]}</small>}
                              {alt > 58 && <span className="semana-ev-pessoa"><Avatar nome={cl?.nome ?? "?"} size="sm" /></span>}
                            </button>
                          );
                        })}
                        {mesmoDia(c, agora) && agora.getHours() >= hIni && agora.getHours() < hFim && <span className="semana-agora" style={{ top: (agora.getHours() + agora.getMinutes() / 60 - hIni) * HORA_PX }}><i>{hora(agora.toISOString())}</i></span>}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
          <p className="small muted" style={{ padding: "10px 4px 0" }}>Clique num horário vazio para agendar · arraste um atendimento para outro dia ou horário · as áreas listradas são indisponibilidades.</p>
        </section>
      </div>

      {escolher && (
        <Dialog title="Agendar para qual cliente?" subtitle={`${dataLonga(escolher.toISOString())} · ${hora(escolher.toISOString())}`} onClose={() => setEscolher(null)}>
          <ClientePicker onPick={(id) => { const dia = escolher; setEscolher(null); open({ t: "agendar", clientId: id, data: dia }); }} onNovo={() => { const dia = escolher; setEscolher(null); open({ t: "novo", destino: "funil", onCreated: (c) => open({ t: "agendar", clientId: c.id, data: dia }) }); }} />
        </Dialog>
      )}
      {reagendar && (
        <Dialog title="Reagendar" subtitle={`${cliente(reagendar.clientId)?.nome ?? ""} · ${dataLonga(reagendar.inicio)} ${hora(reagendar.inicio)}`} onClose={() => setReagendar(null)}>
          <ReagendarForm a={reagendar} onMove={(iso) => { if (salvarMovimento(reagendar, iso)) setReagendar(null); }} />
        </Dialog>
      )}
    </>
  );

  function Detalhe({ a, onClose, onReagendar }: { a: Appointment; onClose(): void; onReagendar(): void }) {
    const cl = cliente(a.clientId);
    const resp = d.members.find((m) => m.id === a.responsavelId);
    const minutos = Math.round((new Date(a.inicio).getTime() - agora.getTime()) / 60_000);
    return (
      <div className="stack" style={{ gap: 12 }}>
        <div className="row between">
          <h3>{a.itens.map((i) => i.nome).join(" + ")}</h3>
          <button className="icon-btn sm" onClick={onClose} aria-label="Fechar detalhes"><I.close size={16} /></button>
        </div>
        {minutos > 0 && minutos < 24 * 60 && <span className="chip warn" style={{ width: "fit-content" }}><Clock size={13} /> em {minutos < 60 ? `${minutos} min` : `${Math.floor(minutos / 60)} h ${minutos % 60} min`}</span>}
        <div className="small stack" style={{ gap: 6 }}>
          <span className="row" style={{ gap: 8 }}><I.cal size={15} /> {cap(new Date(a.inicio).toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long" }))}</span>
          <span className="row" style={{ gap: 8 }}><Clock size={15} /> {hora(a.inicio)} · {duracaoTexto(duracaoTotal(a.itens))}</span>
          {resp && <span className="row" style={{ gap: 8 }}><MapPin size={15} /> Com {resp.nome}</span>}
        </div>
        {cl && <ContatoCard client={cl} op={d.opportunities.find((o) => o.id === a.opportunityId) ?? d.opportunities.filter((o) => o.clientId === cl.id && !o.arquivada).sort((x, y) => y.atualizadoEm.localeCompare(x.atualizadoEm))[0]}
          remover={a.status !== "cancelado" && a.status !== "concluido" ? { rotulo: "Cancelar este agendamento", confirmar: `Cancelar o agendamento de ${cl.nome}? Funil, carteira e follow-ups continuam como estão.`, acao: () => s.setAppointmentStatus(a.id, "cancelado") } : undefined} />}
        {a.observacao && <p className="small muted">{a.observacao}</p>}
        <div className="row between"><span className={`chip ${a.status === "confirmado" ? "ok" : a.status === "concluido" ? "iris" : a.status === "cancelado" ? "err" : "warn"}`}>{STATUS[a.status]}</span><b>{brl(valorTotal(a.itens))}</b></div>
        {pode && a.status !== "concluido" && a.status !== "cancelado" && (
          <>
            <p className="small" style={{ fontWeight: 650 }}>O cliente confirmou presença?</p>
            <div className="row wrap" style={{ gap: 6 }}>
              <button className="btn btn-dark btn-sm" disabled={a.status === "confirmado"} onClick={() => s.setAppointmentStatus(a.id, "confirmado")}>Sim</button>
              <button className="btn btn-ghost btn-sm" onClick={onReagendar}>Reagendar</button>
              <button className="btn btn-ghost btn-sm" onClick={() => { if (confirm("Cancelar este agendamento?")) s.setAppointmentStatus(a.id, "cancelado"); }}>Não</button>
            </div>
            <div className="row wrap" style={{ gap: 6 }}>
              <button className="btn btn-primary btn-sm" onClick={() => setConcluirId(a.id)}><I.tick size={15} /> Concluir atendimento</button>
              <button className="btn btn-ghost btn-sm" onClick={() => open({ t: "agendar", clientId: a.clientId, appt: a })}><I.edit size={15} /> Editar</button>
            </div>
          </>
        )}
      </div>
    );
  }
}

function MiniMes({ ref_, onPick, temEvento }: { ref_: Date; onPick(d: Date): void; temEvento(d: Date): boolean }) {
  const [mes, setMes] = useState(new Date(ref_.getFullYear(), ref_.getMonth(), 1));
  useEffect(() => { setMes(new Date(ref_.getFullYear(), ref_.getMonth(), 1)); }, [ref_]);
  const ini = new Date(mes); ini.setDate(1 - ini.getDay());
  const dias = Array.from({ length: 42 }, (_, i) => new Date(ini.getFullYear(), ini.getMonth(), ini.getDate() + i));
  const hoje = new Date();
  return (
    <section className="card mini-mes" aria-label="Calendário do mês">
      <div className="row between">
        <button className="icon-btn sm" onClick={() => setMes(new Date(mes.getFullYear(), mes.getMonth() - 1, 1))} aria-label="Mês anterior"><ChevronLeft size={16} /></button>
        <b>{cap(mes.toLocaleDateString("pt-BR", { month: "long", year: "numeric" }))}</b>
        <button className="icon-btn sm" onClick={() => setMes(new Date(mes.getFullYear(), mes.getMonth() + 1, 1))} aria-label="Próximo mês"><ChevronRight size={16} /></button>
      </div>
      <div className="mini-grade">
        {["D", "S", "T", "Q", "Q", "S", "S"].map((x, i) => <span key={i} className="mini-cab">{x}</span>)}
        {dias.map((x) => (
          <button key={x.toISOString()} onClick={() => onPick(x)} aria-label={dataLonga(x.toISOString())}
            className={`mini-dia${x.getMonth() !== mes.getMonth() ? " fora" : ""}${mesmoDia(x, hoje) ? " hoje" : ""}${mesmoDia(x, ref_) ? " sel" : ""}`}>
            {x.getDate()}{temEvento(x) && <i />}
          </button>
        ))}
      </div>
    </section>
  );
}

function Mes({ ref_, ags, hoje, pode, nome, onPick, onDia, onMover }: { ref_: Date; ags: Appointment[]; hoje: Date; pode: boolean; nome(id: string): string; onPick(a: Appointment): void; onDia(d: Date): void; onMover(a: Appointment, d: Date): void }) {
  const [drag, setDrag] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const ini = new Date(ref_.getFullYear(), ref_.getMonth(), 1); ini.setDate(1 - ini.getDay());
  const dias = Array.from({ length: 42 }, (_, i) => new Date(ini.getFullYear(), ini.getMonth(), ini.getDate() + i));
  const doDia = (dia: Date) => ags.filter((a) => mesmoDia(new Date(a.inicio), dia) && a.status !== "cancelado").sort((a, b) => a.inicio.localeCompare(b.inicio));
  return (
    <div className="cal" role="grid" aria-label="Calendário mensal">
      {DIAS.map((x) => <div key={x} className="cal-head" role="columnheader">{x}</div>)}
      {dias.map((dia) => {
        const key = dia.toDateString();
        const lista = doDia(dia);
        return (
          <div key={key} role="gridcell" className={`cal-day${dia.getMonth() !== ref_.getMonth() ? " out" : ""}${mesmoDia(dia, hoje) ? " today" : ""}${over === key ? " drop" : ""}`}
            onDragOver={(e) => { if (pode && drag) { e.preventDefault(); setOver(key); } }} onDragLeave={() => setOver(null)}
            onDrop={(e) => { e.preventDefault(); setOver(null); const a = ags.find((x) => x.id === drag); if (a && !mesmoDia(new Date(a.inicio), dia)) onMover(a, dia); setDrag(null); }}>
            <button className="d-num" onClick={() => onDia(dia)} aria-label={`Abrir ${dataLonga(dia.toISOString())}`}>{dia.getDate()}</button>
            {lista.slice(0, 3).map((a) => (
              <button key={a.id} className={`ev ${a.status}`} draggable={pode && a.status !== "concluido"} onDragStart={() => setDrag(a.id)} onDragEnd={() => setDrag(null)} onClick={() => onPick(a)}>
                <b>{hora(a.inicio)}</b> {nome(a.clientId).split(" ")[0]}
              </button>
            ))}
            {lista.length > 3 && <button className="small muted" style={{ background: "none", border: 0, textAlign: "left", cursor: "pointer" }} onClick={() => onDia(dia)}>+{lista.length - 3} mais</button>}
          </div>
        );
      })}
    </div>
  );
}

function ClientePicker({ onPick, onNovo }: { onPick(id: string): void; onNovo(): void }) {
  const d = useStore().data!;
  const [q, setQ] = useState("");
  const lista = d.clients.filter((c) => !c.arquivado && `${c.nome} ${c.whatsapp ?? ""}`.toLowerCase().includes(q.toLowerCase())).slice(0, 8);
  return (
    <div className="stack">
      <input className="input" placeholder="Buscar cliente pelo nome ou telefone" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar cliente" autoFocus />
      {lista.map((c) => <button key={c.id} className="btn btn-ghost" style={{ justifyContent: "flex-start" }} onClick={() => onPick(c.id)}><Avatar nome={c.nome} size="sm" /> {c.nome}</button>)}
      {!lista.length && <Empty titulo="Nenhum cliente encontrado" />}
      <button className="btn btn-dark" onClick={onNovo}><I.plus size={16} /> Cadastrar novo cliente</button>
    </div>
  );
}

function ReagendarForm({ a, onMove }: { a: Appointment; onMove(iso: string): void }) {
  const x0 = new Date(a.inicio);
  const [dia, setDia] = useState(diaKey(x0));
  const [hr, setHr] = useState(`${String(x0.getHours()).padStart(2, "0")}:${String(x0.getMinutes()).padStart(2, "0")}`);
  return (
    <form className="stack" onSubmit={(e) => { e.preventDefault(); const [y, m, dd] = dia.split("-").map(Number); const [h, mi] = hr.split(":").map(Number); onMove(new Date(y!, m! - 1, dd!, h!, mi!).toISOString()); }}>
      <div className="grid g-2" style={{ gap: 10 }}>
        <label className="field"><span>Novo dia</span><input className="input" type="date" value={dia} onChange={(e) => setDia(e.target.value)} /></label>
        <label className="field"><span>Horário</span><input className="input" type="time" step={900} value={hr} onChange={(e) => setHr(e.target.value)} /></label>
      </div>
      <button className="btn btn-primary">Mover agendamento</button>
    </form>
  );
}
