"use client";
// Configurações → Certificados: liga a ferramenta, cadastra modelos com a imagem limpa e um exemplo,
// e posiciona os textos arrastando sobre a prévia (o PDF sai exatamente como a prévia).
import { useEffect, useRef, useState } from "react";
import { useStore } from "@/lib/store";
import { uid } from "@/lib/domain";
import { CHAT_BUCKET } from "@/lib/chat";
import { sb } from "@/lib/supabase-browser";
import { CHAVES, FONTES, camposIniciais, campoPadrao, carregarImagem, desenhar, logoParaDesenho, urlImagem } from "@/lib/certificado";
import { Dialog, Empty } from "@/components/ui";
import { I } from "@/components/icons";
import type { CertChave, CertField, CertImage, CertSettings, CertTemplate } from "@/lib/types";
import { Award, Copy, Eye, ImagePlus, Layers, Trash2 } from "lucide-react";

const AMOSTRA: Record<string, string> = { nome: "Maria Eduarda Souza", curso: "Primeiro furo humanizado", data: "28 de novembro de 2026", cargaHoraria: "8 horas", instrutor: "Dieine Goulart", local: "Porto Alegre", codigo: "Código BRV-7K2Q-9MX4" };

export function CertificadosConfig() {
  const s = useStore();
  const d = s.data!;
  const cfg: CertSettings = d.certificados ?? { ativo: false, modelos: [], emitidos: [] };
  const [editar, setEditar] = useState<CertTemplate | null>(null);
  const pode = s.can("servicos");

  const salvarCfg = (fn: (c: CertSettings) => void, acao: string, ok: string) => s.mutate("servicos", acao, "Certificados", (dd) => {
    const c = dd.certificados ?? { ativo: false, modelos: [], emitidos: [] };
    fn(c); dd.certificados = c;
  }, ok);

  return (
    <div className="stack">
      <div className="card-head"><div><h2>Certificados</h2><p className="small muted">Emita certificados em PDF (A4 horizontal) para seus clientes: primeiro furo, cursos, procedimentos e o que mais precisar.</p></div><Award size={22} /></div>
      <label className="cert-toggle">
        <input type="checkbox" checked={cfg.ativo} disabled={!pode} onChange={(e) => salvarCfg((c) => { c.ativo = e.target.checked; }, e.target.checked ? "Certificados ativados" : "Certificados desativados", e.target.checked ? "Certificados ativados: o ícone aparece no menu lateral." : "Certificados desativados.")} />
        <span><b>Emissão de certificados</b><small>{cfg.ativo ? "Ativada — “Certificados” aparece no menu lateral." : "Desativada — ative para mostrar “Certificados” no menu lateral."}</small></span>
      </label>

      <div className="row between wrap" style={{ marginTop: 6 }}>
        <h3>Modelos ({cfg.modelos.length})</h3>
        {pode && <button className="btn btn-primary btn-sm" onClick={() => setEditar({ id: uid("ct"), nome: "", cursoPadrao: "", campos: camposIniciais(), criadoEm: new Date().toISOString() })}><I.plus size={16} /> Novo modelo</button>}
      </div>
      <div className="cert-modelos">
        {cfg.modelos.map((m) => (
          <article key={m.id} className="cert-modelo">
            <div className="cert-thumb">{m.fundo ? <img src={urlImagem(m.fundo)} alt="" /> : <Award size={30} />}</div>
            <b>{m.nome}</b>
            <span className="small muted">{m.cursoPadrao || "Sem curso padrão"} · {cfg.emitidos.filter((e) => e.modeloId === m.id).length} emitido(s)</span>
            {pode && <div className="row" style={{ gap: 6 }}>
              <button className="btn btn-ghost btn-sm" onClick={() => setEditar(structuredClone(m))}><I.edit size={15} /> Editar</button>
              <button className="icon-btn sm" title="Duplicar" aria-label={`Duplicar ${m.nome}`} onClick={() => salvarCfg((c) => { c.modelos.push({ ...structuredClone(m), id: uid("ct"), nome: `${m.nome} (cópia)`, criadoEm: new Date().toISOString() }); }, "Modelo duplicado", "Modelo duplicado.")}><Copy size={15} /></button>
              <button className="icon-btn sm" title="Excluir" aria-label={`Excluir ${m.nome}`} onClick={() => { if (confirm(`Excluir o modelo “${m.nome}”? Os certificados já emitidos continuam no histórico.`)) salvarCfg((c) => { c.modelos = c.modelos.filter((x) => x.id !== m.id); }, "Modelo excluído", "Modelo excluído."); }}><Trash2 size={15} /></button>
            </div>}
          </article>
        ))}
      </div>
      {!cfg.modelos.length && <Empty titulo="Nenhum modelo ainda" texto="Crie um modelo, envie a imagem limpa do certificado (sem nomes) e um exemplo pronto. Depois é só arrastar os textos para o lugar." />}

      {editar && <EditorModelo inicial={editar} onClose={() => setEditar(null)} onSave={(m) => { salvarCfg((c) => { c.modelos = c.modelos.some((x) => x.id === m.id) ? c.modelos.map((x) => (x.id === m.id ? m : x)) : [...c.modelos, m]; }, "Modelo de certificado salvo", "Modelo salvo."); setEditar(null); }} />}
    </div>
  );
}

function EditorModelo({ inicial, onClose, onSave }: { inicial: CertTemplate; onClose(): void; onSave(m: CertTemplate): void }) {
  const s = useStore();
  const d = s.data!;
  const [m, setM] = useState<CertTemplate>(inicial);
  const [sel, setSel] = useState<string | null>(inicial.campos[1]?.id ?? null);
  const [sobrepor, setSobrepor] = useState(false);
  const [verExemplo, setVerExemplo] = useState(false);
  const [enviando, setEnviando] = useState<"" | "fundo" | "exemplo" | "logo">("");
  const [erro, setErro] = useState("");
  const [fundoImg, setFundoImg] = useState<HTMLImageElement | null>(null);
  const [logoImg, setLogoImg] = useState<Awaited<ReturnType<typeof logoParaDesenho>>>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const area = useRef<HTMLDivElement>(null);
  const arrasto = useRef<{ id: string; dx: number; dy: number } | null>(null);
  const campo = m.campos.find((c) => c.id === sel) ?? null;
  const valores = { ...AMOSTRA, curso: m.cursoPadrao || AMOSTRA.curso!, cargaHoraria: m.cargaHorariaPadrao || AMOSTRA.cargaHoraria!, instrutor: m.instrutorPadrao || AMOSTRA.instrutor!, local: m.localPadrao || AMOSTRA.local! };

  useEffect(() => { let vivo = true; carregarImagem(m.fundo).then((i) => vivo && setFundoImg(i)).catch(() => vivo && setErro("Não foi possível abrir a imagem limpa.")); return () => { vivo = false; }; }, [m.fundo]);
  useEffect(() => { let vivo = true; carregarImagem(m.logo?.img).then((i) => vivo && setLogoImg(i && m.logo ? { img: i, x: 0, y: 0, largura: 0 } : null)).catch(() => vivo && setLogoImg(null)); return () => { vivo = false; }; }, [m.logo?.img]);
  useEffect(() => {
    const logo = logoImg && m.logo?.padrao ? { img: logoImg.img, x: m.logo.x, y: m.logo.y, largura: m.logo.largura } : null;
    const id = requestAnimationFrame(() => canvas.current && desenhar(canvas.current, fundoImg, m.campos, valores, { destacar: sel ?? undefined, escala: 0.32, logo }));
    return () => cancelAnimationFrame(id);
  });

  const mudarCampo = (patch: Partial<CertField>) => sel && setM((x) => ({ ...x, campos: x.campos.map((c) => (c.id === sel ? { ...c, ...patch } : c)) }));

  async function enviarImagem(tipo: "fundo" | "exemplo" | "logo", f?: File) {
    if (!f) return;
    if (!/^image\/(png|jpe?g|webp)$/.test(f.type)) return setErro("Use uma imagem PNG, JPG ou WEBP. Se o arquivo for PDF, exporte como imagem.");
    if (f.size > 12 * 1024 * 1024) return setErro("A imagem pode ter até 12 MB.");
    setErro(""); setEnviando(tipo);
    try {
      let img: CertImage;
      const caminho = `${d.company.id}/certificados/${m.id}/${crypto.randomUUID()}-${f.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
      if (s.remote) {
        const { error } = await sb().storage.from(CHAT_BUCKET).upload(caminho, f, { contentType: f.type });
        if (error) throw new Error("Não foi possível enviar a imagem. Tente de novo.");
        img = { caminho, nome: f.name, tipo: f.type, tamanho: f.size };
      } else {
        const dataUrl = await new Promise<string>((ok, falha) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = falha; r.readAsDataURL(f); });
        img = { caminho, nome: f.name, tipo: f.type, tamanho: f.size, dataUrl };
      }
      if (tipo === "logo") setM((x) => ({ ...x, logo: { img, x: x.logo?.x ?? 50, y: x.logo?.y ?? 14, largura: x.logo?.largura ?? 20, padrao: true } }));
      else setM((x) => ({ ...x, [tipo]: img }));
      if (tipo === "exemplo") setSobrepor(!m.fundo ? false : true);
    } catch (e) { setErro((e as Error).message); }
    finally { setEnviando(""); }
  }

  // Arrastar textos sobre a prévia (mouse ou dedo). Clique escolhe o texto mais próximo.
  function ponto(e: React.PointerEvent) {
    const r = area.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 };
  }
  function inicio(e: React.PointerEvent) {
    const p = ponto(e);
    const perto = [...m.campos].sort((a, b) => Math.hypot(a.x - p.x, (a.y - p.y) * 1.4) - Math.hypot(b.x - p.x, (b.y - p.y) * 1.4))[0];
    if (!perto) return;
    setSel(perto.id);
    arrasto.current = { id: perto.id, dx: perto.x - p.x, dy: perto.y - p.y };
    area.current!.setPointerCapture(e.pointerId);
  }
  function mover(e: React.PointerEvent) {
    const a = arrasto.current;
    if (!a) return;
    const p = ponto(e);
    const lim = (v: number) => Math.round(Math.max(0, Math.min(100, v)) * 10) / 10;
    setM((x) => ({ ...x, campos: x.campos.map((c) => (c.id === a.id ? { ...c, x: lim(p.x + a.dx), y: lim(p.y + a.dy) } : c)) }));
  }
  function teclas(e: React.KeyboardEvent) {
    if (!campo) return;
    const passo = e.shiftKey ? 2 : 0.5;
    const mapa: Record<string, [number, number]> = { ArrowLeft: [-passo, 0], ArrowRight: [passo, 0], ArrowUp: [0, -passo], ArrowDown: [0, passo] };
    const v = mapa[e.key];
    if (v) { e.preventDefault(); mudarCampo({ x: Math.max(0, Math.min(100, campo.x + v[0])), y: Math.max(0, Math.min(100, campo.y + v[1])) }); }
    if (e.key === "Delete") { e.preventDefault(); remover(); }
  }
  function adicionar(chave: CertChave) {
    const c = campoPadrao(chave, 80);
    setM((x) => ({ ...x, campos: [...x.campos, c] }));
    setSel(c.id);
  }
  function remover() {
    if (!sel) return;
    setM((x) => ({ ...x, campos: x.campos.filter((c) => c.id !== sel) }));
    setSel(null);
  }
  function concluir() {
    if (!m.nome.trim()) return setErro("Dê um nome ao modelo (ex.: Primeiro furo – bebê menina).");
    if (!m.campos.some((c) => c.chave === "nome" || /\{nome\}/.test(c.textoFixo ?? ""))) return setErro("Inclua o texto “Nome do cliente” no certificado.");
    onSave({ ...m, nome: m.nome.trim() });
  }

  return (
    <Dialog wide title={inicial.nome ? `Editar modelo: ${inicial.nome}` : "Novo modelo de certificado"} subtitle="1) Envie a imagem limpa e o exemplo · 2) Arraste cada texto para o lugar certo · 3) Salve. A prévia é exatamente como sai o PDF." onClose={onClose}>
      <div className="cert-editor">
        <div className="stack" style={{ gap: 12, minWidth: 0 }}>
          <div className="grid g-2" style={{ gap: 10 }}>
            <label className="field"><span>Nome do modelo</span><input className="input" value={m.nome} maxLength={80} placeholder="Primeiro furo – bebê menina" onChange={(e) => setM({ ...m, nome: e.target.value })} /></label>
            <label className="field"><span>Curso / procedimento padrão</span><input className="input" value={m.cursoPadrao} maxLength={120} placeholder="Curso de automaquiagem" onChange={(e) => setM({ ...m, cursoPadrao: e.target.value })} /></label>
            <label className="field"><span>Carga horária padrão</span><input className="input" value={m.cargaHorariaPadrao ?? ""} maxLength={40} placeholder="8 horas" onChange={(e) => setM({ ...m, cargaHorariaPadrao: e.target.value })} /></label>
            <label className="field"><span>Profissional / instrutora</span><input className="input" value={m.instrutorPadrao ?? ""} maxLength={80} placeholder={d.members[0]?.nome} onChange={(e) => setM({ ...m, instrutorPadrao: e.target.value })} /></label>
          </div>
          <label className="field"><span>Local (cidade)</span><input className="input" value={m.localPadrao ?? ""} maxLength={80} placeholder="Porto Alegre" onChange={(e) => setM({ ...m, localPadrao: e.target.value })} /></label>

          <div className="cert-uploads">
            {(["fundo", "exemplo"] as const).map((tipo) => (
              <label key={tipo} className={`cert-upload${m[tipo] ? " ok" : ""}`}>
                {m[tipo] ? <img src={urlImagem(m[tipo])} alt="" /> : <ImagePlus size={26} />}
                <span><b>{tipo === "fundo" ? "Imagem limpa" : "Exemplo pronto"}</b><small>{enviando === tipo ? "Enviando…" : m[tipo] ? "Trocar imagem" : tipo === "fundo" ? "Certificado sem nomes/datas" : "Como deve ficar (referência)"}</small></span>
                <input type="file" className="sr-only" accept="image/png,image/jpeg,image/webp" onChange={(e) => { void enviarImagem(tipo, e.target.files?.[0]); e.target.value = ""; }} />
              </label>
            ))}
          </div>

          <div className="cert-campos">
            <div className="row between wrap"><b className="small">Logo (opcional)</b>
              <label className="btn btn-ghost btn-sm" style={{ cursor: "pointer" }}><ImagePlus size={15} /> {enviando === "logo" ? "Enviando…" : m.logo ? "Trocar logo" : "Enviar logo (PNG sem fundo)"}
                <input type="file" className="sr-only" accept="image/png,image/webp,image/jpeg" onChange={(e) => { void enviarImagem("logo", e.target.files?.[0]); e.target.value = ""; }} />
              </label>
            </div>
            {m.logo && (
              <div className="cert-props">
                <label className="field"><span>Horizontal ({m.logo.x}%)</span><input type="range" min={0} max={100} step={0.5} value={m.logo.x} onChange={(e) => setM({ ...m, logo: { ...m.logo!, x: Number(e.target.value) } })} /></label>
                <label className="field"><span>Vertical ({m.logo.y}%)</span><input type="range" min={0} max={100} step={0.5} value={m.logo.y} onChange={(e) => setM({ ...m, logo: { ...m.logo!, y: Number(e.target.value) } })} /></label>
                <label className="field"><span>Tamanho ({m.logo.largura}%)</span><input type="range" min={4} max={60} step={0.5} value={m.logo.largura} onChange={(e) => setM({ ...m, logo: { ...m.logo!, largura: Number(e.target.value) } })} /></label>
                <div className="row wrap" style={{ gap: 10 }}>
                  <label className="check small"><input type="checkbox" checked={m.logo.padrao} onChange={(e) => setM({ ...m, logo: { ...m.logo!, padrao: e.target.checked } })} /> Mostrar a logo por padrão</label>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setM({ ...m, logo: undefined })}><Trash2 size={14} /> Tirar logo do modelo</button>
                </div>
              </div>
            )}
            <p className="small muted">Na hora de emitir, dá para incluir ou remover a logo em cada certificado.</p>
          </div>

          <div className="cert-campos">
            <div className="row between"><b className="small">Textos do certificado</b>
              <select className="input" style={{ width: "auto", minHeight: 34, fontSize: 13 }} value="" onChange={(e) => e.target.value && adicionar(e.target.value as CertChave)} aria-label="Adicionar texto">
                <option value="">+ Adicionar texto</option>
                {CHAVES.map((c) => <option key={c.chave} value={c.chave}>{c.rotulo}</option>)}
              </select>
            </div>
            <div className="row wrap" style={{ gap: 6 }}>
              {m.campos.map((c) => <button key={c.id} type="button" className={`chip-btn${sel === c.id ? " on" : ""}`} onClick={() => setSel(c.id)}>{c.chave === "livre" ? (c.textoFixo || "Texto livre").slice(0, 22) : c.rotulo}</button>)}
            </div>
            {campo && (
              <div className="cert-props">
                <label className="field" style={{ gridColumn: "1 / -1" }}><span>Texto {campo.chave !== "livre" && <em className="hint">· use {`{${campo.chave}}`} onde entra o valor</em>}</span>
                  <input className="input" value={campo.textoFixo ?? ""} placeholder={campo.chave === "livre" ? "Ex.: Certificamos que" : `{${campo.chave}}`} onChange={(e) => mudarCampo({ textoFixo: e.target.value })} />
                </label>
                <label className="field"><span>Fonte</span><select className="input" value={campo.fonte} onChange={(e) => mudarCampo({ fonte: e.target.value })}>{FONTES.map((f) => <option key={f.valor} value={f.valor}>{f.rotulo}</option>)}</select></label>
                <label className="field"><span>Cor</span><input className="input" type="color" value={campo.cor} onChange={(e) => mudarCampo({ cor: e.target.value })} style={{ padding: 4, minHeight: 40 }} /></label>
                <label className="field"><span>Tamanho ({campo.tamanho.toFixed(1)})</span><input type="range" min={1} max={14} step={0.1} value={campo.tamanho} onChange={(e) => mudarCampo({ tamanho: Number(e.target.value) })} /></label>
                <label className="field"><span>Espaço entre letras ({(campo.espacamento ?? 0).toFixed(2)})</span><input type="range" min={0} max={0.8} step={0.02} value={campo.espacamento ?? 0} onChange={(e) => mudarCampo({ espacamento: Number(e.target.value) })} /></label>
                <label className="field"><span>Largura máxima ({campo.largura}%)</span><input type="range" min={10} max={100} step={1} value={campo.largura} onChange={(e) => mudarCampo({ largura: Number(e.target.value) })} /></label>
                <div className="segmented" role="group" aria-label="Alinhamento">
                  {(["left", "center", "right"] as const).map((a) => <button key={a} type="button" aria-pressed={campo.alinhar === a} onClick={() => mudarCampo({ alinhar: a })}>{a === "left" ? "Esq." : a === "center" ? "Centro" : "Dir."}</button>)}
                </div>
                <div className="row wrap" style={{ gap: 10 }}>
                  <label className="check small"><input type="checkbox" checked={campo.negrito} onChange={(e) => mudarCampo({ negrito: e.target.checked })} /> Negrito</label>
                  <label className="check small"><input type="checkbox" checked={!!campo.italico} onChange={(e) => mudarCampo({ italico: e.target.checked })} /> Itálico</label>
                  <label className="check small"><input type="checkbox" checked={!!campo.maiusculas} onChange={(e) => mudarCampo({ maiusculas: e.target.checked })} /> MAIÚSCULAS</label>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => mudarCampo({ x: 50, alinhar: "center" })}>Centralizar</button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={remover}><Trash2 size={14} /> Remover</button>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="stack" style={{ gap: 10, minWidth: 0 }}>
          <div className="row between wrap">
            <b className="small">Prévia (A4 horizontal) — arraste os textos</b>
            <div className="row" style={{ gap: 6 }}>
              {m.exemplo && m.fundo && <button type="button" className={`chip-btn${sobrepor ? " on" : ""}`} onClick={() => setSobrepor(!sobrepor)}><Layers size={14} /> Sobrepor exemplo</button>}
              {m.exemplo && <button type="button" className={`chip-btn${verExemplo ? " on" : ""}`} onClick={() => setVerExemplo(!verExemplo)}><Eye size={14} /> Ver exemplo</button>}
            </div>
          </div>
          <div ref={area} className="cert-preview" tabIndex={0} onKeyDown={teclas} onPointerDown={inicio} onPointerMove={mover} onPointerUp={() => (arrasto.current = null)} onPointerCancel={() => (arrasto.current = null)} aria-label="Prévia do certificado. Use as setas para mover o texto selecionado.">
            <canvas ref={canvas} />
            {sobrepor && m.exemplo && <img className="cert-sobreposto" src={urlImagem(m.exemplo)} alt="" />}
          </div>
          {verExemplo && m.exemplo && <div className="cert-exemplo"><small className="muted">Exemplo enviado (referência)</small><img src={urlImagem(m.exemplo)} alt="Exemplo do certificado" /></div>}
          <p className="small muted">Dica: com “Sobrepor exemplo” ligado, alinhe cada texto em cima do exemplo. As setas do teclado movem com precisão (Shift = mais rápido). Os valores da prévia são fictícios.</p>
          {erro && <p className="chip err" role="alert" style={{ height: "auto", padding: 10 }}>{erro}</p>}
        </div>
      </div>
      <div className="dialog-foot">
        <button className="btn btn-ghost" onClick={onClose}>Cancelar</button>
        <button className="btn btn-primary" onClick={concluir} disabled={!!enviando}><I.check size={16} /> Salvar modelo</button>
      </div>
    </Dialog>
  );
}
