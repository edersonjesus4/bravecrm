"use client";
import { useEffect, useRef, useState } from "react";
import { MARCOS_PARADO, brl, diasParadoNoFunil, idade, leadsParados, linkWhatsApp, perdaDoCliente, preencherModelo, telefoneTexto } from "@/lib/domain";
import { etapasOrdenadas, useStore } from "@/lib/store";
import { I, WhatsAppLogo } from "@/components/icons";
import { useOverlay } from "@/components/overlays";
import { ReadOnlyNotice } from "@/components/ui";
import { ContatoCard } from "@/components/contato-card";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Hourglass, XCircle } from "lucide-react";

export default function Funil() {
  const s = useStore();
  const { open } = useOverlay();
  const d = s.data!;
  const [busca, setBusca] = useState("");
  // Filtro de leads parados (5, 10, 15 ou 30+ dias). ?parados=1 abre já filtrado a partir de 5 dias.
  const [parados, setParados] = useState<number | null>(null);
  useEffect(() => { if (new URLSearchParams(location.search).get("parados")) setParados(5); }, []);
  const [drag, setDrag] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const etapas = etapasOrdenadas(d);
  const modelo = d.templates.find((t) => t.canal === "whatsapp");
  const pode = s.can("editar");
  const board = useRef<HTMLDivElement>(null);
  const pan = useRef<{ x: number; left: number; moved: boolean } | null>(null);
  const [panning, setPanning] = useState(false);
  const [bordas, setBordas] = useState({ esq: false, dir: false });

  // Clique e arraste no fundo do quadro para ver as etapas da esquerda e da direita (como no Trello).
  function iniciarPan(e: React.PointerEvent<HTMLDivElement>) {
    if (e.pointerType !== "mouse" || e.button !== 0) return;
    if ((e.target as HTMLElement).closest(".k-card, button, select, input, a, textarea")) return;
    pan.current = { x: e.clientX, left: board.current!.scrollLeft, moved: false };
    board.current!.setPointerCapture(e.pointerId);
    setPanning(true);
  }
  function moverPan(e: React.PointerEvent<HTMLDivElement>) {
    if (!pan.current || !board.current) return;
    const dx = e.clientX - pan.current.x;
    if (Math.abs(dx) > 3) pan.current.moved = true;
    board.current.scrollLeft = pan.current.left - dx;
  }
  function fimPan(e: React.PointerEvent<HTMLDivElement>) {
    if (!pan.current) return;
    board.current?.releasePointerCapture(e.pointerId);
    pan.current = null; setPanning(false);
  }
  const rolar = (dir: number) => board.current?.scrollBy({ left: dir * Math.max(300, board.current.clientWidth * 0.8), behavior: "smooth" });
  const atualizarBordas = () => {
    const b = board.current;
    if (b) setBordas({ esq: b.scrollLeft > 8, dir: b.scrollLeft + b.clientWidth < b.scrollWidth - 8 });
  };
  useEffect(() => {
    atualizarBordas();
    window.addEventListener("resize", atualizarBordas);
    return () => window.removeEventListener("resize", atualizarBordas);
  }, [d.stages.length]);
  // Ao arrastar um cartão perto da borda, o quadro rola sozinho.
  function autoRolar(e: React.DragEvent) {
    const b = board.current;
    if (!b || !drag) return;
    const r = b.getBoundingClientRect();
    if (e.clientX < r.left + 70) b.scrollLeft -= 18;
    else if (e.clientX > r.right - 70) b.scrollLeft += 18;
  }

  const ops = d.opportunities.filter((o) => {
    if (o.arquivada) return false;
    const c = d.clients.find((x) => x.id === o.clientId);
    if (!c || c.arquivado) return false;
    const q = busca.trim().toLowerCase();
    if (parados) {
      const t = d.stages.find((s) => s.id === o.stageId)?.tipo;
      if (t === "concluido" || t === "perda" || diasParadoNoFunil(o) < parados) return false;
    }
    return !q || c.nome.toLowerCase().includes(q) || (c.whatsapp ?? "").includes(q.replace(/\D/g, "") || "§");
  });

  const qtdPerdidos = d.clients.filter((c) => !c.arquivado && perdaDoCliente(d, c.id)).length;

  function mover(opId: string, stageId: string) {
    const st = d.stages.find((x) => x.id === stageId);
    if (st?.exigeMotivoPerda) open({ t: "perda", opId, stageId });
    else s.moveOpportunity(opId, stageId);
  }

  return (
    <>
      <div className="page-head">
        <div><h1>Funil comercial</h1><p>Arraste os cartões entre etapas. Clique e arraste o fundo do quadro para ver as etapas dos lados.</p></div>
        <div className="row wrap">
          <label className="sr-only" htmlFor="busca">Buscar</label>
          <input id="busca" className="input" style={{ width: 240 }} placeholder="Buscar nome ou WhatsApp" value={busca} onChange={(e) => setBusca(e.target.value)} />
          <Link className="btn btn-perdidos" href="/carteira?aba=perdidos" title="Clientes perdidos e desqualificados — trabalhe com campanhas para recuperar"><XCircle size={18} /> Perdidos{qtdPerdidos ? <span className="count">{qtdPerdidos}</span> : null}</Link>
          {pode && <button className="btn btn-primary" onClick={() => open({ t: "novo", destino: "funil" })}><I.plus size={18} /> Cadastrar cliente</button>}
        </div>
      </div>
      <ReadOnlyNotice />
      {(() => {
        const lista = leadsParados(d);
        if (!lista.length) return null;
        return (
          <div className="parados-resumo" role="group" aria-label="Leads parados no funil">
            <span className="small"><Hourglass size={15} aria-hidden="true" /> <b>Leads parados</b></span>
            {MARCOS_PARADO.map((m) => {
              const n = lista.filter((x) => x.dias >= m).length;
              return <button key={m} type="button" className={`parado-${m}${parados === m ? " on" : ""}`} aria-pressed={parados === m} disabled={!n} onClick={() => setParados(parados === m ? null : m)}>{m}+ dias: {n}</button>;
            })}
            {parados && <button type="button" className="link-btn small" onClick={() => setParados(null)}>Mostrar todos</button>}
          </div>
        );
      })()}

      <div className="kanban-wrap">
      {bordas.esq && <button className="kanban-nav esq" onClick={() => rolar(-1)} aria-label="Ver etapas à esquerda"><ChevronLeft size={22} /></button>}
      {bordas.dir && <button className="kanban-nav dir" onClick={() => rolar(1)} aria-label="Ver etapas à direita"><ChevronRight size={22} /></button>}
      <div ref={board} className={`kanban${panning ? " panning" : ""}`} role="list" aria-label="Etapas do funil"
        onPointerDown={iniciarPan} onPointerMove={moverPan} onPointerUp={fimPan} onPointerCancel={fimPan} onScroll={atualizarBordas} onDragOver={autoRolar}>
        {etapas.map((st) => {
          const col = ops.filter((o) => o.stageId === st.id).sort((x, y) => y.atualizadoEm.localeCompare(x.atualizadoEm));
          const total = col.reduce((t, o) => t + o.valor, 0);
          const soltar = {
            onDragOver: (e: React.DragEvent) => { if (pode && drag) { e.preventDefault(); setOver(st.id); } },
            onDragLeave: () => setOver(null),
            onDrop: (e: React.DragEvent) => { e.preventDefault(); setOver(null); if (drag) mover(drag, st.id); setDrag(null); },
          };
          // Perdidos saem do funil: a etapa vira só um lugar para soltar; os clientes ficam em Carteira › Perdidos.
          if (st.tipo === "perda") return (
            <section key={st.id} role="listitem" aria-label={`${st.nome}: solte aqui para marcar como perdido`} className={`column column-perda${over === st.id ? " drop" : ""}`} {...soltar}>
              <div className="column-head"><div><h3>{st.nome}</h3><span className="small muted">vai para a Carteira</span></div><span className="count">{col.length}</span></div>
              <div className="perda-zona"><b>Solte aqui para marcar como perdido</b><span className="small">O cliente sai do funil e fica na aba Perdidos da Carteira, para ser trabalhado depois (inclusive em campanhas).</span><Link className="btn btn-ghost btn-sm" href="/carteira?aba=perdidos">Ver perdidos ({col.length})</Link></div>
            </section>
          );
          return (
            <section key={st.id} role="listitem" aria-label={`${st.nome}: ${col.length} oportunidades`} className={`column${over === st.id ? " drop" : ""}`} {...soltar}>
              <div className="column-head">
                <div>
                  <h3>{st.nome}</h3>
                  <span className="small muted num">{brl(total)}</span>
                </div>
                <span className="count">{col.length}</span>
              </div>
              {col.map((o) => {
                const c = d.clients.find((x) => x.id === o.clientId)!;
                const perda = etapas.find((x) => x.tipo === "perda");
                const ganho = etapas.find((x) => x.tipo === "concluido");
                return (
                  <ContatoCard key={o.id} client={c} op={o} className={drag === o.id ? "dragging" : ""} draggable={pode}
                    onDragStart={(e) => { setDrag(o.id); e.dataTransfer.effectAllowed = "move"; }} onDragEnd={() => { setDrag(null); setOver(null); }}
                    onPerder={perda ? () => mover(o.id, perda.id) : undefined}
                    onGanhar={ganho && st.tipo !== "concluido" ? () => { s.moveOpportunity(o.id, ganho.id); s.toast(`${c.nome} marcado como ganho.`); } : undefined}
                    remover={{ rotulo: "Remover do funil", confirmar: `Remover ${c.nome} do funil? Carteira, agenda e follow-ups continuam como estão.`, acao: () => s.mutate("editar", "Removido do funil", c.nome, (dd) => { const x = dd.opportunities.find((y) => y.id === o.id); if (x) { x.arquivada = true; x.atualizadoEm = new Date().toISOString(); } }, "Removido do funil.") }} />
                );
              })}
              {!col.length && <p className="small muted" style={{ textAlign: "center", padding: 20 }}>Solte um cartão aqui</p>}
            </section>
          );
        })}      </div>
      </div>
    </>
  );
}
