"use client";
// Aba “Indisponibilidade” das Conversas: férias, folgas e horários em que a agenda não recebe atendimentos.
// A IA consulta estes bloqueios antes de aceitar um horário pedido pelo cliente.
import { useState } from "react";
import { useStore } from "@/lib/store";
import { uid } from "@/lib/domain";
import { I } from "@/components/icons";
import { Empty } from "@/components/ui";
import type { Unavailability } from "@/lib/types";

const hoje = () => new Date().toLocaleDateString("sv-SE");
const br = (iso: string) => iso.split("-").reverse().join("/");

export function Indisponibilidade() {
  const s = useStore();
  const d = s.data!;
  const lista = [...(d.indisponibilidades ?? [])].sort((a, b) => a.inicio.localeCompare(b.inicio));
  const [form, setForm] = useState({ inicio: hoje(), fim: hoje(), diaInteiro: true, horaInicio: "12:00", horaFim: "14:00", motivo: "" });
  const [erro, setErro] = useState("");
  const pode = s.can("editar");

  function salvar(e: React.FormEvent) {
    e.preventDefault();
    if (form.fim < form.inicio) { setErro("A data final precisa ser igual ou depois da inicial."); return; }
    if (!form.diaInteiro && form.horaFim <= form.horaInicio) { setErro("O horário final precisa ser depois do inicial."); return; }
    setErro("");
    const item: Unavailability = { id: uid("in"), inicio: form.inicio, fim: form.fim, motivo: form.motivo.trim() || "Indisponível", ...(form.diaInteiro ? {} : { horaInicio: form.horaInicio, horaFim: form.horaFim }) };
    s.mutate("editar", "Indisponibilidade criada", `${br(item.inicio)} a ${br(item.fim)} — ${item.motivo}`, (dd) => { dd.indisponibilidades = [...(dd.indisponibilidades ?? []), item]; }, "Indisponibilidade salva. A IA não oferece esses horários.");
    setForm((f) => ({ ...f, motivo: "" }));
  }

  function remover(u: Unavailability) {
    s.mutate("editar", "Indisponibilidade removida", `${br(u.inicio)} a ${br(u.fim)}`, (dd) => { dd.indisponibilidades = (dd.indisponibilidades ?? []).filter((x) => x.id !== u.id); }, "Removido.");
  }

  const conflitantes = (u: Unavailability) => d.appointments.filter((a) => {
    if (a.status === "cancelado" || a.status === "concluido") return false;
    const dia = new Date(a.inicio).toLocaleDateString("sv-SE");
    if (dia < u.inicio || dia > u.fim) return false;
    if (!u.horaInicio || !u.horaFim) return true;
    const hm = new Date(a.inicio).toTimeString().slice(0, 5);
    return hm >= u.horaInicio && hm < u.horaFim;
  });

  return (
    <div className="grid indisp-grid" style={{ marginTop: 6 }}>
      <form className="card stack" onSubmit={salvar} aria-label="Nova indisponibilidade">
        <div className="card-head"><h2>Novo bloqueio</h2><I.clock size={18} /></div>
        <p className="small muted">Use para férias, folgas, feriados ou compromissos. A IA avisa o cliente que o horário não está disponível e oferece outro.</p>
        <div className="grid g-2" style={{ gap: 10 }}>
          <label className="field"><span>De</span><input className="input" type="date" required value={form.inicio} onChange={(e) => setForm({ ...form, inicio: e.target.value, fim: form.fim < e.target.value ? e.target.value : form.fim })} /></label>
          <label className="field"><span>Até</span><input className="input" type="date" required value={form.fim} min={form.inicio} onChange={(e) => setForm({ ...form, fim: e.target.value })} /></label>
        </div>
        <label className="row" style={{ gap: 8 }}><input type="checkbox" checked={form.diaInteiro} onChange={(e) => setForm({ ...form, diaInteiro: e.target.checked })} /> Dia inteiro</label>
        {!form.diaInteiro && (
          <div className="grid g-2" style={{ gap: 10 }}>
            <label className="field"><span>Das</span><input className="input" type="time" value={form.horaInicio} onChange={(e) => setForm({ ...form, horaInicio: e.target.value })} /></label>
            <label className="field"><span>Até</span><input className="input" type="time" value={form.horaFim} onChange={(e) => setForm({ ...form, horaFim: e.target.value })} /></label>
          </div>
        )}
        <label className="field"><span>Motivo (só a equipe vê)</span><input className="input" value={form.motivo} maxLength={120} placeholder="Ex.: Férias, consulta médica, curso" onChange={(e) => setForm({ ...form, motivo: e.target.value })} /></label>
        {erro && <p className="chip err" role="alert">{erro}</p>}
        <button className="btn btn-primary" disabled={!pode}><I.plus size={16} /> Bloquear na agenda</button>
      </form>

      <section className="card">
        <div className="card-head"><h2>Bloqueios cadastrados</h2><span className="small muted">{lista.length}</span></div>
        <div className="list">
          {lista.map((u) => {
            const passado = u.fim < hoje();
            const choques = conflitantes(u);
            return (
              <div key={u.id} className="list-row" style={{ gridTemplateColumns: "1fr auto", opacity: passado ? 0.55 : 1 }}>
                <div>
                  <b>{u.inicio === u.fim ? br(u.inicio) : `${br(u.inicio)} a ${br(u.fim)}`}</b>
                  <span className="small muted" style={{ display: "block" }}>{u.horaInicio ? `${u.horaInicio} às ${u.horaFim}` : "Dia inteiro"} · {u.motivo}{passado ? " · encerrado" : ""}</span>
                  {choques.length > 0 && <span className="chip warn" style={{ marginTop: 6 }}>{choques.length} agendamento(s) já marcados neste período — reagende na Agenda</span>}
                </div>
                <button className="icon-btn sm" disabled={!pode} onClick={() => remover(u)} aria-label="Remover bloqueio"><I.trash size={16} /></button>
              </div>
            );
          })}
          {!lista.length && <Empty titulo="Nenhum bloqueio" texto="Sua agenda segue o horário de atendimento configurado." />}
        </div>
      </section>
    </div>
  );
}
