"use client";
import { useState } from "react";
import { dataLonga } from "@/lib/domain";
import { useStore } from "@/lib/store";
import { I } from "@/components/icons";
import { useOverlay } from "@/components/overlays";
import { Avatar, Empty, ReadOnlyNotice } from "@/components/ui";
import { BotaoCobrar } from "@/components/cobrar";

type F = "todos" | "hoje" | "vencidos" | "proximos" | "concluidos";

export default function FollowUps() {
  const s = useStore();
  const { open } = useOverlay();
  const d = s.data!;
  const [f, setF] = useState<F>("todos");
  const [meus, setMeus] = useState(false);
  const ini = new Date(new Date().setHours(0, 0, 0, 0)).getTime();
  const fim = ini + 86_400_000;
  const lista = d.followUps.filter((x) => {
    const t = new Date(x.prazo).getTime();
    if (meus && x.responsavelId !== s.me!.id) return false;
    if (d.clients.find((c) => c.id === x.clientId)?.arquivado) return false;
    if (f === "concluidos") return x.status === "concluida";
    if (x.status !== "pendente") return false;
    if (f === "todos") return true;
    if (f === "hoje") return t < fim;
    if (f === "vencidos") return t < ini;
    return t >= fim;
  }).sort((a, b) => a.prazo.localeCompare(b.prazo));
  const total = (k: F) => d.followUps.filter((x) => {
    const t = new Date(x.prazo).getTime();
    if (k === "concluidos") return x.status === "concluida";
    if (x.status !== "pendente") return false;
    if (d.clients.find((c) => c.id === x.clientId)?.arquivado) return false;
    if (k === "todos") return true;
    return k === "hoje" ? t < fim : k === "vencidos" ? t < ini : t >= fim;
  }).length;

  return (
    <>
      <div className="page-head">
        <div><h1>Follow-ups</h1><p>Retornos com prazo, responsável e vínculo com a ficha. Lembretes de agendamento são criados automaticamente.</p></div>
        <label className="check"><input type="checkbox" checked={meus} onChange={(e) => setMeus(e.target.checked)} /> Somente os meus</label>
      </div>
      <ReadOnlyNotice />
      <div className="segmented" role="tablist" style={{ marginBottom: 16 }}>
        {([["todos", "Todos"], ["hoje", "Hoje"], ["vencidos", "Vencidos"], ["proximos", "Próximos"], ["concluidos", "Concluídos"]] as [F, string][]).map(([k, l]) => (
          <button key={k} role="tab" aria-selected={f === k} onClick={() => setF(k)}>{l} ({total(k)})</button>
        ))}
      </div>
      <section className="card">
        <div className="list">
          {lista.map((x) => {
            const c = d.clients.find((y) => y.id === x.clientId);
            const resp = d.members.find((m) => m.id === x.responsavelId);
            const vencido = x.status === "pendente" && new Date(x.prazo).getTime() < ini;
            if (!c) return null;
            return (
              <div key={x.id} className="list-row" style={{ gridTemplateColumns: "auto 1fr 1.3fr auto auto auto auto" }}>
                <input type="checkbox" checked={x.status === "concluida"} disabled={!s.can("editar")} onChange={() => s.toggleFollowUp(x.id)} aria-label={`Marcar “${x.titulo}” como ${x.status === "concluida" ? "pendente" : "concluído"}`} style={{ width: 20, height: 20, accentColor: "var(--plum)" }} />
                <div className="person"><Avatar nome={c.nome} size="sm" /><div><b>{c.nome}</b><small>{resp ? `Responsável: ${resp.nome}` : "Sem responsável"}</small></div></div>
                <span className="hide-sm" style={{ textDecoration: x.status === "concluida" ? "line-through" : undefined }}>{x.titulo}</span>
                <span className={`chip ${x.status === "concluida" ? "ok" : vencido ? "err" : "warn"}`}>{x.status === "concluida" ? "Concluído" : vencido ? `Vencido · ${dataLonga(x.prazo)}` : dataLonga(x.prazo)}</span>
                {s.can("editar") ? <BotaoCobrar clientId={c.id} compacto /> : <span />}
                <button className="icon-btn sm" onClick={() => open({ t: "ficha", id: c.id })} aria-label={`Abrir ficha de ${c.nome}`}><I.up size={16} /></button>
                {s.can("editar") ? <button className="icon-btn sm" title="Remover este follow-up" aria-label={`Remover follow-up de ${c.nome}`} onClick={() => { if (confirm(`Remover este follow-up de ${c.nome}? Funil, carteira e agenda continuam como estão.`)) s.mutate("editar", "Follow-up removido", `${c.nome}: ${x.titulo}`, (dd) => { dd.followUps = dd.followUps.filter((y) => y.id !== x.id); }, "Follow-up removido."); }}><I.trash size={16} /></button> : <span />}
              </div>
            );
          })}
          {!lista.length && <Empty titulo={f === "todos" ? "Nenhum retorno pendente" : f === "hoje" ? "Todos os retornos de hoje foram concluídos" : "Nada por aqui"} texto="O histórico continua disponível em “Concluídos”." />}
        </div>
      </section>
    </>
  );
}
