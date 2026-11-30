"use client";
// Janelas compartilhadas: Cadastrar cliente, Ficha única, Agendamento, Atendimento antigo,
// Follow-up e Motivo da perda. Funil, Agenda, Carteira e Chat abrem a MESMA ficha pelo id.
import { createContext, useContext, useMemo, useState } from "react";
import {
  brl, dataLonga, diasSemAtendimento, duracaoTexto, duracaoTotal, hora, idade, linkWhatsApp, possiveisDuplicados,
  preencherModelo, telefoneTexto, telefoneValido, valorTotal, congelarItens, ultimoAtendimentoDe,
} from "@/lib/domain";
import { ConflictError, etapasOrdenadas, oportunidadeDe, useStore } from "@/lib/store";
import type { Appointment, Canal, Client } from "@/lib/types";
import { CanalBadge, I, WhatsAppLogo } from "./icons";
import { Avatar, Dialog, DiasSemChip, Field, TempChip } from "./ui";
import { PagamentoAgendamento } from "./pagamento";
import { BotaoCobrar, ConcluirAtendimento } from "./cobrar";

type Overlay =
  | { t: "novo"; preset?: { nome?: string; whatsapp?: string; identidade?: { canal: Canal; identificador: string } }; destino?: "funil" | "carteira"; onCreated?(c: Client): void }
  | { t: "ficha"; id: string; editar?: boolean }
  | { t: "agendar"; clientId: string; appt?: Appointment; data?: Date }
  | { t: "registro"; clientId: string }
  | { t: "followup"; clientId: string }
  | { t: "perda"; opId: string; stageId: string };

const Ctx = createContext<{ open(o: Overlay): void; close(): void } | null>(null);

export function useOverlay() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useOverlay fora do provider");
  return v;
}

export function OverlayProvider({ children }: { children: React.ReactNode }) {
  const [stack, setStack] = useState<Overlay[]>([]);
  const api = useMemo(() => ({
    open: (o: Overlay) => setStack((s) => [...s, o]),
    close: () => setStack((s) => s.slice(0, -1)),
  }), []);
  const top = stack[stack.length - 1];
  return (
    <Ctx.Provider value={api}>
      {children}
      {top?.t === "novo" && <NewClientDialog o={top} />}
      {top?.t === "ficha" && <ClientSheet id={top.id} editar={top.editar} />}
      {top?.t === "agendar" && <AppointmentDialog o={top} />}
      {top?.t === "registro" && <RecordDialog clientId={top.clientId} />}
      {top?.t === "followup" && <FollowUpDialog clientId={top.clientId} />}
      {top?.t === "perda" && <LossDialog opId={top.opId} stageId={top.stageId} />}
    </Ctx.Provider>
  );
}

/* ---------------- Cadastrar cliente ---------------- */

function NewClientDialog({ o }: { o: Extract<Overlay, { t: "novo" }> }) {
  const { createClient, data } = useStore();
  const { close, open } = useOverlay();
  const [nome, setNome] = useState(o.preset?.nome ?? "");
  const [tel, setTel] = useState(o.preset?.whatsapp ?? "");
  const [nasc, setNasc] = useState("");
  const [ultimo, setUltimo] = useState("");
  const [erros, setErros] = useState<Record<string, string>>({});
  const [salvando, setSalvando] = useState(false);
  const anos = idade(nasc);
  const dups = data ? possiveisDuplicados(data.clients, { whatsapp: tel, identificador: o.preset?.identidade?.identificador }) : [];

  function salvar(e: React.FormEvent) {
    e.preventDefault();
    const er: Record<string, string> = {};
    if (nome.trim().split(/\s+/).length < 2) er.nome = "Digite nome e sobrenome.";
    if (!o.preset?.identidade && !telefoneValido(tel)) er.tel = "Digite o WhatsApp com DDD, por exemplo (11) 98888-7777.";
    if (tel && !telefoneValido(tel)) er.tel = "Digite o WhatsApp com DDD, por exemplo (11) 98888-7777.";
    if (nasc && anos === null) er.nasc = "Data de nascimento inválida.";
    setErros(er);
    if (Object.keys(er).length) return;
    setSalvando(true);
    const c = createClient({ nome, whatsapp: tel || undefined, nascimento: nasc || undefined, identidade: o.preset?.identidade, origem: o.preset?.identidade ? o.preset.identidade.canal : "Cadastro manual", criarOportunidade: o.destino !== "carteira", ultimoAtendimentoManual: ultimo || undefined });
    setSalvando(false);
    if (c) { close(); o.onCreated?.(c); }
  }

  return (
    <Dialog title="Cadastrar cliente" subtitle={`Data e hora do cadastro são salvas automaticamente. ${o.destino === "carteira" ? "Entra na Carteira sem abrir oportunidade." : "Entra no Funil em “Novo lead”."}`} onClose={close}>
      <form onSubmit={salvar} className="stack" noValidate>
        <Field label="Nome completo" error={erros.nome}>
          <input className="input" value={nome} onChange={(e) => setNome(e.target.value)} autoComplete="name" aria-invalid={!!erros.nome} required />
        </Field>
        <Field label="WhatsApp com DDD" hint={o.preset?.identidade ? "opcional para contatos de redes sociais" : undefined} error={erros.tel}>
          <input className="input" value={tel} onChange={(e) => setTel(e.target.value)} inputMode="tel" placeholder="(11) 98888-7777" autoComplete="tel" aria-invalid={!!erros.tel} />
        </Field>
        <Field label="Data de nascimento" error={erros.nasc} hint={anos !== null ? `${anos} anos` : "opcional"}>
          <input className="input" type="date" value={nasc} onChange={(e) => setNasc(e.target.value)} max={new Date().toISOString().slice(0, 10)} aria-invalid={!!erros.nasc} />
        </Field>
        <Field label="Último atendimento" hint="opcional · para clientes de antes do Brave CRM">
          <input className="input" type="date" value={ultimo} onChange={(e) => setUltimo(e.target.value)} max={new Date().toISOString().slice(0, 10)} />
        </Field>
        {o.preset?.identidade && (
          <p className="row small muted"><CanalBadge canal={o.preset.identidade.canal} /> Identificador do canal: <b>{o.preset.identidade.identificador}</b></p>
        )}
        {dups.length > 0 && (
          <div className="chip warn" style={{ height: "auto", padding: 12, borderRadius: 12, display: "grid", gap: 8 }} role="alert">
            <span>Possível cliente já cadastrado com este contato. Revise antes de criar um segundo cadastro:</span>
            {dups.map((d) => (
              <button type="button" key={d.id} className="btn btn-ghost btn-sm" onClick={() => { close(); open({ t: "ficha", id: d.id }); }}>
                Abrir ficha de {d.nome}
              </button>
            ))}
          </div>
        )}
        <div className="dialog-foot">
          <button type="button" className="btn btn-ghost" onClick={close}>Fechar</button>
          <button className="btn btn-primary" disabled={salvando}>{salvando ? "Salvando…" : "Cadastrar cliente"}</button>
        </div>
      </form>
    </Dialog>
  );
}

/* ---------------- Ficha única ---------------- */

function ClientSheet({ id, editar = false }: { id: string; editar?: boolean }) {
  const s = useStore();
  const { close, open } = useOverlay();
  const d = s.data!;
  const c = d.clients.find((x) => x.id === id);
  const [editando, setEditando] = useState(editar);
  const [aba, setAba] = useState<"resumo" | "historico">("resumo");
  if (!c) return <Dialog title="Ficha indisponível" onClose={close}><p>Esta ficha foi removida ou pertence a outra empresa.</p></Dialog>;

  const op = oportunidadeDe(d, c.id);
  const etapas = etapasOrdenadas(d);
  const proximos = d.appointments.filter((a) => a.clientId === c.id && a.status !== "cancelado" && a.status !== "concluido").sort((a, b) => a.inicio.localeCompare(b.inicio));
  const registros = d.records.filter((r) => r.clientId === c.id).sort((a, b) => (b.data ?? "").localeCompare(a.data ?? ""));
  const hist = d.timeline.filter((t) => t.clientId === c.id);
  const fus = d.followUps.filter((f) => f.clientId === c.id && f.status === "pendente");
  const resp = d.members.find((m) => m.id === c.responsavelId);
  const anos = idade(c.nascimento);
  const semDias = diasSemAtendimento(c);
  const modelo = d.templates.find((t) => t.canal === "whatsapp");
  const servicoOp = op?.serviceIds.map((sid) => d.services.find((x) => x.id === sid)?.nome).filter(Boolean).join(" + ");
  const msg = modelo ? preencherModelo(modelo.texto, { nome: c.nome.split(" ")[0], empresa: d.company.nome, servico: servicoOp || "nossos serviços" }) : "";

  function mover(stageId: string) {
    if (!op) return;
    const st = d.stages.find((x) => x.id === stageId);
    if (st?.exigeMotivoPerda) open({ t: "perda", opId: op.id, stageId });
    else s.moveOpportunity(op.id, stageId);
  }

  return (
    <Dialog wide onClose={close}
      title={<span className="row" style={{ gap: 14 }}><Avatar nome={c.nome} size="lg" /> <span>{c.nome}{c.arquivado && <span className="chip warn" style={{ marginLeft: 10, verticalAlign: "middle" }}>Arquivada</span>}</span></span>}
      subtitle={<>{anos !== null ? `${anos} anos · ` : ""}{telefoneTexto(c.whatsapp)} · Cadastro: {c.criadoEm ? dataLonga(c.criadoEm) : "data não registrada"}</>}
    >
      <div className="row wrap" style={{ marginBottom: 18 }}>
        {c.whatsapp && (
          <a className="btn btn-sm" style={{ background: "#25D366", color: "#fff" }} href={linkWhatsApp(c.whatsapp, msg)} target="_blank" rel="noopener noreferrer">
            <WhatsAppLogo size={16} /> Abrir conversa
          </a>
        )}
        {s.can("editar") && <>
          <button className="btn btn-dark btn-sm" onClick={() => setEditando((v) => !v)}><I.edit size={16} /> Editar ficha</button>
          <button className="btn btn-primary btn-sm" onClick={() => open({ t: "agendar", clientId: c.id })}><I.cal size={16} /> Agendar</button>
          {s.can("editar") && <BotaoCobrar clientId={c.id} />}
          <button className="btn btn-ghost btn-sm" onClick={() => open({ t: "registro", clientId: c.id })}><I.tick size={16} /> Registrar atendido</button>
          <button className="btn btn-ghost btn-sm" onClick={() => open({ t: "followup", clientId: c.id })}><I.bell size={16} /> Follow-up</button>
          {!op && !c.arquivado && <button className="btn btn-ghost btn-sm" onClick={() => s.createOpportunity(c.id, [])}><I.funnel size={16} /> Abrir oportunidade</button>}
        </>}
      </div>

      {editando ? <EditClient c={c} onDone={() => setEditando(false)} /> : (
        <>
          <div className="tabs" role="tablist">
            <button role="tab" aria-selected={aba === "resumo"} onClick={() => setAba("resumo")}>Resumo</button>
            <button role="tab" aria-selected={aba === "historico"} onClick={() => setAba("historico")}>Histórico ({hist.length + registros.length})</button>
          </div>
          {aba === "resumo" ? (
            <div className="sheet-grid">
              <div className="stack">
                <dl className="kv">
                  <dt>Etapa</dt>
                  <dd>
                    {op ? (
                      <select className="input" style={{ minHeight: 38, padding: "6px 10px" }} value={op.stageId} disabled={!s.can("editar")} onChange={(e) => mover(e.target.value)} aria-label="Mover para etapa">
                        {etapas.map((st) => <option key={st.id} value={st.id}>{st.nome}</option>)}
                      </select>
                    ) : <span className="muted">Sem oportunidade aberta (Carteira)</span>}
                  </dd>
                  <dt>Procedimento</dt><dd>{servicoOp || <span className="muted">Não definido</span>}</dd>
                  <dt>Valor</dt><dd><b>{op ? brl(op.valor) : "—"}</b></dd>
                  {op?.motivoPerda && <><dt>Motivo da perda</dt><dd>{op.motivoPerda}</dd></>}
                  <dt>Origem</dt><dd>{c.origem ?? "—"}</dd>
                  <dt>Responsável</dt><dd>{resp?.nome ?? "—"}</dd>
                  <dt>Último atendimento</dt><dd>{ultimoAtendimentoDe(c) ? <span className="row wrap" style={{ gap: 8 }}>{dataLonga(ultimoAtendimentoDe(c))} <DiasSemChip dias={semDias} /></span> : "Ainda não atendido"}</dd>
                  {c.temperatura && <><dt>Lead</dt><dd><TempChip t={c.temperatura} /></dd></>}
                  {op?.interesseIa && <><dt>Interesse (IA)</dt><dd>{op.interesseIa.servico}{op.interesseIa.valor ? ` · ${brl(op.interesseIa.valor)}` : ""}</dd></>}
                  <dt>Canais</dt>
                  <dd className="row wrap" style={{ gap: 6 }}>{c.identidades.map((i) => <span key={i.canal + i.identificador} className="chip"><CanalBadge canal={i.canal} size={16} /> {i.canal === "whatsapp" ? telefoneTexto(i.identificador) : i.identificador}</span>)}</dd>
                  <dt>Marketing</dt><dd>{c.consentimentoMarketing ? "Aceita receber promoções" : "Não autorizou promoções"}</dd>
                  {c.etiquetas.length > 0 && <><dt>Etiquetas</dt><dd>{c.etiquetas.map((t) => <span key={t} className="chip iris" style={{ marginRight: 6 }}>{t}</span>)}</dd></>}
                </dl>
                {c.notas && <div className="card" style={{ padding: 14, animation: "none" }}><b className="small">Informações importantes</b><p style={{ marginTop: 6, whiteSpace: "pre-wrap" }}>{c.notas}</p></div>}
              </div>
              <div className="stack">
                <h3>Próximos agendamentos</h3>
                {proximos.length ? proximos.map((a) => (
                  <div key={a.id} className="row between" style={{ padding: "10px 12px", borderRadius: 12, background: "var(--hover)" }}>
                    <div><b className="num">{dataLonga(a.inicio)} · {hora(a.inicio)}</b><br /><span className="small muted">{a.itens.map((i) => i.nome).join(" + ")} · {duracaoTexto(duracaoTotal(a.itens))} · {brl(valorTotal(a.itens))}</span></div>
                    {s.can("editar") && <button className="btn btn-ghost btn-sm" onClick={() => open({ t: "agendar", clientId: c.id, appt: a })}>Editar agendamento</button>}
                  </div>
                )) : <p className="muted small">Nenhum agendamento futuro.</p>}
                <h3 style={{ marginTop: 8 }}>Follow-ups pendentes</h3>
                {fus.length ? fus.map((f) => (
                  <label key={f.id} className="check"><input type="checkbox" onChange={() => s.toggleFollowUp(f.id)} disabled={!s.can("editar")} /> {f.titulo} <span className="small muted">· {dataLonga(f.prazo)}</span></label>
                )) : <p className="muted small">Nenhum retorno pendente.</p>}
              </div>
            </div>
          ) : (
            <div className="sheet-grid">
              <div>
                <h3 style={{ marginBottom: 12 }}>Linha do tempo</h3>
                <ul className="timeline" style={{ padding: 0, margin: 0 }}>
                  {hist.map((t) => <li key={t.id}>{t.texto}<small>{t.quando ? new Date(t.quando).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "Data não registrada"} · {t.autor}</small></li>)}
                  {!hist.length && <li>Sem eventos registrados.</li>}
                </ul>
              </div>
              <div>
                <h3 style={{ marginBottom: 12 }}>Atendimentos realizados</h3>
                <table className="table">
                  <thead><tr><th>Data</th><th>Serviços</th><th>Valor</th></tr></thead>
                  <tbody>
                    {registros.map((r) => <tr key={r.id}><td className="num">{r.data ? dataLonga(r.data) : <span className="muted">Data não registrada</span>}</td><td>{r.servicos.join(" + ")}</td><td className="num"><b>{brl(r.valor)}</b></td></tr>)}
                    {!registros.length && <tr><td colSpan={3} className="muted">Nenhum atendimento registrado.</td></tr>}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </Dialog>
  );
}

function EditClient({ c, onDone }: { c: Client; onDone(): void }) {
  const s = useStore();
  const { close } = useOverlay();
  const d = s.data!;
  const [f, setF] = useState({
    nome: c.nome, whatsapp: c.whatsapp ?? "", nascimento: c.nascimento ?? "", origem: c.origem ?? "", responsavelId: c.responsavelId ?? "",
    etiquetas: c.etiquetas.join(", "), notas: c.notas, consentimentoMarketing: c.consentimentoMarketing,
    ultimoAtendimentoManual: c.ultimoAtendimentoManual?.slice(0, 10) ?? "", email: c.email ?? "",
  });
  const [erro, setErro] = useState("");
  const [confirmDel, setConfirmDel] = useState("");
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setF({ ...f, [k]: e.target.type === "checkbox" ? (e.target as HTMLInputElement).checked : e.target.value });

  function salvar(e: React.FormEvent) {
    e.preventDefault();
    if (f.whatsapp && !telefoneValido(f.whatsapp)) return setErro("Digite o WhatsApp com DDD.");
    const dups = possiveisDuplicados(d.clients, { whatsapp: f.whatsapp, ignorarId: c.id });
    if (dups.length && !confirm(`O WhatsApp já está na ficha de ${dups[0]!.nome}. Salvar mesmo assim? (A mesclagem deve ser revisada.)`)) return;
    s.updateClient(c.id, {
      nome: f.nome.trim(), whatsapp: f.whatsapp || undefined, nascimento: f.nascimento || undefined, origem: f.origem || undefined,
      responsavelId: f.responsavelId || undefined, etiquetas: f.etiquetas.split(",").map((x) => x.trim()).filter(Boolean),
      notas: f.notas, consentimentoMarketing: f.consentimentoMarketing,
      ultimoAtendimentoManual: f.ultimoAtendimentoManual || null, email: f.email.trim() || undefined,
    });
    onDone();
  }

  return (
    <form onSubmit={salvar} className="stack">
      <div className="grid g-2">
        <Field label="Nome completo"><input className="input" value={f.nome} onChange={set("nome")} required /></Field>
        <Field label="WhatsApp com DDD" error={erro}><input className="input" value={f.whatsapp} onChange={set("whatsapp")} inputMode="tel" /></Field>
        <Field label="Data de nascimento" hint={idade(f.nascimento) !== null ? `${idade(f.nascimento)} anos` : undefined}><input className="input" type="date" value={f.nascimento} onChange={set("nascimento")} /></Field>
        <Field label="Origem"><input className="input" value={f.origem} onChange={set("origem")} placeholder="Instagram, indicação…" /></Field>
        <Field label="Responsável">
          <select className="input" value={f.responsavelId} onChange={set("responsavelId")}>
            <option value="">Sem responsável</option>
            {d.members.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
          </select>
        </Field>
        <Field label="Etiquetas" hint="separe por vírgula"><input className="input" value={f.etiquetas} onChange={set("etiquetas")} /></Field>
        <Field label="Último atendimento" hint="opcional · antes do Brave CRM"><input className="input" type="date" max={new Date().toISOString().slice(0, 10)} value={f.ultimoAtendimentoManual} onChange={set("ultimoAtendimentoManual")} /></Field>
        <Field label="E-mail" hint="opcional"><input className="input" type="email" value={f.email} onChange={set("email")} /></Field>
      </div>
      <Field label="Informações importantes"><textarea className="input" value={f.notas} onChange={set("notas")} placeholder="Alergias, preferências, responsável pela criança…" /></Field>
      <label className="check"><input type="checkbox" checked={f.consentimentoMarketing} onChange={set("consentimentoMarketing")} /> Cliente autorizou receber promoções e campanhas</label>
      <div className="dialog-foot" style={{ justifyContent: "space-between" }}>
        <div className="row wrap">
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => { s.archiveClient(c.id, !c.arquivado); onDone(); }}><I.archive size={16} /> {c.arquivado ? "Restaurar ficha" : "Arquivar ficha"}</button>
          {s.can("excluir_definitivo") && (
            <span className="row" style={{ gap: 6 }}>
              <input className="input" style={{ minHeight: 36, width: 160, fontSize: 13 }} placeholder='Digite "EXCLUIR"' value={confirmDel} onChange={(e) => setConfirmDel(e.target.value)} aria-label="Confirmação de exclusão definitiva" />
              <button type="button" className="btn btn-danger btn-sm" disabled={confirmDel !== "EXCLUIR"} title="Remove ficha, oportunidades, agendamentos, follow-ups e histórico. Conversas ficam sem vínculo." onClick={() => { s.deleteClientForever(c.id); close(); }}><I.trash size={16} /> Excluir definitivamente</button>
            </span>
          )}
        </div>
        <div className="row">
          <button type="button" className="btn btn-ghost" onClick={onDone}>Cancelar</button>
          <button className="btn btn-primary">Salvar ficha</button>
        </div>
      </div>
    </form>
  );
}

/* ---------------- Agendamento ---------------- */

function toLocalInput(iso: string) {
  const dt = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${dt.getFullYear()}-${p(dt.getMonth() + 1)}-${p(dt.getDate())}T${p(dt.getHours())}:${p(dt.getMinutes())}`;
}

function AppointmentDialog({ o }: { o: Extract<Overlay, { t: "agendar" }> }) {
  const s = useStore();
  const { close, open } = useOverlay();
  const d = s.data!;
  const c = d.clients.find((x) => x.id === o.clientId)!;
  const base = o.appt?.inicio ?? (() => { const x = o.data ? new Date(o.data) : new Date(Date.now() + 86_400_000); if (!o.data || (x.getHours() === 0 && x.getMinutes() === 0)) x.setHours(10, 0, 0, 0); return x.toISOString(); })();
  const [inicio, setInicio] = useState(toLocalInput(base));
  const [sel, setSel] = useState<string[]>(o.appt?.itens.map((i) => i.serviceId) ?? oportunidadeDe(d, c.id)?.serviceIds ?? []);
  const [resp, setResp] = useState(o.appt?.responsavelId ?? s.me?.id ?? "");
  const [obs, setObs] = useState(o.appt?.observacao ?? "");
  const [aviso, setAviso] = useState("");
  const [concluir, setConcluir] = useState(false);
  const [valorManual, setValorManual] = useState<string | null>(null);
  const itensMudaram = o.appt ? JSON.stringify(o.appt.itens.map((i) => i.serviceId)) !== JSON.stringify(sel) : true;
  const itens = o.appt && !itensMudaram ? o.appt.itens : congelarItens(d.services, sel);
  const iniDate = new Date(inicio);
  const ocupadoDia = d.appointments
    .filter((a) => a.id !== o.appt?.id && a.status !== "cancelado" && new Date(a.inicio).toDateString() === iniDate.toDateString())
    .reduce((t, a) => t + duracaoTotal(a.itens), 0) + duracaoTotal(itens);

  function salvar(forcar = false) {
    try {
      s.saveAppointment({ id: o.appt?.id, clientId: c.id, inicio: new Date(inicio).toISOString(), serviceIds: sel, responsavelId: resp || undefined, observacao: obs, manterItens: !itensMudaram, ignorarConflito: forcar, valorTotal: valorManual === null || valorManual.trim() === "" ? undefined : Number(valorManual.replace(",", ".")) });
      close();
    } catch (e) {
      if (e instanceof ConflictError) setAviso(e.message);
    }
  }

  return (
    <Dialog title={o.appt ? "Editar agendamento" : "Novo agendamento"} subtitle={c.nome} onClose={close}
      footer={<>
        {o.appt && <button className="btn btn-ghost" onClick={() => { close(); open({ t: "ficha", id: c.id }); }}>Editar ficha</button>}
        <button className="btn btn-ghost" onClick={close}>Fechar</button>
        {aviso ? <button className="btn btn-dark" onClick={() => salvar(true)}>Agendar mesmo assim</button> : null}
        <button className="btn btn-primary" onClick={() => salvar(false)} disabled={!sel.length}>{o.appt ? "Salvar alterações" : "Confirmar agendamento"}</button>
      </>}
    >
      <div className="stack">
        <Field label="Data e horário"><input className="input" type="datetime-local" value={inicio} onChange={(e) => { setInicio(e.target.value); setAviso(""); }} step={900} /></Field>
        <fieldset className="stack" style={{ border: 0, padding: 0, margin: 0 }}>
          <legend style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>Serviços (um ou vários)</legend>
          {d.services.filter((x) => x.ativo).map((sv) => (
            <label key={sv.id} className="check" style={{ justifyContent: "space-between", padding: "8px 12px", borderRadius: 12, background: sel.includes(sv.id) ? "color-mix(in srgb, var(--lime) 35%, transparent)" : "var(--hover)" }}>
              <span className="row" style={{ gap: 10 }}><input type="checkbox" checked={sel.includes(sv.id)} onChange={(e) => { setAviso(""); setValorManual(null); setSel(e.target.checked ? [...sel, sv.id] : sel.filter((x) => x !== sv.id)); }} /> {sv.nome}</span>
              <span className="small muted num">{duracaoTexto(sv.duracaoMin)} · {brl(sv.preco)}</span>
            </label>
          ))}
        </fieldset>
        <div className="grid g-3" style={{ gap: 10 }}>
          <div className="card" style={{ padding: 14, animation: "none" }}><span className="small muted">Duração</span><br /><b className="num">{duracaoTexto(duracaoTotal(itens))}</b></div>
          <div className="card" style={{ padding: 14, animation: "none" }}><label className="small muted" htmlFor="ag-valor">Valor combinado (editável)</label><input id="ag-valor" className="input num" style={{ minHeight: 34, marginTop: 4, fontWeight: 700 }} inputMode="decimal" value={valorManual ?? String(valorTotal(itens))} onChange={(e) => setValorManual(e.target.value.replace(/[^\d,.]/g, ""))} aria-label="Valor combinado em reais" title="Ajuste o valor (ex.: perfuração + joia escolhida)" /></div>
          <div className="card" style={{ padding: 14, animation: "none" }}><span className="small muted">Ocupado no dia</span><br /><b className="num">{duracaoTexto(ocupadoDia)}</b></div>
        </div>
        {o.appt && !itensMudaram && <p className="small muted">Preço e duração congelados no momento do agendamento.</p>}
        <Field label="Responsável">
          <select className="input" value={resp} onChange={(e) => setResp(e.target.value)}>
            {d.members.filter((m) => m.cargo !== "Somente leitura").map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
          </select>
        </Field>
        <Field label="Observação"><input className="input" value={obs} onChange={(e) => setObs(e.target.value)} /></Field>
        {aviso && <p className="chip warn" role="alert" style={{ height: "auto", padding: 10, borderRadius: 12 }}>{aviso}</p>}
        {o.appt && o.appt.status !== "cancelado" && <PagamentoAgendamento apptId={o.appt.id} />}
        {o.appt && <div><BotaoCobrar clientId={c.id} rotulo="Cobrar este cliente" /></div>}
        {concluir && o.appt && <ConcluirAtendimento apptId={o.appt.id} onClose={() => setConcluir(false)} onFeito={close} />}
        {o.appt && o.appt.status !== "concluido" && (
          <div className="row wrap">
            {o.appt.status !== "confirmado" && <button className="btn btn-ghost btn-sm" onClick={() => { s.setAppointmentStatus(o.appt!.id, "confirmado"); close(); }}>Confirmar presença</button>}
            <button className="btn btn-ghost btn-sm" style={{ color: "var(--success)" }} onClick={() => setConcluir(true)}><I.tick size={16} /> Concluir atendimento</button>
            {o.appt.status !== "cancelado"
              ? <button className="btn btn-danger btn-sm" onClick={() => { s.setAppointmentStatus(o.appt!.id, "cancelado"); close(); }}>Cancelar agendamento</button>
              : <button className="btn btn-ghost btn-sm" onClick={() => { s.setAppointmentStatus(o.appt!.id, "agendado"); close(); }}>Reabrir</button>}
          </div>
        )}
      </div>
    </Dialog>
  );
}

/* ---------------- Atendimento antigo ---------------- */

function RecordDialog({ clientId }: { clientId: string }) {
  const s = useStore();
  const { close } = useOverlay();
  const d = s.data!;
  const [data, setData] = useState("");
  const [sel, setSel] = useState<string[]>([]);
  const sugerido = d.services.filter((x) => sel.includes(x.id)).reduce((t, x) => t + x.preco, 0);
  const [valor, setValor] = useState<string>("");
  return (
    <Dialog title="Registrar serviço realizado" subtitle="Use para clientes antigos. Sem data, a ficha mostrará “Data não registrada”." onClose={close}
      footer={<><button className="btn btn-ghost" onClick={close}>Fechar</button><button className="btn btn-primary" disabled={!sel.length} onClick={() => { s.addRecord(clientId, data ? new Date(data + "T12:00").toISOString() : null, sel, Number(valor || sugerido)); close(); }}>Registrar atendimento</button></>}>
      <div className="stack">
        <Field label="Data do atendimento" hint="deixe vazio se não souber"><input className="input" type="date" value={data} onChange={(e) => setData(e.target.value)} max={new Date().toISOString().slice(0, 10)} /></Field>
        <fieldset className="stack" style={{ border: 0, padding: 0, margin: 0 }}>
          <legend style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>Serviços realizados</legend>
          {d.services.map((sv) => <label key={sv.id} className="check"><input type="checkbox" checked={sel.includes(sv.id)} onChange={(e) => setSel(e.target.checked ? [...sel, sv.id] : sel.filter((x) => x !== sv.id))} /> {sv.nome}</label>)}
        </fieldset>
        <Field label="Valor cobrado (R$)" hint={`sugerido ${brl(sugerido)}`}><input className="input" inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value.replace(",", "."))} placeholder={String(sugerido)} /></Field>
      </div>
    </Dialog>
  );
}

/* ---------------- Follow-up ---------------- */

function FollowUpDialog({ clientId }: { clientId: string }) {
  const s = useStore();
  const { close } = useOverlay();
  const d = s.data!;
  const c = d.clients.find((x) => x.id === clientId);
  const [titulo, setTitulo] = useState(`Confirmar com ${c?.nome.split(" ")[0]} `);
  const [prazo, setPrazo] = useState(new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10));
  const [resp, setResp] = useState(s.me?.id ?? "");
  return (
    <Dialog title="Novo follow-up" subtitle="Descreva uma ação possível, como “Confirmar com Renata o horário que ela prefere”." onClose={close}
      footer={<><button className="btn btn-ghost" onClick={close}>Fechar</button><button className="btn btn-primary" disabled={titulo.trim().length < 5} onClick={() => { s.saveFollowUp({ clientId, titulo: titulo.trim(), prazo: new Date(prazo + "T09:00").toISOString(), responsavelId: resp }); close(); }}>Criar follow-up</button></>}>
      <div className="stack">
        <Field label="Ação"><input className="input" value={titulo} onChange={(e) => setTitulo(e.target.value)} /></Field>
        <div className="grid g-2">
          <Field label="Prazo"><input className="input" type="date" value={prazo} onChange={(e) => setPrazo(e.target.value)} /></Field>
          <Field label="Responsável"><select className="input" value={resp} onChange={(e) => setResp(e.target.value)}>{d.members.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}</select></Field>
        </div>
      </div>
    </Dialog>
  );
}

/* ---------------- Motivo da perda ---------------- */

function LossDialog({ opId, stageId }: { opId: string; stageId: string }) {
  const s = useStore();
  const { close } = useOverlay();
  const [motivo, setMotivo] = useState("");
  const st = s.data!.stages.find((x) => x.id === stageId);
  return (
    <Dialog title={`Mover para ${st?.nome}`} subtitle="Esta etapa exige o motivo da perda." onClose={close}
      footer={<><button className="btn btn-ghost" onClick={close}>Fechar</button><button className="btn btn-primary" disabled={motivo.trim().length < 3} onClick={() => { s.moveOpportunity(opId, stageId, motivo.trim()); close(); }}>Confirmar perda</button></>}>
      <div className="stack">
        <div className="row wrap">{["Achou o valor alto", "Sem disponibilidade", "Escolheu outro local", "Sem resposta"].map((m) => <button key={m} className="btn btn-ghost btn-sm" onClick={() => setMotivo(m)}>{m}</button>)}</div>
        <Field label="Motivo"><input className="input" value={motivo} onChange={(e) => setMotivo(e.target.value)} /></Field>
      </div>
    </Dialog>
  );
}
