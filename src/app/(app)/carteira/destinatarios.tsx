"use client";
// Escolha de quem recebe a campanha: marcar na lista da carteira (com filtros), colar números novos
// separados por vírgula ou linha, e salvar/reusar listas personalizadas.
import { useMemo, useState } from "react";
import { useStore } from "@/lib/store";
import { diasSemAtendimento, normalizarTelefone, perdaDoCliente, porNome, telefoneTexto, telefoneValido, uid } from "@/lib/domain";
import { chatPhone } from "@/lib/chat";
import { DiasSemChip, TempChip } from "@/components/ui";
import type { ContatoAvulso } from "@/lib/types";
import { Search, ListPlus, Trash2, Users, ClipboardList, Bookmark } from "lucide-react";

type Aba = "carteira" | "colar" | "listas";
type Filtro = "todos" | "inativos" | "quentes" | "consentidos" | "etiqueta" | "selecionados" | "perdidos";

export interface Selecao { ids: string[]; avulsos: ContatoAvulso[] }

/** Lê “Maria - 11 98888-7777, 21999990000; João 31 98877-6655” → contatos válidos e inválidos. */
export function lerNumeros(texto: string): { validos: ContatoAvulso[]; invalidos: string[] } {
  const validos: ContatoAvulso[] = [];
  const invalidos: string[] = [];
  const vistos = new Set<string>();
  for (const parte of texto.split(/[,;\n\r\t]+/).map((x) => x.trim()).filter(Boolean)) {
    const digitos = parte.replace(/\D/g, "");
    const nome = parte.replace(/[+\d()\s.-]+$/, "").replace(/[-–:|]\s*$/, "").replace(/^[+\d()\s.-]+/, "").trim();
    const tel = normalizarTelefone(digitos);
    if (!telefoneValido(tel)) { invalidos.push(parte); continue; }
    if (vistos.has(chatPhone(tel))) continue;
    vistos.add(chatPhone(tel));
    validos.push({ whatsapp: tel, ...(nome && !/\d/.test(nome) ? { nome: nome.slice(0, 80) } : {}) });
  }
  return { validos, invalidos };
}

export function Destinatarios({ valor, onChange }: { valor: Selecao; onChange(v: Selecao): void }) {
  const s = useStore();
  const d = s.data!;
  const [aba, setAba] = useState<Aba>("carteira");
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const [dias, setDias] = useState(60);
  const [etiqueta, setEtiqueta] = useState("");
  const [colado, setColado] = useState("");
  const [nomeLista, setNomeLista] = useState("");
  const sel = useMemo(() => new Set(valor.ids), [valor.ids]);
  const etiquetas = useMemo(() => [...new Set(d.clients.flatMap((c) => c.etiquetas))].sort(), [d.clients]);
  const comWhats = useMemo(() => d.clients.filter((c) => !c.arquivado && c.whatsapp), [d.clients]);

  const visiveis = comWhats.filter((c) => {
    if (filtro === "inativos" && (diasSemAtendimento(c) ?? -1) < dias) return false;
    if (filtro === "quentes" && c.temperatura !== "quente") return false;
    if (filtro === "consentidos" && !c.consentimentoMarketing) return false;
    if (filtro === "etiqueta" && (!etiqueta || !c.etiquetas.includes(etiqueta))) return false;
    if (filtro === "selecionados" && !sel.has(c.id)) return false;
    if (filtro === "perdidos" && !perdaDoCliente(d, c.id)) return false;
    const q = busca.trim().toLowerCase();
    return !q || c.nome.toLowerCase().includes(q) || (c.whatsapp ?? "").includes(q.replace(/\D/g, "") || "§");
  }).sort(porNome);
  const todosVisiveis = visiveis.length > 0 && visiveis.every((c) => sel.has(c.id));

  const alternar = (id: string) => onChange({ ...valor, ids: sel.has(id) ? valor.ids.filter((x) => x !== id) : [...valor.ids, id] });
  const marcarVisiveis = (marcar: boolean) => {
    const ids = new Set(valor.ids);
    visiveis.forEach((c) => (marcar ? ids.add(c.id) : ids.delete(c.id)));
    onChange({ ...valor, ids: [...ids] });
  };

  // Números colados: quem já é da carteira entra como ficha; o resto vira contato avulso.
  const lidos = useMemo(() => lerNumeros(colado), [colado]);
  const naCarteira = lidos.validos.map((v) => ({ v, c: comWhats.find((c) => chatPhone(c.whatsapp!) === chatPhone(v.whatsapp)) }));
  function adicionarColados() {
    const ids = new Set(valor.ids);
    const avulsos = [...valor.avulsos];
    for (const { v, c } of naCarteira) {
      if (c) ids.add(c.id);
      else if (!avulsos.some((a) => chatPhone(a.whatsapp) === chatPhone(v.whatsapp))) avulsos.push(v);
    }
    onChange({ ids: [...ids], avulsos });
    setColado("");
  }

  function salvarLista() {
    const nome = nomeLista.trim();
    if (!nome) return;
    const lista = { id: uid("ls"), nome, clientIds: valor.ids, avulsos: valor.avulsos, criadoEm: new Date().toISOString() };
    s.mutate("editar", "Lista de contatos salva", `${nome} (${valor.ids.length + valor.avulsos.length})`, (dd) => { dd.listasContatos = [lista, ...(dd.listasContatos ?? [])]; }, `Lista “${nome}” salva.`);
    setNomeLista("");
  }
  function usarLista(id: string, substituir: boolean) {
    const l = d.listasContatos?.find((x) => x.id === id);
    if (!l) return;
    const ids = new Set(substituir ? [] : valor.ids);
    l.clientIds.filter((x) => d.clients.some((c) => c.id === x && !c.arquivado)).forEach((x) => ids.add(x));
    const avulsos = substituir ? [] : [...valor.avulsos];
    for (const a of l.avulsos) if (!avulsos.some((b) => chatPhone(b.whatsapp) === chatPhone(a.whatsapp))) avulsos.push(a);
    onChange({ ids: [...ids], avulsos });
  }

  const semConsent = valor.ids.filter((id) => !d.clients.find((c) => c.id === id)?.consentimentoMarketing).length;

  return (
    <div className="dest">
      <div className="dest-resumo">
        <span><Users size={16} /> <b className="num">{valor.ids.length}</b> da carteira</span>
        <span><ClipboardList size={16} /> <b className="num">{valor.avulsos.length}</b> número(s) novo(s)</span>
        <span className="dest-total">Total: <b className="num">{valor.ids.length + valor.avulsos.length}</b></span>
        {(valor.ids.length + valor.avulsos.length) > 0 && <button type="button" className="link-btn small" onClick={() => onChange({ ids: [], avulsos: [] })}>Limpar tudo</button>}
      </div>

      <div className="segmented dest-abas" role="tablist" aria-label="Como escolher os contatos">
        <button type="button" role="tab" aria-selected={aba === "carteira"} onClick={() => setAba("carteira")}>Escolher da carteira</button>
        <button type="button" role="tab" aria-selected={aba === "colar"} onClick={() => setAba("colar")}>Colar números</button>
        <button type="button" role="tab" aria-selected={aba === "listas"} onClick={() => setAba("listas")}>Listas salvas{d.listasContatos?.length ? ` (${d.listasContatos.length})` : ""}</button>
      </div>

      {aba === "carteira" && (
        <div className="stack" style={{ gap: 10 }}>
          <div className="dest-filtros">
            {([["todos", "Todos"], ["selecionados", `Marcados (${valor.ids.length})`], ["inativos", "Sem atendimento"], ["quentes", "Leads quentes"], ["perdidos", "Perdidos"], ["consentidos", "Aceitam promoções"], ...(etiquetas.length ? [["etiqueta", "Etiqueta"]] : [])] as [Filtro, string][]).map(([k, l]) => (
              <button key={k} type="button" className={`chip-btn${filtro === k ? " on" : ""}`} onClick={() => setFiltro(k)}>{l}</button>
            ))}
          </div>
          <div className="row wrap" style={{ gap: 8 }}>
            <label className="dest-busca"><Search size={16} /><input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar nome ou telefone" aria-label="Buscar contato" /></label>
            {filtro === "inativos" && <select className="input" style={{ width: "auto" }} value={dias} onChange={(e) => setDias(Number(e.target.value))} aria-label="Dias sem atendimento">{[30, 60, 90, 120, 180, 365].map((x) => <option key={x} value={x}>há {x}+ dias</option>)}</select>}
            {filtro === "etiqueta" && <select className="input" style={{ width: "auto" }} value={etiqueta} onChange={(e) => setEtiqueta(e.target.value)} aria-label="Etiqueta"><option value="">Escolha a etiqueta</option>{etiquetas.map((x) => <option key={x}>{x}</option>)}</select>}
          </div>
          <div className="dest-lista" role="list" aria-label="Contatos da carteira">
            <label className="dest-item dest-todos">
              <input type="checkbox" checked={todosVisiveis} onChange={(e) => marcarVisiveis(e.target.checked)} />
              <span><b>{todosVisiveis ? "Desmarcar" : "Marcar"} todos os {visiveis.length} da lista</b></span>
            </label>
            {visiveis.map((c) => (
              <label key={c.id} className={`dest-item${sel.has(c.id) ? " on" : ""}`} role="listitem">
                <input type="checkbox" checked={sel.has(c.id)} onChange={() => alternar(c.id)} />
                <span className="dest-nome"><b>{c.nome}</b><small>{telefoneTexto(c.whatsapp)}{!c.consentimentoMarketing ? " · sem consentimento" : ""}</small></span>
                <span className="dest-tags"><TempChip t={c.temperatura} /><DiasSemChip dias={diasSemAtendimento(c)} /></span>
              </label>
            ))}
            {!visiveis.length && <p className="small muted" style={{ padding: 14 }}>Nenhum contato com WhatsApp neste filtro.</p>}
          </div>
        </div>
      )}

      {aba === "colar" && (
        <div className="stack" style={{ gap: 10 }}>
          <label className="field"><span>Cole os números com DDD, separados por vírgula, ponto e vírgula ou um por linha. Pode colocar o nome antes.</span>
            <textarea className="input" rows={5} value={colado} onChange={(e) => setColado(e.target.value)} placeholder={"Maria - (11) 98888-7777, João 21999990000\n31 98877-6655"} />
          </label>
          {colado.trim() && (
            <div className="dest-colados small">
              <span className="chip ok">{lidos.validos.length} válido(s)</span>
              {naCarteira.some((x) => x.c) && <span className="chip iris">{naCarteira.filter((x) => x.c).length} já na carteira</span>}
              {lidos.invalidos.length > 0 && <span className="chip err" title={lidos.invalidos.join(", ")}>{lidos.invalidos.length} inválido(s): {lidos.invalidos.slice(0, 3).join(", ")}{lidos.invalidos.length > 3 ? "…" : ""}</span>}
            </div>
          )}
          <button type="button" className="btn btn-dark btn-sm" style={{ width: "fit-content" }} disabled={!lidos.validos.length} onClick={adicionarColados}><ListPlus size={16} /> Adicionar {lidos.validos.length || ""} à campanha</button>
          {valor.avulsos.length > 0 && (
            <div className="dest-lista" style={{ maxHeight: 200 }}>
              {valor.avulsos.map((a) => (
                <div key={a.whatsapp} className="dest-item">
                  <span className="dest-nome"><b>{a.nome || "Contato novo"}</b><small>{telefoneTexto(a.whatsapp)}</small></span>
                  <button type="button" className="icon-btn sm" aria-label={`Remover ${a.whatsapp}`} onClick={() => onChange({ ...valor, avulsos: valor.avulsos.filter((x) => x.whatsapp !== a.whatsapp) })}><Trash2 size={14} /></button>
                </div>
              ))}
            </div>
          )}
          <p className="small muted">Números novos recebem a mensagem e passam a aparecer nas Conversas quando responderem. Envie só para quem conhece sua empresa.</p>
        </div>
      )}

      {aba === "listas" && (
        <div className="stack" style={{ gap: 10 }}>
          <div className="row wrap" style={{ gap: 8 }}>
            <input className="input" style={{ flex: "1 1 200px" }} value={nomeLista} maxLength={60} onChange={(e) => setNomeLista(e.target.value)} placeholder="Nome da lista (ex.: Clientes VIP)" aria-label="Nome da nova lista" />
            <button type="button" className="btn btn-dark btn-sm" disabled={!nomeLista.trim() || !(valor.ids.length + valor.avulsos.length)} onClick={salvarLista}><Bookmark size={15} /> Salvar seleção atual</button>
          </div>
          <div className="dest-lista" style={{ maxHeight: 260 }}>
            {(d.listasContatos ?? []).map((l) => (
              <div key={l.id} className="dest-item">
                <span className="dest-nome"><b>{l.nome}</b><small>{l.clientIds.length} da carteira · {l.avulsos.length} número(s) novo(s)</small></span>
                <span className="row" style={{ gap: 6 }}>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => usarLista(l.id, false)}>Somar</button>
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => usarLista(l.id, true)}>Usar só esta</button>
                  <button type="button" className="icon-btn sm" aria-label={`Excluir lista ${l.nome}`} onClick={() => { if (confirm(`Excluir a lista “${l.nome}”? Os contatos continuam na carteira.`)) s.mutate("editar", "Lista excluída", l.nome, (dd) => { dd.listasContatos = (dd.listasContatos ?? []).filter((x) => x.id !== l.id); }, "Lista excluída."); }}><Trash2 size={14} /></button>
                </span>
              </div>
            ))}
            {!d.listasContatos?.length && <p className="small muted" style={{ padding: 14 }}>Monte uma seleção (pela carteira ou colando números) e salve aqui para usar em outras campanhas.</p>}
          </div>
        </div>
      )}

      {semConsent > 0 && <p className="chip warn" style={{ height: "auto", padding: 10, borderRadius: 12 }}>{semConsent} contato(s) marcado(s) não autorizaram promoções na ficha. Mensagens para quem não espera aumentam o risco de bloqueio do seu número. <button type="button" className="link-btn" onClick={() => onChange({ ...valor, ids: valor.ids.filter((id) => d.clients.find((c) => c.id === id)?.consentimentoMarketing) })}>Remover esses</button></p>}
    </div>
  );
}
