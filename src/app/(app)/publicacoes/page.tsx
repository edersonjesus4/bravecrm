"use client";
// Publicações: crie, agende e publique no Instagram (feed, reels, stories), Facebook (feed, stories) e status do WhatsApp.
import { useMemo, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, Copy, List, Plus, RefreshCw, Trash2 } from "lucide-react";
import { useStore } from "@/lib/store";
import { uid } from "@/lib/domain";
import { CANAL_INFO } from "@/components/icons";
import { Empty } from "@/components/ui";
import { ROTULO_STATUS, rotuloDestino } from "@/lib/social";
import { chatFileUrl } from "@/lib/chat";
import type { Postagem } from "@/lib/types";
import { EditorPostagem } from "./editor";

type Vista = "calendario" | "lista";
const SEM = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const diaKey = (x: Date) => x.toLocaleDateString("sv-SE");

export default function Publicacoes() {
  const s = useStore();
  const d = s.data!;
  const pode = s.can("editar");
  const [vista, setVista] = useState<Vista>("calendario");
  const [mes, setMes] = useState(() => { const x = new Date(); return new Date(x.getFullYear(), x.getMonth(), 1); });
  const [editando, setEditando] = useState<{ post?: Postagem; data?: string } | null>(null);
  const [filtro, setFiltro] = useState<"todos" | "agendado" | "publicado" | "rascunho" | "erro">("todos");
  const posts = useMemo(() => [...(d.postagens ?? [])].sort((a, b) => (b.agendadoPara ?? b.criadoEm).localeCompare(a.agendadoPara ?? a.criadoEm)), [d.postagens]);
  const doMes = (dia: Date) => posts.filter((p) => diaKey(new Date(p.agendadoPara ?? p.criadoEm)) === diaKey(dia));
  const agendados = posts.filter((p) => p.status === "agendado").length;
  const publicadosMes = posts.filter((p) => p.status === "publicado" && (p.agendadoPara ?? p.criadoEm).slice(0, 7) === new Date().toISOString().slice(0, 7)).length;
  const comErro = posts.filter((p) => p.status === "erro" || p.status === "parcial").length;

  const ini = new Date(mes); ini.setDate(1 - ini.getDay());
  const dias = Array.from({ length: 42 }, (_, i) => new Date(ini.getFullYear(), ini.getMonth(), ini.getDate() + i));
  const lista = posts.filter((p) => filtro === "todos" ? true : filtro === "erro" ? p.status === "erro" || p.status === "parcial" : p.status === filtro);

  function duplicar(p: Postagem) {
    const novo: Postagem = { ...p, id: uid("pt"), status: "rascunho", resultados: [], agendadoPara: undefined, criadoEm: new Date().toISOString(), criadoPor: s.me?.nome, waReservadoEm: undefined };
    s.mutate("editar", "Publicação duplicada", p.legenda.slice(0, 40), (x) => { x.postagens = [novo, ...(x.postagens ?? [])]; }, "Cópia criada como rascunho.");
  }
  function excluir(p: Postagem) {
    if (!confirm("Excluir esta publicação do Brave? (O que já foi publicado nas redes continua lá.)")) return;
    s.mutate("editar", "Publicação excluída", p.legenda.slice(0, 40), (x) => { x.postagens = (x.postagens ?? []).filter((y) => y.id !== p.id); }, "Publicação excluída.");
  }
  async function tentarDeNovo(p: Postagem) {
    const r = await fetch("/api/social/publicar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ companyId: d.company.id, postId: p.id }) }).catch(() => null);
    if (!r?.ok) s.toast("Não foi possível publicar agora.", "err"); else { s.toast("Publicando de novo…"); setTimeout(() => void s.refresh(), 2500); }
  }

  return (
    <>
      <div className="page-head">
        <div><h1>Publicações</h1><p>Crie, agende e publique no Instagram, Facebook e status do WhatsApp — tudo num lugar só.</p></div>
        {pode && <button className="btn btn-primary" onClick={() => setEditando({})}><Plus size={18} /> Nova publicação</button>}
      </div>

      <div className="pub-resumo">
        <span className="chip iris" style={{ height: "auto", padding: "6px 12px" }}>{agendados} agendada(s)</span>
        <span className="chip ok" style={{ height: "auto", padding: "6px 12px" }}>{publicadosMes} publicada(s) no mês</span>
        {comErro > 0 && <button className="chip err" style={{ height: "auto", padding: "6px 12px", border: 0, cursor: "pointer" }} onClick={() => { setVista("lista"); setFiltro("erro"); }}>{comErro} com erro</button>}
        <div className="segmented" role="group" style={{ marginLeft: "auto" }}>
          <button aria-pressed={vista === "calendario"} onClick={() => setVista("calendario")}><CalendarDays size={15} /> Calendário</button>
          <button aria-pressed={vista === "lista"} onClick={() => setVista("lista")}><List size={15} /> Lista</button>
        </div>
      </div>

      {vista === "calendario" ? (
        <section className="card pub-cal">
          <div className="row between" style={{ marginBottom: 10 }}>
            <button className="icon-btn" onClick={() => setMes(new Date(mes.getFullYear(), mes.getMonth() - 1, 1))} aria-label="Mês anterior"><ChevronLeft size={18} /></button>
            <h2 style={{ textTransform: "capitalize" }}>{mes.toLocaleDateString("pt-BR", { month: "long", year: "numeric" })}</h2>
            <button className="icon-btn" onClick={() => setMes(new Date(mes.getFullYear(), mes.getMonth() + 1, 1))} aria-label="Próximo mês"><ChevronRight size={18} /></button>
          </div>
          <div className="pub-grade">
            {SEM.map((x) => <span key={x} className="pub-sem">{x}</span>)}
            {dias.map((dia) => {
              const lst = doMes(dia);
              const fora = dia.getMonth() !== mes.getMonth();
              const hoje = diaKey(dia) === diaKey(new Date());
              const passado = diaKey(dia) < diaKey(new Date());
              return (
                <div key={dia.toISOString()} className={`pub-dia${fora ? " fora" : ""}${hoje ? " hoje" : ""}`} onDoubleClick={() => pode && !passado && setEditando({ data: diaKey(dia) })}>
                  <div className="row between"><span className="pub-num">{dia.getDate()}</span>{pode && !passado && <button className="pub-add" onClick={() => setEditando({ data: diaKey(dia) })} aria-label={`Nova publicação em ${dia.toLocaleDateString("pt-BR")}`}><Plus size={13} /></button>}</div>
                  {lst.slice(0, 3).map((p) => (
                    <button key={p.id} className={`pub-chip st-${p.status}`} onClick={() => setEditando({ post: p })} title={p.legenda}>
                      <span className="pub-redes">{[...new Set(p.destinos.map((x) => x.rede))].map((r) => { const L = CANAL_INFO[r].Logo; return <span key={r} className="pub-rede" style={{ background: CANAL_INFO[r].fundo }}><L size={9} /></span>; })}</span>
                      <span className="pub-hora">{p.agendadoPara ? new Date(p.agendadoPara).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) : "—"}</span>
                      <span className="pub-txt">{p.legenda || "(sem legenda)"}</span>
                    </button>
                  ))}
                  {lst.length > 3 && <button className="link-btn small" onClick={() => { setVista("lista"); }}>+{lst.length - 3}</button>}
                </div>
              );
            })}
          </div>
          <p className="small muted" style={{ marginTop: 8 }}>Dica: clique no + de um dia (ou dê dois cliques) para agendar uma publicação nele.</p>
        </section>
      ) : (
        <section className="card">
          <div className="segmented" role="tablist" style={{ marginBottom: 12, flexWrap: "wrap", height: "auto" }}>
            {([["todos", "Todas"], ["agendado", "Agendadas"], ["publicado", "Publicadas"], ["rascunho", "Rascunhos"], ["erro", "Com erro"]] as [typeof filtro, string][]).map(([k, l]) => <button key={k} role="tab" aria-selected={filtro === k} onClick={() => setFiltro(k)}>{l}</button>)}
          </div>
          <ul className="pub-lista">
            {lista.map((p) => {
              const [rot, cls] = ROTULO_STATUS[p.status];
              const m = p.midias[0];
              return (
                <li key={p.id}>
                  <button className="pub-thumb" onClick={() => setEditando({ post: p })} aria-label="Abrir publicação">
                    {m ? (m.tipo.startsWith("video/") ? <video src={chatFileUrl(m.caminho)} muted preload="metadata" /> : <img src={chatFileUrl(m.caminho)} alt="" />) : <span className="small muted">Texto</span>}
                    {p.midias.length > 1 && <span className="pub-qtd">{p.midias.length}</span>}
                  </button>
                  <div className="pub-info">
                    <div className="row wrap" style={{ gap: 6 }}><span className={`chip ${cls}`} style={{ height: 22 }}>{rot}</span><span className="small muted">{p.agendadoPara ? new Date(p.agendadoPara).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "Sem data"}</span></div>
                    <p className="pub-leg">{p.legenda || "(sem legenda)"}</p>
                    <div className="row wrap" style={{ gap: 6 }}>
                      {p.destinos.map((dest) => {
                        const r = p.resultados.filter((x) => x.rede === dest.rede && x.formato === dest.formato).at(-1);
                        return <span key={`${dest.rede}${dest.formato}`} className={`chip ${r ? (r.ok ? "ok" : "err") : ""}`} style={{ height: "auto", padding: "3px 8px" }} title={r?.erro}>{rotuloDestino(dest)}{r && !r.ok ? " · erro" : ""}</span>;
                      })}
                    </div>
                    {p.resultados.filter((x) => !x.ok).slice(-2).map((x, i) => <p key={i} className="small" style={{ color: "var(--danger)" }}>{rotuloDestino(x)}: {x.erro}</p>)}
                  </div>
                  {pode && (
                    <div className="pub-acoes">
                      {(p.status === "erro" || p.status === "parcial") && <button className="btn btn-ghost btn-sm" onClick={() => void tentarDeNovo(p)}><RefreshCw size={14} /> Tentar de novo</button>}
                      <button className="icon-btn sm" onClick={() => duplicar(p)} aria-label="Duplicar" title="Duplicar"><Copy size={15} /></button>
                      <button className="icon-btn sm" onClick={() => excluir(p)} aria-label="Excluir" title="Excluir"><Trash2 size={15} /></button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          {!lista.length && <Empty titulo="Nenhuma publicação aqui" texto="Clique em “Nova publicação” para criar seu primeiro post." />}
        </section>
      )}

      {editando && <EditorPostagem inicial={editando.post} dataInicial={editando.data} onClose={() => setEditando(null)} />}
    </>
  );
}
