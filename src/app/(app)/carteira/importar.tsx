"use client";
// Importar contatos de planilha (.xlsx/.xlsm/.csv) para a Carteira, com revisão das duplicidades:
// nada é unificado sem a permissão do usuário.
import { useMemo, useState } from "react";
import { useStore, type ImportRow } from "@/lib/store";
import { normalizarTelefone, telefoneTexto } from "@/lib/domain";
import { chatPhone } from "@/lib/chat";
import { lerPlanilha, linhasParaContatos, mapearColunas, type CampoImport } from "@/lib/planilha";
import { Dialog } from "@/components/ui";
import { FileSpreadsheet } from "lucide-react";

const CAMPOS: [CampoImport, string][] = [["", "Ignorar"], ["nome", "Nome"], ["whatsapp", "WhatsApp / telefone"], ["email", "E-mail"], ["nascimento", "Nascimento"], ["ultimoAtendimento", "Último atendimento"], ["etiquetas", "Etiquetas"], ["notas", "Observações"]];

type Decisao = "unificar" | "separado" | "ignorar";
interface Duplicado { idx: number; row: ImportRow; clientId?: string; clienteNome?: string; comLinha?: number; motivo: string }

const chaveNome = (n: string) => n.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim();

export function ImportarContatos({ onClose }: { onClose(): void }) {
  const s = useStore();
  const d = s.data!;
  const [linhas, setLinhas] = useState<string[][] | null>(null);
  const [arquivo, setArquivo] = useState("");
  const [mapa, setMapa] = useState<CampoImport[]>([]);
  const [cabecalho, setCabecalho] = useState(true);
  const [erro, setErro] = useState("");
  const [lendo, setLendo] = useState(false);
  const [etapa, setEtapa] = useState<"arquivo" | "colunas" | "duplicados">("arquivo");
  const [decisoes, setDecisoes] = useState<Record<number, Decisao>>({});

  async function abrir(file?: File) {
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) { setErro("A planilha pode ter até 15 MB."); return; }
    setLendo(true); setErro("");
    try {
      const l = await lerPlanilha(file);
      if (l.length < 1) throw new Error("A planilha está vazia.");
      setLinhas(l); setArquivo(file.name); setMapa(mapearColunas(l[0]!)); setEtapa("colunas");
    } catch (e) { setErro((e as Error).message || "Não foi possível ler a planilha."); }
    finally { setLendo(false); }
  }

  const contatos = useMemo(() => (linhas ? linhasParaContatos(linhas, mapa, cabecalho) : []), [linhas, mapa, cabecalho]);

  // Duplicidades: com fichas existentes (telefone ou nome igual) e dentro da própria planilha.
  const duplicados = useMemo<Duplicado[]>(() => {
    const out: Duplicado[] = [];
    const vistosTel = new Map<string, number>(), vistosNome = new Map<string, number>();
    contatos.forEach((row, idx) => {
      const tel = row.whatsapp ? chatPhone(row.whatsapp) : "";
      const nome = chaveNome(row.nome);
      const existente = d.clients.find((c) => (tel && c.whatsapp && chatPhone(c.whatsapp) === tel)) ?? d.clients.find((c) => chaveNome(c.nome) === nome && nome.split(" ").length >= 2);
      if (existente) { out.push({ idx, row, clientId: existente.id, clienteNome: existente.nome, motivo: tel && existente.whatsapp && chatPhone(existente.whatsapp) === tel ? "mesmo WhatsApp" : "mesmo nome" }); }
      else {
        const linhaTel = tel ? vistosTel.get(tel) : undefined;
        const linhaNome = vistosNome.get(nome);
        const outra = linhaTel ?? (nome.split(" ").length >= 2 ? linhaNome : undefined);
        if (outra !== undefined) out.push({ idx, row, comLinha: outra, motivo: linhaTel !== undefined ? "WhatsApp repetido na planilha" : "nome repetido na planilha" });
      }
      if (tel && !vistosTel.has(tel)) vistosTel.set(tel, idx);
      if (!vistosNome.has(nome)) vistosNome.set(nome, idx);
    });
    return out;
  }, [contatos, d.clients]);

  function importar() {
    const dupIdx = new Map(duplicados.map((x) => [x.idx, x]));
    const novos: ImportRow[] = [];
    const unificar: { clientId: string; row: ImportRow }[] = [];
    const juntarNaLinha = new Map<number, ImportRow[]>();
    contatos.forEach((row, idx) => {
      const dup = dupIdx.get(idx);
      if (!dup) { novos.push(row); return; }
      const dec = decisoes[idx] ?? "unificar";
      if (dec === "ignorar") return;
      if (dec === "separado") { novos.push(row); return; }
      if (dup.clientId) unificar.push({ clientId: dup.clientId, row });
      else if (dup.comLinha !== undefined) juntarNaLinha.set(dup.comLinha, [...(juntarNaLinha.get(dup.comLinha) ?? []), row]);
    });
    // Linhas repetidas da própria planilha: completam a primeira ocorrência.
    for (const [linha, extras] of juntarNaLinha) {
      const base = contatos[linha];
      const alvo = base && novos.find((n) => n === base);
      if (!alvo) continue;
      for (const e of extras) {
        alvo.whatsapp ??= e.whatsapp; alvo.email ??= e.email; alvo.nascimento ??= e.nascimento;
        if (e.ultimoAtendimento && (!alvo.ultimoAtendimento || e.ultimoAtendimento > alvo.ultimoAtendimento)) alvo.ultimoAtendimento = e.ultimoAtendimento;
        if (e.notas) alvo.notas = alvo.notas ? `${alvo.notas}\n${e.notas}` : e.notas;
        if (e.etiquetas) alvo.etiquetas = [...new Set([...(alvo.etiquetas ?? []), ...e.etiquetas])];
      }
    }
    s.importClients(novos, unificar);
    onClose();
  }

  const temNome = mapa.includes("nome") || mapa.includes("whatsapp");

  return (
    <Dialog wide title="Importar contatos" subtitle="Planilha do Excel (.xlsx ou .xlsm) ou .csv. A leitura acontece no seu computador; macros nunca são executadas." onClose={onClose}>
      {etapa === "arquivo" && (
        <div className="stack">
          <label className="drop-zone" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void abrir(e.dataTransfer.files[0]); }}>
            <FileSpreadsheet size={34} />
            <b>{lendo ? "Lendo a planilha…" : "Escolha ou arraste a planilha aqui"}</b>
            <span className="small muted">Colunas reconhecidas: nome, WhatsApp/telefone, e-mail, nascimento, último atendimento, etiquetas, observações.</span>
            <input type="file" className="sr-only" accept=".xlsx,.xlsm,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel.sheet.macroEnabled.12,text/csv" onChange={(e) => void abrir(e.target.files?.[0])} />
          </label>
          {erro && <p className="chip err" role="alert" style={{ height: "auto", padding: 10 }}>{erro}</p>}
        </div>
      )}

      {etapa === "colunas" && linhas && (
        <div className="stack">
          <p className="small"><b>{arquivo}</b> · {contatos.length} contato(s) encontrados. Confira o que cada coluna significa:</p>
          <label className="check"><input type="checkbox" checked={cabecalho} onChange={(e) => setCabecalho(e.target.checked)} /> A primeira linha é o cabeçalho (títulos das colunas)</label>
          <div style={{ overflowX: "auto" }}>
            <table className="table import-preview">
              <thead><tr>{(linhas[0] ?? []).map((h, i) => (
                <th key={i}>
                  <select className="input" value={mapa[i] ?? ""} onChange={(e) => setMapa((m) => { const n = [...m]; const v = e.target.value as CampoImport; if (v) n.forEach((x, j) => { if (x === v) n[j] = ""; }); n[i] = v; return n; })} aria-label={`Coluna ${i + 1}`}>
                    {CAMPOS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </select>
                  {cabecalho && <small className="muted" style={{ display: "block", marginTop: 4 }}>{h}</small>}
                </th>
              ))}</tr></thead>
              <tbody>{linhas.slice(cabecalho ? 1 : 0, (cabecalho ? 1 : 0) + 5).map((l, r) => <tr key={r}>{(linhas[0] ?? []).map((_, i) => <td key={i} className="small">{l[i] ?? ""}</td>)}</tr>)}</tbody>
            </table>
          </div>
          {!temNome && <p className="chip warn">Marque ao menos a coluna de nome ou de WhatsApp.</p>}
          <div className="dialog-foot">
            <button className="btn btn-ghost" onClick={() => { setEtapa("arquivo"); setLinhas(null); }}>Trocar arquivo</button>
            <button className="btn btn-primary" disabled={!temNome || !contatos.length} onClick={() => (duplicados.length ? setEtapa("duplicados") : importar())}>
              {duplicados.length ? `Revisar ${duplicados.length} duplicidade(s)` : `Importar ${contatos.length} contato(s)`}
            </button>
          </div>
        </div>
      )}

      {etapa === "duplicados" && (
        <div className="stack">
          <p className="small muted">Encontramos contatos que parecem ser a mesma pessoa. Escolha o que fazer com cada um. <b>Unificar</b> completa a ficha existente só com o que estiver faltando — nada é apagado.</p>
          <div className="row wrap" style={{ gap: 6 }}>
            <button className="btn btn-ghost btn-sm" onClick={() => setDecisoes(Object.fromEntries(duplicados.map((x) => [x.idx, "unificar"])))}>Unificar todos</button>
            <button className="btn btn-ghost btn-sm" onClick={() => setDecisoes(Object.fromEntries(duplicados.map((x) => [x.idx, "ignorar"])))}>Ignorar todos</button>
          </div>
          <div className="list" style={{ maxHeight: "48vh", overflowY: "auto" }}>
            {duplicados.map((x) => {
              const dec = decisoes[x.idx] ?? "unificar";
              return (
                <div key={x.idx} className="list-row dup-row">
                  <div>
                    <b>{x.row.nome}</b> <span className="small muted">{x.row.whatsapp ? telefoneTexto(normalizarTelefone(x.row.whatsapp)) : "sem WhatsApp"}</span>
                    <span className="small" style={{ display: "block" }}>{x.clientId ? <>Já existe: <b>{x.clienteNome}</b></> : <>Repete a linha {(x.comLinha ?? 0) + (cabecalho ? 2 : 1)} da planilha</>} · {x.motivo}</span>
                  </div>
                  <div className="segmented" role="group" aria-label={`Decisão para ${x.row.nome}`}>
                    {([["unificar", "Unificar"], ["separado", "Criar separado"], ["ignorar", "Ignorar"]] as [Decisao, string][]).map(([k, l]) => (
                      <button key={k} aria-pressed={dec === k} onClick={() => setDecisoes({ ...decisoes, [x.idx]: k })}>{l}</button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="dialog-foot">
            <button className="btn btn-ghost" onClick={() => setEtapa("colunas")}>Voltar</button>
            <button className="btn btn-primary" onClick={importar}>Importar com estas escolhas</button>
          </div>
        </div>
      )}
    </Dialog>
  );
}
