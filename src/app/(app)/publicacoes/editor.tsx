"use client";
// Editor de publicação (estilo mLabs / Business Suite): destinos, mídias, legenda com IA, hashtags, agendamento e prévia.
import { useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Clock, Hash, Heart, ImagePlus, Loader2, MessageCircle, Save, Send, Sparkles, Trash2, Wand2, X } from "lucide-react";
import { useStore } from "@/lib/store";
import { uid } from "@/lib/domain";
import { CANAL_INFO } from "@/components/icons";
import { Avatar } from "@/components/ui";
import { sb } from "@/lib/supabase-browser";
import { CHAT_BUCKET, CHAT_FILE_LIMIT, chatFileUrl } from "@/lib/chat";
import { DESTINOS, LIMITE_LEGENDA, chaveDestino, ehVideo, redesDisponiveis, rotuloDestino, validarPost } from "@/lib/social";
import type { FormatoPost, MidiaPost, Postagem, RedeSocial } from "@/lib/types";

/** Converte a imagem para JPEG (o Instagram só aceita JPEG) e ajusta a proporção para o feed (entre 4:5 e 1,91:1). */
async function prepararImagem(f: File): Promise<{ blob: Blob; largura: number; altura: number }> {
  const url = URL.createObjectURL(f);
  try {
    const img = await new Promise<HTMLImageElement>((ok, erro) => { const i = new Image(); i.onload = () => ok(i); i.onerror = erro; i.src = url; });
    let w = img.naturalWidth, h = img.naturalHeight;
    const esc = Math.min(1, 1440 / w);
    w = Math.round(w * esc); h = Math.round(h * esc);
    let cw = w, ch = h;
    const r = w / h;
    if (r < 0.8) cw = Math.round(h * 0.8); // muito alta: completa as laterais
    if (r > 1.91) ch = Math.round(w / 1.91); // muito larga: completa em cima e embaixo
    const c = document.createElement("canvas");
    c.width = cw; c.height = ch;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, cw, ch);
    ctx.drawImage(img, (cw - w) / 2, (ch - h) / 2, w, h);
    const blob = await new Promise<Blob>((ok) => c.toBlob((b) => ok(b!), "image/jpeg", 0.9));
    return { blob, largura: cw, altura: ch };
  } finally { URL.revokeObjectURL(url); }
}

export function EditorPostagem({ inicial, dataInicial, onClose }: { inicial?: Postagem; dataInicial?: string; onClose(): void }) {
  const s = useStore();
  const d = s.data!;
  const disp = redesDisponiveis(d);
  const [postId] = useState(inicial?.id ?? uid("pt"));
  const [legenda, setLegenda] = useState(inicial?.legenda ?? "");
  const [midias, setMidias] = useState<MidiaPost[]>(inicial?.midias ?? []);
  const [destinos, setDestinos] = useState<{ rede: RedeSocial; formato: FormatoPost }[]>(inicial?.destinos ?? (disp.instagram.ok ? [{ rede: "instagram", formato: "feed" }] : []));
  const [quando, setQuando] = useState<"agora" | "agendar" | "rascunho">(inicial?.agendadoPara ? "agendar" : dataInicial ? "agendar" : "agora");
  const [dataHora, setDataHora] = useState(() => {
    const base = inicial?.agendadoPara ? new Date(inicial.agendadoPara) : dataInicial ? new Date(`${dataInicial}T10:00`) : new Date(Date.now() + 3600_000);
    const p = (n: number) => String(n).padStart(2, "0");
    return `${base.getFullYear()}-${p(base.getMonth() + 1)}-${p(base.getDate())}T${p(base.getHours())}:${p(base.getMinutes())}`;
  });
  const [enviando, setEnviando] = useState(0);
  const [ia, setIa] = useState({ aberto: false, ideia: "", tom: "vendedor" as "vendedor" | "informativo" | "divertido" | "elegante", carregando: false });
  const [previa, setPrevia] = useState<string>(() => (inicial?.destinos[0] ? chaveDestino(inicial.destinos[0]) : "instagram:feed"));
  const [salvando, setSalvando] = useState(false);
  const arquivo = useRef<HTMLInputElement>(null);
  const somenteLeitura = inicial?.status === "publicado";

  const erros = useMemo(() => validarPost({ legenda, midias, destinos }), [legenda, midias, destinos]);
  const hashtags = (legenda.match(/#[\p{L}\p{N}_]+/gu) ?? []).length;
  const destinosIndisp = destinos.filter((x) => !disp[x.rede].ok);

  function alternar(rede: RedeSocial, formato: FormatoPost) {
    const tem = destinos.some((x) => x.rede === rede && x.formato === formato);
    const novo = tem ? destinos.filter((x) => !(x.rede === rede && x.formato === formato)) : [...destinos, { rede, formato }];
    setDestinos(novo);
    if (!tem) setPrevia(`${rede}:${formato}`);
  }

  async function adicionar(files: FileList | null) {
    if (!files?.length) return;
    for (const f of Array.from(files).slice(0, 10)) {
      if (!/^(image\/(jpeg|png|webp|heic|heif)|video\/(mp4|quicktime))$/.test(f.type)) { s.toast(`${f.name}: use foto (JPG, PNG, WEBP) ou vídeo (MP4, MOV).`, "err"); continue; }
      setEnviando((n) => n + 1);
      try {
        let corpo: Blob = f, tipo = f.type, nome = f.name.replace(/[^a-zA-Z0-9._-]/g, "_"), largura: number | undefined, altura: number | undefined;
        if (f.type.startsWith("image/")) { const r = await prepararImagem(f); corpo = r.blob; tipo = "image/jpeg"; nome = nome.replace(/\.\w+$/, "") + ".jpg"; largura = r.largura; altura = r.altura; }
        if (corpo.size > CHAT_FILE_LIMIT) { s.toast(`${f.name}: o arquivo passa de ${Math.round(CHAT_FILE_LIMIT / 1024 / 1024)} MB.`, "err"); continue; }
        const caminho = `${d.company.id}/posts/${postId}/${crypto.randomUUID()}-${nome}`;
        if (s.remote) {
          const { error } = await sb().storage.from(CHAT_BUCKET).upload(caminho, corpo, { contentType: tipo });
          if (error) { s.toast(`Não foi possível enviar ${f.name}.`, "err"); continue; }
        }
        setMidias((l) => [...l, { caminho, tipo, nome, largura, altura }]);
      } catch { s.toast(`Não foi possível preparar ${f.name}.`, "err"); }
      finally { setEnviando((n) => n - 1); }
    }
  }

  async function gerarLegenda() {
    setIa({ ...ia, carregando: true });
    const r = await fetch("/api/social/legenda", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ companyId: d.company.id, ideia: ia.ideia, legendaAtual: legenda || undefined, redes: [...new Set(destinos.map((x) => x.rede))], tom: ia.tom }) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    if (!r?.ok) s.toast(j.error ?? "A IA não respondeu agora.", "err");
    else { setLegenda(j.legenda); setIa({ ...ia, aberto: false, carregando: false }); return; }
    setIa({ ...ia, carregando: false });
  }

  function salvar(modo: "agora" | "agendar" | "rascunho") {
    if (modo !== "rascunho" && (erros.length || destinosIndisp.length)) return;
    const agendadoPara = modo === "agendar" ? new Date(dataHora).toISOString() : modo === "agora" ? new Date().toISOString() : undefined;
    if (modo === "agendar" && new Date(dataHora).getTime() < Date.now() + 60_000) { s.toast("Escolha um horário no futuro.", "err"); return; }
    setSalvando(true);
    const agora = new Date().toISOString();
    s.mutate("editar", inicial ? "Publicação atualizada" : "Publicação criada", legenda.slice(0, 50), (x) => {
      const base: Postagem = { id: postId, legenda: legenda.trim(), midias, destinos, agendadoPara, status: modo === "rascunho" ? "rascunho" : "agendado", resultados: inicial?.resultados ?? [], criadoEm: inicial?.criadoEm ?? agora, criadoPor: inicial?.criadoPor ?? s.me?.nome, atualizadoEm: agora };
      const lista = x.postagens ?? [];
      const i = lista.findIndex((y) => y.id === postId);
      if (i >= 0) lista[i] = base; else lista.unshift(base);
      x.postagens = lista.slice(0, 1000);
    }, modo === "rascunho" ? "Rascunho salvo." : modo === "agendar" ? "Publicação agendada!" : "Publicando…");
    if (modo === "agora") {
      // Dá tempo de salvar e chama a publicação (se falhar, o agendamento publica em até 1 minuto).
      setTimeout(() => {
        void fetch("/api/social/publicar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ companyId: d.company.id, postId }) })
          .then(async (r) => { if (!r.ok) { const j = await r.json().catch(() => ({})); s.toast(j.error ?? "A publicação será tentada de novo em instantes.", "err"); } else { s.toast("Publicação enviada! Confira o resultado na lista."); } setTimeout(() => void s.refresh(), 2000); });
      }, 2500);
    }
    setSalvando(false);
    onClose();
  }

  const destPrevia = destinos.find((x) => chaveDestino(x) === previa) ?? destinos[0];
  const conta = (r: RedeSocial) => (disp[r].rotulo ?? d.company.nome).replace(/^(Instagram|Página|WhatsApp)\s*/i, "") || d.company.nome;

  return createPortal(
    <div className="pub-editor-fundo" role="dialog" aria-modal="true" aria-label="Editor de publicação">
      <div className="pub-editor">
        <header className="pub-editor-topo">
          <div><span className="eyebrow">{inicial ? "Editar publicação" : "Nova publicação"}</span><h2>{somenteLeitura ? "Publicação enviada" : "Criar post"}</h2></div>
          <button className="icon-btn" onClick={onClose} aria-label="Fechar"><X size={20} /></button>
        </header>
        <div className="pub-editor-corpo">
          <div className="pub-col-form">
            {/* Destinos */}
            <section className="pub-bloco">
              <b>Onde publicar</b>
              <div className="pub-destinos">
                {DESTINOS.map((x) => {
                  const ok = disp[x.rede].ok;
                  const sel = destinos.some((y) => y.rede === x.rede && y.formato === x.formato);
                  const L = CANAL_INFO[x.rede].Logo;
                  return (
                    <button key={chaveDestino(x)} type="button" disabled={somenteLeitura || (!ok && !sel)} className={`pub-destino${sel ? " sel" : ""}${!ok ? " off" : ""}`} onClick={() => alternar(x.rede, x.formato)} title={ok ? x.descricao : disp[x.rede].motivo}>
                      <span className="pub-destino-ico" style={{ background: CANAL_INFO[x.rede].fundo }}><L size={16} /></span>
                      <span><b>{x.rotulo.split(" · ")[1]}</b><small>{x.rotulo.split(" · ")[0]}</small></span>
                    </button>
                  );
                })}
              </div>
              {(Object.keys(disp) as RedeSocial[]).filter((r) => !disp[r].ok).length > 0 && <p className="small muted">Redes não conectadas aparecem apagadas — conecte em Configurações › Canais.</p>}
            </section>

            {/* Mídias */}
            <section className="pub-bloco">
              <b>Fotos e vídeos</b>
              <div className="pub-midias" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); if (!somenteLeitura) void adicionar(e.dataTransfer.files); }}>
                {midias.map((m, i) => (
                  <div key={m.caminho} className="pub-midia">
                    {ehVideo(m) ? <video src={chatFileUrl(m.caminho)} muted preload="metadata" /> : <img src={chatFileUrl(m.caminho)} alt="" />}
                    <span className="pub-ordem">{i + 1}</span>
                    {!somenteLeitura && <button type="button" className="pub-remover" onClick={() => setMidias(midias.filter((y) => y.caminho !== m.caminho))} aria-label="Remover"><Trash2 size={13} /></button>}
                    {!somenteLeitura && i > 0 && <button type="button" className="pub-mover" onClick={() => { const l = [...midias]; [l[i - 1], l[i]] = [l[i]!, l[i - 1]!]; setMidias(l); }} aria-label="Mover para a esquerda">‹</button>}
                  </div>
                ))}
                {!somenteLeitura && midias.length < 10 && (
                  <button type="button" className="pub-add-midia" onClick={() => arquivo.current?.click()}>
                    {enviando ? <Loader2 size={22} className="girar" /> : <ImagePlus size={22} />}
                    <span>{enviando ? "Enviando…" : "Adicionar"}</span>
                  </button>
                )}
                <input ref={arquivo} type="file" multiple accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime" className="sr-only" onChange={(e) => { void adicionar(e.target.files); e.target.value = ""; }} />
              </div>
              <p className="small muted">Fotos viram JPEG e são ajustadas para o feed. Vídeo: MP4 ou MOV, até {Math.round(CHAT_FILE_LIMIT / 1024 / 1024)} MB (Reels de 3 s a 15 min; Stories até 60 s).</p>
            </section>

            {/* Legenda */}
            <section className="pub-bloco">
              <div className="row between"><b>Legenda</b>
                {!somenteLeitura && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setIa({ ...ia, aberto: !ia.aberto })}><Sparkles size={14} /> Escrever com IA</button>}
              </div>
              {ia.aberto && (
                <div className="pub-ia">
                  <input className="input" value={ia.ideia} onChange={(e) => setIa({ ...ia, ideia: e.target.value })} placeholder="Sobre o que é o post? Ex.: promoção de limpeza de pele em dezembro" />
                  <div className="row wrap" style={{ gap: 6 }}>
                    {(["vendedor", "informativo", "divertido", "elegante"] as const).map((t) => <button key={t} type="button" className={`pub-tom${ia.tom === t ? " sel" : ""}`} onClick={() => setIa({ ...ia, tom: t })}>{t[0]!.toUpperCase() + t.slice(1)}</button>)}
                    <button type="button" className="btn btn-primary btn-sm" disabled={ia.carregando} onClick={() => void gerarLegenda()}>{ia.carregando ? <Loader2 size={14} className="girar" /> : <Wand2 size={14} />} {legenda ? "Melhorar legenda" : "Gerar legenda"}</button>
                  </div>
                </div>
              )}
              <textarea className="input pub-legenda" rows={7} value={legenda} disabled={somenteLeitura} onChange={(e) => setLegenda(e.target.value)} placeholder="Escreva a legenda… Use #hashtags e chame para a ação." maxLength={LIMITE_LEGENDA + 200} />
              <div className="row between small muted"><span>{hashtags}/30 hashtags</span><span style={{ color: legenda.length > LIMITE_LEGENDA ? "var(--danger)" : undefined }}>{legenda.length}/{LIMITE_LEGENDA}</span></div>
              {!somenteLeitura && <Hashtags onUsar={(tags) => setLegenda((l) => `${l.trimEnd()}${l.trim() ? "\n\n" : ""}${tags}`)} legenda={legenda} />}
            </section>

            {/* Quando */}
            {!somenteLeitura && (
              <section className="pub-bloco">
                <b>Quando publicar</b>
                <div className="pub-quando">
                  {([["agora", "Publicar agora", Send], ["agendar", "Agendar", Clock], ["rascunho", "Salvar rascunho", Save]] as const).map(([k, l, Ico]) => (
                    <button key={k} type="button" className={quando === k ? "sel" : ""} onClick={() => setQuando(k)}><Ico size={16} /> {l}</button>
                  ))}
                </div>
                {quando === "agendar" && <input className="input" type="datetime-local" value={dataHora} onChange={(e) => setDataHora(e.target.value)} style={{ maxWidth: 260 }} />}
              </section>
            )}

            {(erros.length > 0 || destinosIndisp.length > 0) && !somenteLeitura && (
              <ul className="pub-erros">
                {erros.map((e) => <li key={e}>{e}</li>)}
                {destinosIndisp.map((x) => <li key={chaveDestino(x)}>{rotuloDestino(x)}: {disp[x.rede].motivo}</li>)}
              </ul>
            )}
          </div>

          {/* Prévia */}
          <aside className="pub-col-previa">
            <div className="pub-previa-abas">
              {destinos.map((x) => <button key={chaveDestino(x)} className={chaveDestino(x) === chaveDestino(destPrevia ?? x) ? "sel" : ""} onClick={() => setPrevia(chaveDestino(x))}>{rotuloDestino(x)}</button>)}
            </div>
            {destPrevia ? <Previa destino={destPrevia} legenda={legenda} midias={midias} conta={conta(destPrevia.rede)} /> : <p className="small muted" style={{ padding: 20 }}>Escolha onde publicar para ver a prévia.</p>}
          </aside>
        </div>
        {!somenteLeitura && (
          <footer className="pub-editor-rodape">
            <button className="btn btn-ghost" onClick={onClose}>Cancelar</button>
            <button className="btn btn-primary" disabled={salvando || enviando > 0 || (quando !== "rascunho" && (erros.length > 0 || destinosIndisp.length > 0))} onClick={() => salvar(quando)}>
              {quando === "agora" ? <><Send size={16} /> Publicar agora</> : quando === "agendar" ? <><Clock size={16} /> Agendar publicação</> : <><Save size={16} /> Salvar rascunho</>}
            </button>
          </footer>
        )}
      </div>
    </div>,
    document.body,
  );
}

function Hashtags({ onUsar, legenda }: { onUsar(t: string): void; legenda: string }) {
  const s = useStore();
  const d = s.data!;
  const grupos = d.hashtagsSalvas ?? [];
  const [novo, setNovo] = useState(false);
  const [nome, setNome] = useState("");
  const tagsDaLegenda = (legenda.match(/#[\p{L}\p{N}_]+/gu) ?? []).join(" ");
  return (
    <div className="pub-hashtags">
      <Hash size={14} className="muted" />
      {grupos.map((g) => <button key={g.id} type="button" className="pub-tag" onClick={() => onUsar(g.tags)} title={g.tags}>{g.nome}</button>)}
      {!novo ? (tagsDaLegenda && <button type="button" className="link-btn small" onClick={() => setNovo(true)}>Salvar hashtags da legenda</button>) : (
        <span className="row" style={{ gap: 6 }}>
          <input className="input" style={{ minHeight: 32, width: 150 }} value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Nome do grupo" />
          <button type="button" className="btn btn-ghost btn-sm" disabled={nome.trim().length < 2} onClick={() => { s.mutate("editar", "Hashtags salvas", nome, (x) => { x.hashtagsSalvas = [...(x.hashtagsSalvas ?? []), { id: uid("hs"), nome: nome.trim().slice(0, 30), tags: tagsDaLegenda }]; }, "Grupo de hashtags salvo."); setNovo(false); setNome(""); }}>Salvar</button>
        </span>
      )}
      {!grupos.length && !tagsDaLegenda && <span className="small muted">Grupos de hashtags salvos aparecem aqui.</span>}
    </div>
  );
}

function Previa({ destino, legenda, midias, conta }: { destino: { rede: RedeSocial; formato: FormatoPost }; legenda: string; midias: MidiaPost[]; conta: string }) {
  const [i, setI] = useState(0);
  const m = midias[Math.min(i, Math.max(0, midias.length - 1))];
  const midiaEl = m ? (ehVideo(m) ? <video src={chatFileUrl(m.caminho)} muted autoPlay loop playsInline /> : <img src={chatFileUrl(m.caminho)} alt="" />) : null;
  const vertical = destino.formato === "story" || destino.formato === "reels" || destino.formato === "status";
  if (vertical) {
    return (
      <div className={`pv-celular pv-${destino.rede}`}>
        <div className="pv-story">
          {midiaEl ?? <div className="pv-texto-status">{legenda || "Seu texto aparece aqui"}</div>}
          <div className="pv-story-topo"><span className="pv-barra" /><span className="row" style={{ gap: 6 }}><Avatar nome={conta} size="sm" /><b>{conta}</b><small>agora</small></span></div>
          {destino.formato === "reels" && legenda && <p className="pv-reels-leg">{legenda.slice(0, 120)}{legenda.length > 120 ? "…" : ""}</p>}
          {destino.formato === "status" && m && legenda && <p className="pv-reels-leg">{legenda.slice(0, 160)}</p>}
        </div>
      </div>
    );
  }
  return (
    <div className={`pv-post pv-${destino.rede}`}>
      <div className="pv-cabeca"><Avatar nome={conta} size="sm" /><div><b>{conta}</b><small>{destino.rede === "facebook" ? "Agora · Público" : "agora"}</small></div></div>
      {destino.rede === "facebook" && legenda && <p className="pv-leg">{legenda}</p>}
      {midiaEl && <div className="pv-midia">{midiaEl}{midias.length > 1 && <div className="pv-pontos">{midias.map((_, k) => <button key={k} className={k === i ? "sel" : ""} onClick={() => setI(k)} aria-label={`Item ${k + 1}`} />)}</div>}</div>}
      {destino.rede === "instagram" && (
        <>
          <div className="pv-acoes"><Heart size={20} /><MessageCircle size={20} /><Send size={20} /></div>
          <p className="pv-leg"><b>{conta}</b> {legenda.length > 140 ? <>{legenda.slice(0, 140)}… <span className="muted">mais</span></> : legenda}</p>
        </>
      )}
      {destino.rede === "facebook" && <div className="pv-fb-acoes"><span>Curtir</span><span>Comentar</span><span>Compartilhar</span></div>}
    </div>
  );
}
