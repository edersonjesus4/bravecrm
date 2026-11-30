"use client";
// Emissão de certificados: escolha o modelo, os clientes (um ou vários) e os dados; o PDF A4 horizontal
// é gerado na hora, fica no histórico da ficha e pode ser enviado pelo WhatsApp conectado.
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useStore } from "@/lib/store";
import { uid, telefoneTexto } from "@/lib/domain";
import { CHAT_BUCKET, chatPhone } from "@/lib/chat";
import { sb } from "@/lib/supabase-browser";
import { A4, baixar, carregarImagem, dataPorExtenso, desenhar, gerarCodigo, logoParaDesenho, montarPdf, urlImagem } from "@/lib/certificado";
import { Avatar, Empty } from "@/components/ui";
import { I, WhatsAppLogo } from "@/components/icons";
import type { CertIssued, CertTemplate } from "@/lib/types";
import { Award, Download, Search, X } from "lucide-react";

type Pessoa = { clientId?: string; nome: string };
const hojeIso = () => new Date().toLocaleDateString("sv-SE");

export default function Certificados() {
  const s = useStore();
  const d = s.data!;
  const cfg = d.certificados;
  const modelos = cfg?.modelos ?? [];
  const [aba, setAba] = useState<"emitir" | "historico">("emitir");
  const [modeloId, setModeloId] = useState(modelos[0]?.id ?? "");
  const modelo = modelos.find((m) => m.id === modeloId) ?? modelos[0];

  if (!cfg?.ativo) return (
    <section className="card"><Empty titulo="Certificados desativados" texto="Ative em Configurações → Certificados." acao={<Link className="btn btn-primary" href="/configuracoes?aba=certificados">Abrir configurações</Link>} /></section>
  );

  return (
    <>
      <div className="page-head">
        <div><h1>Certificados</h1><p>{cfg.emitidos.length} emitido(s) · PDF em A4 horizontal, pronto para imprimir ou enviar.</p></div>
        {s.can("servicos") && <Link className="btn btn-ghost" href="/configuracoes?aba=certificados"><I.edit size={16} /> Modelos</Link>}
      </div>
      <div className="tabs" role="tablist">
        <button role="tab" aria-selected={aba === "emitir"} onClick={() => setAba("emitir")}><Award size={18} /> Emitir</button>
        <button role="tab" aria-selected={aba === "historico"} onClick={() => setAba("historico")}><I.clock size={18} /> Histórico ({cfg.emitidos.length})</button>
      </div>
      {!modelos.length ? (
        <section className="card"><Empty titulo="Nenhum modelo cadastrado" texto="Crie o primeiro modelo enviando a imagem limpa do certificado e um exemplo." acao={<Link className="btn btn-primary" href="/configuracoes?aba=certificados">Criar modelo</Link>} /></section>
      ) : aba === "emitir" ? (
        <>
          <div className="cert-escolha" role="radiogroup" aria-label="Modelo de certificado">
            {modelos.map((m) => (
              <button key={m.id} role="radio" aria-checked={modelo?.id === m.id} className={`cert-modelo-opcao${modelo?.id === m.id ? " on" : ""}`} onClick={() => setModeloId(m.id)}>
                <span className="cert-thumb">{m.fundo ? <img src={urlImagem(m.fundo)} alt="" /> : <Award size={24} />}</span>
                <b>{m.nome}</b>
              </button>
            ))}
          </div>
          {modelo && <Emitir key={modelo.id} modelo={modelo} />}
        </>
      ) : <Historico />}
    </>
  );
}

function Emitir({ modelo }: { modelo: CertTemplate }) {
  const s = useStore();
  const d = s.data!;
  const [pessoas, setPessoas] = useState<Pessoa[]>([]);
  const [busca, setBusca] = useState("");
  const [manual, setManual] = useState("");
  const [v, setV] = useState({ data: hojeIso(), curso: modelo.cursoPadrao, cargaHoraria: modelo.cargaHorariaPadrao ?? "", instrutor: modelo.instrutorPadrao ?? s.me?.nome ?? "", local: modelo.localPadrao ?? "" });
  const [fundo, setFundo] = useState<HTMLImageElement | null>(null);
  const [incluirLogo, setIncluirLogo] = useState(modelo.logo?.padrao ?? true);
  const [logo, setLogo] = useState<Awaited<ReturnType<typeof logoParaDesenho>>>(null);
  const [gerando, setGerando] = useState<"" | "pdf" | "whats">("");
  const [erro, setErro] = useState("");
  const [codigoPrevia] = useState(gerarCodigo);
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => { let vivo = true; carregarImagem(modelo.fundo).then((i) => vivo && setFundo(i)).catch(() => vivo && setErro("Não foi possível abrir a imagem do modelo.")); return () => { vivo = false; }; }, [modelo.fundo]);
  useEffect(() => { let vivo = true; logoParaDesenho(modelo.logo, incluirLogo).then((l) => vivo && setLogo(l)).catch(() => vivo && setLogo(null)); return () => { vivo = false; }; }, [modelo.logo, incluirLogo]);
  // Textos editáveis só deste certificado (começam iguais aos do modelo).
  const textosModelo = () => Object.fromEntries(modelo.campos.map((c) => [c.id, c.textoFixo?.trim() ? c.textoFixo : c.chave === "livre" ? "" : `{${c.chave}}`]));
  const [textos, setTextos] = useState<Record<string, string>>(textosModelo);
  const alterados = modelo.campos.filter((c) => textos[c.id] !== textosModelo()[c.id]).length;
  const valoresDe = (p: Pessoa, codigo: string): Record<string, string> => ({
    nome: p.nome, curso: v.curso, data: v.data ? dataPorExtenso(v.data) : "", cargaHoraria: v.cargaHoraria, instrutor: v.instrutor, local: v.local, codigo: `Código ${codigo}`,
    ...Object.fromEntries(modelo.campos.filter((c) => textos[c.id] !== textosModelo()[c.id]).map((c) => [`t:${c.id}`, textos[c.id] ?? ""])),
  });
  const previa = pessoas[0] ?? { nome: "Nome do cliente" };
  useEffect(() => {
    const id = requestAnimationFrame(() => canvas.current && desenhar(canvas.current, fundo, modelo.campos, valoresDe(previa, codigoPrevia), { escala: 0.32, logo }));
    return () => cancelAnimationFrame(id);
  });

  const sugestoes = useMemo(() => {
    const q = busca.trim().toLowerCase();
    if (q.length < 2) return [];
    return d.clients.filter((c) => !c.arquivado && !pessoas.some((p) => p.clientId === c.id) && `${c.nome} ${c.whatsapp ?? ""}`.toLowerCase().includes(q)).slice(0, 6);
  }, [busca, d.clients, pessoas]);

  function addManual() {
    const nomes = manual.split(/[\n;,]+/).map((x) => x.trim()).filter((x) => x.length >= 2);
    if (!nomes.length) return;
    setPessoas((l) => [...l, ...nomes.map((nome) => ({ nome: nome.slice(0, 100) }))]);
    setManual("");
  }

  async function gerar(): Promise<{ blob: Blob; emitidos: CertIssued[] } | null> {
    if (!pessoas.length) { setErro("Escolha ao menos um cliente ou digite um nome."); return null; }
    if (!v.data) { setErro("Informe a data."); return null; }
    setErro("");
    const paginas: HTMLCanvasElement[] = [];
    const emitidos: CertIssued[] = [];
    for (const p of pessoas) {
      const codigo = gerarCodigo();
      const valores = valoresDe(p, codigo);
      const cv = document.createElement("canvas");
      desenhar(cv, fundo, modelo.campos, valores, { logo });
      paginas.push(cv);
      emitidos.push({ id: uid("ce"), modeloId: modelo.id, clientId: p.clientId, nome: p.nome, valores: { ...valores, codigo, logo: logo ? "sim" : "nao" }, codigo, emitidoEm: new Date().toISOString(), emitidoPor: s.me?.nome ?? "" });
    }
    const blob = montarPdf(paginas, `${modelo.nome} - ${pessoas.length === 1 ? pessoas[0]!.nome : `${pessoas.length} certificados`}`);
    s.mutate("editar", "Certificado emitido", `${modelo.nome}: ${pessoas.map((p) => p.nome).join(", ")}`.slice(0, 300), (dd) => {
      const c = dd.certificados ?? { ativo: true, modelos: [], emitidos: [] };
      c.emitidos = [...emitidos, ...c.emitidos].slice(0, 2000);
      dd.certificados = c;
      for (const e of emitidos) if (e.clientId) dd.timeline.unshift({ id: uid("tl"), companyId: dd.company.id, clientId: e.clientId, quando: e.emitidoEm, autor: e.emitidoPor, texto: `Certificado emitido: ${modelo.nome} (${e.codigo})` });
    }, pessoas.length > 1 ? `${pessoas.length} certificados emitidos.` : "Certificado emitido.");
    return { blob, emitidos };
  }

  async function baixarPdf() {
    setGerando("pdf");
    try { const r = await gerar(); if (r) baixar(r.blob, `Certificado - ${pessoas.length === 1 ? pessoas[0]!.nome : modelo.nome}.pdf`); }
    catch (e) { setErro((e as Error).message || "Não foi possível gerar o PDF."); }
    finally { setGerando(""); }
  }

  // Envio pelo WhatsApp conectado (só para um cliente com conversa no WhatsApp).
  const unico = pessoas.length === 1 && pessoas[0]!.clientId ? d.clients.find((c) => c.id === pessoas[0]!.clientId) : undefined;
  const conversa = unico?.whatsapp ? d.conversations.find((c) => c.canal === "whatsapp" && (c.clientId === unico.id || chatPhone(c.identificador) === chatPhone(unico.whatsapp!))) : undefined;
  const wa = d.channels.find((c) => c.canal === "whatsapp");
  const podeWhats = s.remote && !!conversa && wa?.estado === "conectado" && wa.contaId === "qr";
  async function enviarWhats() {
    if (!conversa || !unico) return;
    setGerando("whats");
    try {
      const r = await gerar();
      if (!r) return;
      const requestId = crypto.randomUUID();
      const nome = `Certificado - ${unico.nome}.pdf`.replace(/[^a-zA-Z0-9._ -]/g, "_");
      const caminho = `${d.company.id}/${conversa.id}/${requestId}/${nome.replace(/\s+/g, "_")}`;
      const { error } = await sb().storage.from(CHAT_BUCKET).upload(caminho, r.blob, { contentType: "application/pdf" });
      if (error) throw new Error("Não foi possível preparar o arquivo para envio.");
      const resp = await fetch("/api/canais/enviar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ companyId: d.company.id, conversationId: conversa.id, texto: `Olá, ${unico.nome.split(" ")[0]}! Segue o seu certificado de ${v.curso || modelo.nome}. 🎉`, requestId, anexo: { caminho, nome, tipo: "application/pdf", tamanho: r.blob.size } }) });
      const j = await resp.json().catch(() => ({}));
      if (!resp.ok) throw new Error(j.error || "Não foi possível enviar pelo WhatsApp.");
      s.toast("Certificado enviado pelo WhatsApp.");
    } catch (e) { setErro((e as Error).message); }
    finally { setGerando(""); }
  }

  return (
    <div className="cert-emitir">
      <section className="card stack" style={{ gap: 12 }}>
        <h2>Para quem</h2>
        <label className="dest-busca"><Search size={16} /><input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar cliente da carteira" aria-label="Buscar cliente" /></label>
        {sugestoes.length > 0 && <div className="dest-lista" style={{ maxHeight: 220 }}>
          {sugestoes.map((c) => (
            <button key={c.id} type="button" className="dest-item" style={{ gridTemplateColumns: "auto 1fr", textAlign: "left", border: 0, background: "none", width: "100%" }} onClick={() => { setPessoas((l) => [...l, { clientId: c.id, nome: c.nome }]); setBusca(""); }}>
              <Avatar nome={c.nome} size="sm" /><span className="dest-nome"><b>{c.nome}</b><small>{telefoneTexto(c.whatsapp)}</small></span>
            </button>
          ))}
        </div>}
        <div className="row" style={{ gap: 6 }}>
          <input className="input" value={manual} onChange={(e) => setManual(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addManual(); } }} placeholder="Ou digite nomes (separe por vírgula para vários)" aria-label="Nomes digitados" />
          <button type="button" className="btn btn-ghost btn-sm" onClick={addManual} disabled={!manual.trim()}>Adicionar</button>
        </div>
        {pessoas.length > 0 && <div className="row wrap" style={{ gap: 6 }}>
          {pessoas.map((p, i) => <span key={`${p.nome}${i}`} className="chip iris">{p.nome}{!p.clientId && " (digitado)"}<button className="icon-btn sm" style={{ width: 22, height: 22 }} aria-label={`Remover ${p.nome}`} onClick={() => setPessoas((l) => l.filter((_, j) => j !== i))}><X size={12} /></button></span>)}
        </div>}
        {pessoas.length > 1 && <p className="small muted">Serão gerados {pessoas.length} certificados num único PDF (uma página para cada pessoa), ótimo para turmas de curso.</p>}

        <h2 style={{ marginTop: 6 }}>Dados do certificado</h2>
        <div className="grid g-2" style={{ gap: 10 }}>
          <label className="field"><span>Data</span><input className="input" type="date" value={v.data} onChange={(e) => setV({ ...v, data: e.target.value })} /></label>
          <label className="field"><span>Carga horária</span><input className="input" value={v.cargaHoraria} maxLength={40} placeholder="8 horas" onChange={(e) => setV({ ...v, cargaHoraria: e.target.value })} /></label>
        </div>
        <label className="field"><span>Curso / procedimento</span><input className="input" value={v.curso} maxLength={140} onChange={(e) => setV({ ...v, curso: e.target.value })} /></label>
        <div className="grid g-2" style={{ gap: 10 }}>
          <label className="field"><span>Profissional / instrutora</span><input className="input" value={v.instrutor} maxLength={80} onChange={(e) => setV({ ...v, instrutor: e.target.value })} /></label>
          <label className="field"><span>Local</span><input className="input" value={v.local} maxLength={80} onChange={(e) => setV({ ...v, local: e.target.value })} /></label>
        </div>
        <details className="cert-textos" open={alterados > 0}>
          <summary><b>Editar os textos deste certificado</b> <span className="small muted">{alterados ? `${alterados} alterado(s)` : "qualquer frase, só nesta emissão"}</span></summary>
          <p className="small muted" style={{ margin: "8px 0" }}>Mude qualquer texto escrito. Use {"{nome}"}, {"{curso}"}, {"{data}"}, {"{cargaHoraria}"}, {"{instrutor}"} ou {"{local}"} onde quiser que o valor entre sozinho. Para mudar de vez, edite o modelo em Configurações → Certificados.</p>
          {modelo.campos.map((c) => (
            <label key={c.id} className="field" style={{ marginBottom: 8 }}>
              <span>{c.chave === "livre" ? "Texto" : c.rotulo}</span>
              <textarea className="input" rows={(textos[c.id] ?? "").length > 60 ? 3 : 1} value={textos[c.id] ?? ""} onChange={(e) => setTextos({ ...textos, [c.id]: e.target.value })} />
            </label>
          ))}
          {alterados > 0 && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setTextos(textosModelo())}>Voltar aos textos do modelo</button>}
        </details>
        {modelo.logo && (
          <label className="check"><input type="checkbox" checked={incluirLogo} onChange={(e) => setIncluirLogo(e.target.checked)} /> Incluir a logo no certificado</label>
        )}
        {erro && <p className="chip err" role="alert" style={{ height: "auto", padding: 10 }}>{erro}</p>}
        <div className="row wrap" style={{ gap: 8 }}>
          <button className="btn btn-primary" disabled={!!gerando || !s.can("editar")} onClick={baixarPdf}><Download size={17} /> {gerando === "pdf" ? "Gerando PDF…" : pessoas.length > 1 ? `Gerar ${pessoas.length} certificados (PDF)` : "Gerar certificado (PDF)"}</button>
          {podeWhats && <button className="btn btn-ghost" disabled={!!gerando} onClick={enviarWhats}><WhatsAppLogo size={17} /> {gerando === "whats" ? "Enviando…" : "Gerar e enviar no WhatsApp"}</button>}
        </div>
      </section>

      <section className="card stack" style={{ gap: 10 }}>
        <div className="row between"><h2>Prévia</h2><span className="small muted">A4 horizontal · {A4.w}×{A4.h}px (300 dpi)</span></div>
        <div className="cert-preview estatico"><canvas ref={canvas} /></div>
        <p className="small muted">{pessoas.length ? `Mostrando: ${previa.nome}.` : "Escolha um cliente para ver o nome no certificado."} Cada certificado recebe um código de autenticidade, que fica registrado no histórico e na ficha do cliente.</p>
      </section>
    </div>
  );
}

function Historico() {
  const s = useStore();
  const d = s.data!;
  const cfg = d.certificados!;
  const [q, setQ] = useState("");
  const [baixando, setBaixando] = useState("");
  const lista = cfg.emitidos.filter((e) => `${e.nome} ${e.codigo} ${e.valores.curso ?? ""}`.toLowerCase().includes(q.toLowerCase()));

  async function rebaixar(e: CertIssued) {
    const m = cfg.modelos.find((x) => x.id === e.modeloId);
    if (!m) { s.toast("O modelo deste certificado foi excluído.", "err"); return; }
    setBaixando(e.id);
    try {
      const fundo = await carregarImagem(m.fundo);
      const logo = await logoParaDesenho(m.logo, e.valores.logo !== "nao");
      const cv = document.createElement("canvas");
      desenhar(cv, fundo, m.campos, { ...e.valores, codigo: `Código ${e.codigo}` }, { logo });
      baixar(montarPdf([cv], `${m.nome} - ${e.nome}`), `Certificado - ${e.nome}.pdf`);
    } catch { s.toast("Não foi possível gerar o PDF.", "err"); }
    finally { setBaixando(""); }
  }

  return (
    <section className="card">
      <div className="card-head wrap"><h2>Certificados emitidos</h2><label className="dest-busca" style={{ maxWidth: 320 }}><Search size={16} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar nome, curso ou código" aria-label="Buscar certificado" /></label></div>
      <div className="list">
        {lista.slice(0, 300).map((e) => (
          <div key={e.id} className="list-row teste-row">
            <div style={{ minWidth: 0 }}>
              <b>{e.nome}</b> <span className="chip" style={{ height: 22 }}>{cfg.modelos.find((m) => m.id === e.modeloId)?.nome ?? "Modelo excluído"}</span>
              <span className="small muted" style={{ display: "block" }}>{e.valores.curso} · {e.valores.data} · {e.codigo} · emitido por {e.emitidoPor} em {new Date(e.emitidoEm).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</span>
            </div>
            <button className="btn btn-ghost btn-sm" disabled={baixando === e.id} onClick={() => rebaixar(e)}><Download size={15} /> {baixando === e.id ? "Gerando…" : "Baixar PDF"}</button>
          </div>
        ))}
        {!lista.length && <Empty titulo="Nenhum certificado encontrado" />}
      </div>
    </section>
  );
}
