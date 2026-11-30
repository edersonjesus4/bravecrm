"use client";
import { useEffect, useMemo, useState } from "react";
import { dataLonga, diasSemAtendimento, perdaDoCliente, porNome, telefoneTexto, ultimoAtendimentoDe } from "@/lib/domain";
import { ContatoCard } from "@/components/contato-card";
import { LayoutGrid, List, Search } from "lucide-react";
import type { Client } from "@/lib/types";

const semAcento = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
function bate(c: Client, q: string) {
  const t = semAcento(q.trim());
  const dig = q.replace(/\D/g, "");
  return semAcento(c.nome).includes(t) || (dig.length >= 3 && (c.whatsapp ?? "").includes(dig)) || (!!c.email && c.email.toLowerCase().includes(t));
}
import { useStore } from "@/lib/store";
import { I } from "@/components/icons";
import { FileSpreadsheet } from "lucide-react";
import { useOverlay } from "@/components/overlays";
import { Avatar, DiasSemChip, Empty, ReadOnlyNotice, TempChip } from "@/components/ui";
import { ImportarContatos } from "./importar";
import { Campanhas } from "./campanhas";

type Filtro = "todos" | "atendidos" | "nao" | "arquivados";
type Aba = "clientes" | "perdidos" | "campanhas";

export default function Carteira() {
  const s = useStore();
  const { open } = useOverlay();
  const d = s.data!;
  const [aba, setAba] = useState<Aba>("clientes");
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const [semDias, setSemDias] = useState(0);
  const [proc, setProc] = useState("");
  const [etiqueta, setEtiqueta] = useState("");
  const [q, setQ] = useState("");
  // Pesquisa ao vivo (sem Enter): ignora acentos e aceita telefone com ou sem pontuação.
  const achados = useMemo(() => q.trim().length < 2 ? [] : d.clients.filter((c) => bate(c, q)).sort(porNome), [d.clients, q]);
  const [sel, setSel] = useState<string[]>([]);
  const [importar, setImportar] = useState(false);
  const [novaCampanha, setNovaCampanha] = useState<string[] | null>(null);
  const [visao, setVisao] = useState<"cartoes" | "lista">("cartoes");
  useEffect(() => {
    const a = new URLSearchParams(location.search).get("aba");
    if (a === "perdidos" || a === "campanhas") setAba(a);
    const v = localStorage.getItem("bravecrm-carteira-visao");
    if (v === "lista" || v === "cartoes") setVisao(v);
  }, []);
  const trocarVisao = (v: "cartoes" | "lista") => { setVisao(v); localStorage.setItem("bravecrm-carteira-visao", v); };
  // Perdidos ficam numa aba própria (saem do funil e da lista principal).
  const perdidos = useMemo(() => d.clients.filter((c) => !c.arquivado && perdaDoCliente(d, c.id)).sort(porNome), [d]);
  const idsPerdidos = useMemo(() => new Set(perdidos.map((c) => c.id)), [perdidos]);

  const etiquetas = useMemo(() => [...new Set(d.clients.flatMap((c) => c.etiquetas))].sort(), [d.clients]);
  const lista = useMemo(() => d.clients.filter((c) => {
    const fora = c.arquivado || c.foraCarteira;
    if (filtro === "arquivados" ? !fora : fora) return false;
    if (idsPerdidos.has(c.id)) return false;
    const ult = ultimoAtendimentoDe(c);
    if (filtro === "atendidos" && !ult) return false;
    if (filtro === "nao" && ult) return false;
    if (semDias && (diasSemAtendimento(c) ?? -1) < semDias) return false;
    if (proc && !d.records.some((r) => r.clientId === c.id && r.servicos.includes(proc))) return false;
    if (etiqueta && !c.etiquetas.includes(etiqueta)) return false;
    if (q && !bate(c, q)) return false;
    return true;
  }).sort(porNome), [d, filtro, semDias, proc, etiqueta, q, idsPerdidos]);

  const ultimoServico = (id: string) => d.records.filter((r) => r.clientId === id).sort((a, b) => (b.data ?? "").localeCompare(a.data ?? ""))[0];
  const todosSel = lista.length > 0 && lista.every((c) => sel.includes(c.id));

  return (
    <>
      <div className="page-head">
        <div><h1>Carteira</h1><p>{d.clients.filter((c) => !c.arquivado).length - perdidos.length} clientes · {perdidos.length} perdido(s) · em ordem alfabética.</p></div>
        <div className="row wrap">
          {s.can("editar") && aba !== "campanhas" && sel.length > 0 && <button className="btn btn-dark" onClick={() => { setNovaCampanha(sel); setAba("campanhas"); }}><I.send size={16} /> Campanha com {sel.length} selecionado(s)</button>}
          {s.can("editar") && <button className="btn btn-ghost" onClick={() => setImportar(true)}><FileSpreadsheet size={16} /> Importar planilha</button>}
          {s.can("editar") && <button className="btn btn-primary" onClick={() => open({ t: "novo", destino: "carteira" })}><I.plus size={18} /> Cadastrar cliente</button>}
        </div>
      </div>
      <ReadOnlyNotice />

      <div className="tabs" role="tablist" aria-label="Seções da carteira">
        <button role="tab" aria-selected={aba === "clientes"} onClick={() => setAba("clientes")}><I.wallet size={18} /> Clientes</button>
        <button role="tab" aria-selected={aba === "perdidos"} onClick={() => { setAba("perdidos"); setSel([]); }}><I.archive size={18} /> Perdidos {perdidos.length > 0 && <span className="unread" style={{ background: "var(--danger-bg)", color: "var(--danger)" }}>{perdidos.length}</span>}</button>
        <button role="tab" aria-selected={aba === "campanhas"} onClick={() => setAba("campanhas")}><I.send size={18} /> Campanhas {(d.campanhas ?? []).some((c) => c.estado === "enviando") && <span className="unread">•</span>}</button>
      </div>

      {aba === "campanhas" ? <Campanhas preSelecionados={novaCampanha} onConsumido={() => { setNovaCampanha(null); setSel([]); }} /> : aba === "perdidos" ? (
        <Perdidos lista={perdidos} sel={sel} setSel={setSel} />
      ) : (
        <>
          <div className="row wrap filtros-carteira" style={{ marginBottom: 16 }}>
            <div className="segmented" role="tablist" aria-label="Filtro da carteira">
              {([["todos", "Todos"], ["atendidos", "Já atendidos"], ["nao", "Ainda não atendidos"], ["arquivados", "Arquivados"]] as [Filtro, string][]).map(([k, l]) => (
                <button key={k} role="tab" aria-selected={filtro === k} onClick={() => setFiltro(k)}>{l}</button>
              ))}
            </div>
            <select className="input" style={{ width: "auto" }} value={semDias} onChange={(e) => setSemDias(Number(e.target.value))} aria-label="Tempo sem atendimento">
              <option value={0}>Qualquer período</option>
              <option value={30}>Sem atendimento há 30+ dias</option>
              <option value={60}>Há 60+ dias</option>
              <option value={90}>Há 90+ dias</option>
              <option value={180}>Há 180+ dias</option>
            </select>
            <select className="input" style={{ width: "auto" }} value={proc} onChange={(e) => setProc(e.target.value)} aria-label="Procedimento">
              <option value="">Todos os procedimentos</option>
              {d.services.map((x) => <option key={x.id}>{x.nome}</option>)}
            </select>
            {etiquetas.length > 0 && <select className="input" style={{ width: "auto" }} value={etiqueta} onChange={(e) => setEtiqueta(e.target.value)} aria-label="Etiqueta">
              <option value="">Todas as etiquetas</option>
              {etiquetas.map((x) => <option key={x}>{x}</option>)}
            </select>}
            <div className="cart-busca">
              <Search size={16} className="cart-busca-ico" aria-hidden="true" />
              <input className="input" type="search" placeholder="Pesquisar nome ou telefone" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Pesquisar cliente" autoComplete="off" />
              {q.trim().length >= 2 && (
                <ul className="cart-busca-res" role="listbox" aria-label="Resultados da pesquisa">
                  {achados.slice(0, 8).map((c) => (
                    <li key={c.id}>
                      <button type="button" className="cart-busca-nome" onClick={() => open({ t: "ficha", id: c.id })}><Avatar nome={c.nome} size="sm" /> <span><b>{c.nome}</b><small>{telefoneTexto(c.whatsapp) || "Sem WhatsApp"}{c.arquivado || c.foraCarteira ? " · arquivado" : ""}</small></span></button>
                      {s.can("editar") && <button type="button" className="btn btn-ghost btn-sm" onClick={() => open({ t: "ficha", id: c.id, editar: true })} aria-label={`Editar ${c.nome}`}><I.edit size={15} /> Editar</button>}
                    </li>
                  ))}
                  {!achados.length && <li className="small muted" style={{ padding: 10 }}>Nenhum cliente encontrado.</li>}
                </ul>
              )}
            </div>
            <div className="segmented" role="group" aria-label="Visualização" style={{ marginLeft: "auto" }}>
              <button aria-pressed={visao === "cartoes"} onClick={() => trocarVisao("cartoes")} title="Cartões"><LayoutGrid size={16} /></button>
              <button aria-pressed={visao === "lista"} onClick={() => trocarVisao("lista")} title="Lista"><List size={16} /></button>
            </div>
          </div>

          {visao === "cartoes" ? (
            <>
              <label className="check small" style={{ marginBottom: 10 }}><input type="checkbox" checked={todosSel} onChange={(e) => setSel(e.target.checked ? lista.map((c) => c.id) : [])} /> Selecionar todos ({lista.length}) para uma campanha</label>
              <div className="ct-grade">
                {lista.map((c) => (
                  <div key={c.id} className={`ct-selecao${sel.includes(c.id) ? " on" : ""}`}>
                    <input type="checkbox" checked={sel.includes(c.id)} onChange={(e) => setSel(e.target.checked ? [...sel, c.id] : sel.filter((x) => x !== c.id))} aria-label={`Selecionar ${c.nome}`} />
                    <ContatoCard client={c} op={d.opportunities.filter((o) => o.clientId === c.id && !o.arquivada).sort((a, b) => b.atualizadoEm.localeCompare(a.atualizadoEm))[0]} />
                  </div>
                ))}
              </div>
              {!lista.length && <section className="card"><Empty titulo="Nenhum cliente com esses filtros" texto="Importe sua planilha de clientes para começar." /></section>}
            </>
          ) : (
          <section className="card" style={{ padding: 8, overflowX: "auto" }}>
            <table className="table">
              <thead><tr>
                <th style={{ width: 36 }}><input type="checkbox" checked={todosSel} onChange={(e) => setSel(e.target.checked ? lista.map((c) => c.id) : [])} aria-label="Selecionar todos da lista" /></th>
                <th>Cliente</th><th className="hide-sm">Último atendimento</th><th>Sem atendimento</th><th className="hide-sm">Contato</th><th></th>
              </tr></thead>
              <tbody>
                {lista.map((c) => {
                  const dias = diasSemAtendimento(c);
                  const r = ultimoServico(c.id);
                  const ult = ultimoAtendimentoDe(c);
                  return (
                    <tr key={c.id}>
                      <td><input type="checkbox" checked={sel.includes(c.id)} onChange={(e) => setSel(e.target.checked ? [...sel, c.id] : sel.filter((x) => x !== c.id))} aria-label={`Selecionar ${c.nome}`} /></td>
                      <td>
                        <button className="person" style={{ background: "none", border: 0, cursor: "pointer", textAlign: "left", padding: 0 }} onClick={() => open({ t: "ficha", id: c.id })}>
                          <Avatar nome={c.nome} size="sm" /><div><b>{c.nome}</b><small className="row wrap" style={{ gap: 6 }}><TempChip t={c.temperatura} />{c.consentimentoMarketing ? "Aceita promoções" : "Sem consentimento de marketing"}</small></div>
                        </button>
                      </td>
                      <td className="hide-sm">{r ? <>{r.data ? dataLonga(r.data) : <span className="muted">Data não registrada</span>}<br /><span className="small muted">{r.servicos.join(" + ")}</span></> : ult ? <>{dataLonga(ult)}<br /><span className="small muted">Informado na ficha</span></> : <span className="muted">Ainda não atendido</span>}</td>
                      <td>{dias !== null ? <DiasSemChip dias={dias} /> : <span className="small muted">—</span>}</td>
                      <td className="hide-sm">{telefoneTexto(c.whatsapp)}</td>
                      <td>
                        <div className="row" style={{ gap: 6, justifyContent: "flex-end" }}>
                          {s.can("editar") && <button className="btn btn-ghost btn-sm" onClick={() => open({ t: "followup", clientId: c.id })} aria-label={`Criar follow-up para ${c.nome}`}><I.bell size={16} /></button>}
                          {s.can("editar") && <button className="btn btn-ghost btn-sm" onClick={() => open({ t: "agendar", clientId: c.id })} aria-label={`Agendar ${c.nome}`}><I.cal size={16} /></button>}
                          {s.can("editar") && <button className="btn btn-ghost btn-sm" onClick={() => open({ t: "registro", clientId: c.id })}>Registrar serviço</button>}
                          {s.can("editar") && <button className="btn btn-ghost btn-sm" onClick={() => open({ t: "ficha", id: c.id, editar: true })} aria-label={`Editar ${c.nome}`} title="Editar contato"><I.edit size={16} /></button>}
                          {s.can("editar") && !c.arquivado && !c.foraCarteira && <button className="btn btn-ghost btn-sm" onClick={() => { if (confirm(`Remover ${c.nome} da carteira? Funil, agenda e follow-ups continuam como estão.`)) s.updateClient(c.id, { foraCarteira: true }); }} aria-label={`Remover ${c.nome} da carteira`} title="Remover da carteira"><I.trash size={16} /></button>}
                          {(c.arquivado || c.foraCarteira) && s.can("editar") && <button className="btn btn-ghost btn-sm" onClick={() => { if (c.foraCarteira) s.updateClient(c.id, { foraCarteira: false }); if (c.arquivado) s.archiveClient(c.id, false); }}>Restaurar</button>}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {!lista.length && <Empty titulo="Nenhum cliente com esses filtros" texto="Importe sua planilha de clientes para começar." />}
          </section>
          )}
        </>
      )}

      {importar && <ImportarContatos onClose={() => setImportar(false)} />}
    </>
  );
}

/** Aba Perdidos: clientes que não fecharam, guardados para reativar depois (ou chamar em campanhas). */
function Perdidos({ lista, sel, setSel }: { lista: import("@/lib/types").Client[]; sel: string[]; setSel(v: string[]): void }) {
  const s = useStore();
  const d = s.data!;
  const pode = s.can("editar");
  const todos = lista.length > 0 && lista.every((c) => sel.includes(c.id));
  if (!lista.length) return <section className="card"><Empty titulo="Nenhum cliente perdido" texto="Quem for marcado como perdido no Funil aparece aqui para ser trabalhado em outro momento." /></section>;
  return (
    <>
      <p className="small muted" style={{ marginBottom: 10 }}>Clientes marcados como perdidos no Funil. Selecione para mandar uma campanha ou reative quem voltar a ter interesse.</p>
      <label className="check small" style={{ marginBottom: 10 }}><input type="checkbox" checked={todos} onChange={(e) => setSel(e.target.checked ? lista.map((c) => c.id) : [])} /> Selecionar todos ({lista.length})</label>
      <div className="ct-grade">
        {lista.map((c) => {
          const op = perdaDoCliente(d, c.id)!;
          return (
            <div key={c.id} className={`ct-selecao${sel.includes(c.id) ? " on" : ""}`}>
              <input type="checkbox" checked={sel.includes(c.id)} onChange={(e) => setSel(e.target.checked ? [...sel, c.id] : sel.filter((x) => x !== c.id))} aria-label={`Selecionar ${c.nome}`} />
              <div className="stack" style={{ gap: 6 }}>
                <ContatoCard client={c} op={op} />
                <div className="perdido-info">
                  <span className="small"><b>Perdido em {dataLonga(op.atualizadoEm)}</b>{op.motivoPerda ? ` · ${op.motivoPerda}` : ""}</span>
                  {pode && <div className="row wrap" style={{ gap: 6 }}>
                    <button className="btn btn-primary btn-sm" onClick={() => s.reativarPerdido(c.id, "funil")}>Voltar ao funil</button>
                    <button className="btn btn-ghost btn-sm" onClick={() => s.reativarPerdido(c.id, "carteira")}>Voltar à carteira</button>
                  </div>}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}
