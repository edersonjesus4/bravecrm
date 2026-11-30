"use client";
// Avaliações do Google: conexão (Configurações › Canais), lista com resposta e resumo para o painel.
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { MessageSquareReply, RefreshCw, Star } from "lucide-react";
import { useStore } from "@/lib/store";

export interface AvaliacaoG { id: string; autor: string; foto?: string; nota: number; texto: string; quando: string; resposta?: string; respondidaEm?: string }
export interface DadosGoogle { conectado: boolean; local?: string; localNome?: string; locais?: { id: string; nome: string }[]; media?: number; total?: number; avaliacoes?: AvaliacaoG[]; erro?: string }

export function useGoogle() {
  const s = useStore();
  const id = s.data?.company.id;
  const [dados, setDados] = useState<DadosGoogle | null>(null);
  const [carregando, setCarregando] = useState(false);
  const carregar = useCallback(async () => {
    if (!id || !s.remote) return;
    setCarregando(true);
    const r = await fetch(`/api/google/avaliacoes?companyId=${id}`, { cache: "no-store" }).then((x) => x.json()).catch(() => null);
    setDados(r ?? { conectado: false, erro: "Não foi possível consultar o Google agora." });
    setCarregando(false);
  }, [id, s.remote]);
  useEffect(() => { void carregar(); }, [carregar]);
  return { dados, carregando, carregar };
}

export function Estrelas({ n, tam = 14 }: { n: number; tam?: number }) {
  return <span className="g-estrelas" aria-label={`${n} de 5 estrelas`}>{[1, 2, 3, 4, 5].map((i) => <Star key={i} size={tam} fill={i <= Math.round(n) ? "currentColor" : "none"} />)}</span>;
}

export function GoogleConfig() {
  const s = useStore();
  const d = s.data!;
  const g = d.google;
  const pode = s.can("equipe") || s.can("editar");
  async function escolher(local: string, nome: string) {
    const r = await fetch("/api/google/avaliacoes", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ companyId: d.company.id, local, nome }) });
    if (r.ok) { s.toast("Perfil do Google escolhido."); void s.refresh(); } else s.toast("Não foi possível salvar.", "err");
  }
  async function desconectar() {
    if (!confirm("Desconectar o Google? As avaliações deixam de aparecer no Brave (no Google elas continuam).")) return;
    await fetch(`/api/google/avaliacoes?companyId=${d.company.id}`, { method: "DELETE" });
    void s.refresh();
  }
  return (
    <section className="card stack" style={{ marginTop: 16 }}>
      <div className="row between wrap"><h2 className="row" style={{ gap: 8 }}><Star size={20} /> Avaliações do Google</h2>
        {g?.conectado ? <span className="chip ok">Conectado{g.localNome ? ` · ${g.localNome}` : ""}</span> : <span className="chip">Não conectado</span>}</div>
      <p className="small muted">Veja e responda as avaliações do seu Perfil da Empresa no Google direto pelo Brave. A nota e as últimas avaliações também aparecem na Visão geral.</p>
      {g?.aviso && <p className="chip warn" style={{ height: "auto", padding: 10, borderRadius: 12 }}>{g.aviso}</p>}
      {g?.conectado && !g.local && (g.locais?.length ? (
        <label className="stack" style={{ gap: 6 }}><span className="small"><b>Escolha qual perfil acompanhar:</b></span>
          <select className="input" defaultValue="" onChange={(e) => { const l = g.locais!.find((x) => x.id === e.target.value); if (l) void escolher(l.id, l.nome); }}>
            <option value="" disabled>Selecione…</option>
            {g.locais.map((l) => <option key={l.id} value={l.id}>{l.nome}</option>)}
          </select></label>
      ) : <p className="small muted">Nenhum perfil encontrado nesta conta do Google. Entre com a conta que administra o Perfil da Empresa.</p>)}
      {pode && s.remote && (
        <div className="row wrap">
          <a className="btn btn-primary btn-sm" href={`/api/google/conectar?companyId=${d.company.id}`}>{g?.conectado ? "Reconectar Google" : "Conectar Google"}</a>
          {g?.conectado && g.locais && g.locais.length > 1 && g.local && <select className="input" style={{ width: "auto", minHeight: 36 }} value={g.local} onChange={(e) => { const l = g.locais!.find((x) => x.id === e.target.value); if (l) void escolher(l.id, l.nome); }}>{g.locais.map((l) => <option key={l.id} value={l.id}>{l.nome}</option>)}</select>}
          {g?.conectado && <button className="btn btn-ghost btn-sm" onClick={() => void desconectar()}>Desconectar</button>}
        </div>
      )}
    </section>
  );
}

export function AvaliacoesGoogle() {
  const s = useStore();
  const d = s.data!;
  const { dados, carregando, carregar } = useGoogle();
  const [texto, setTexto] = useState<Record<string, string>>({});
  const [enviando, setEnviando] = useState<string | null>(null);
  const [filtro, setFiltro] = useState<"todas" | "sem" | "baixas">("todas");
  const pode = s.can("editar");

  async function responder(a: AvaliacaoG) {
    const t = (texto[a.id] ?? "").trim();
    if (t.length < 2) return;
    setEnviando(a.id);
    const r = await fetch("/api/google/avaliacoes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ companyId: d.company.id, reviewId: a.id, texto: t }) });
    const j = await r.json().catch(() => ({}));
    setEnviando(null);
    if (!r.ok) return s.toast(j.error ?? "Não foi possível responder.", "err");
    s.toast("Resposta publicada no Google.");
    setTexto((x) => ({ ...x, [a.id]: "" }));
    void carregar();
  }
  function sugestao(a: AvaliacaoG) {
    const nome = a.autor.split(" ")[0];
    const t = a.nota >= 4 ? `Olá, ${nome}! Muito obrigado pela avaliação. Ficamos felizes com sua experiência na ${d.company.nome} e esperamos te ver de novo em breve!`
      : `Olá, ${nome}. Obrigado pelo retorno, sentimos muito pela sua experiência. Queremos entender melhor e resolver: pode nos chamar no WhatsApp? Equipe ${d.company.nome}.`;
    setTexto((x) => ({ ...x, [a.id]: t }));
  }

  if (!s.remote) return <p className="small muted">Disponível na versão publicada.</p>;
  if (!dados) return <p className="small muted">Carregando avaliações…</p>;
  if (!dados.conectado) return <div className="suggest" style={{ borderStyle: "solid" }}><b>Conecte o Google para ver suas avaliações.</b><p className="small" style={{ marginTop: 6 }}>Em <Link href="/configuracoes?aba=canais">Configurações › Canais</Link>, clique em “Conectar Google”.</p></div>;
  if (!dados.local) return <p className="small muted">Escolha o perfil do Google em <Link href="/configuracoes?aba=canais">Configurações › Canais</Link>.</p>;
  const lista = (dados.avaliacoes ?? []).filter((a) => filtro === "todas" ? true : filtro === "sem" ? !a.resposta : a.nota <= 3);
  return (
    <div className="stack">
      <div className="row between wrap">
        <div className="row" style={{ gap: 12 }}><b style={{ fontSize: 32 }} className="num">{(dados.media ?? 0).toFixed(1)}</b><div><Estrelas n={dados.media ?? 0} tam={18} /><br /><span className="small muted">{dados.total ?? 0} avaliações · {dados.localNome}</span></div></div>
        <div className="row" style={{ gap: 8 }}>
          <div className="segmented" role="group">
            {([["todas", "Todas"], ["sem", "Sem resposta"], ["baixas", "Notas baixas"]] as const).map(([k, l]) => <button key={k} aria-pressed={filtro === k} onClick={() => setFiltro(k)}>{l}</button>)}
          </div>
          <button className="icon-btn" onClick={() => void carregar()} aria-label="Atualizar" disabled={carregando}><RefreshCw size={16} /></button>
        </div>
      </div>
      {dados.erro && <p className="chip err" style={{ height: "auto", padding: 10, borderRadius: 12 }}>{dados.erro}</p>}
      <ul className="g-lista">
        {lista.map((a) => (
          <li key={a.id} className="g-item">
            <div className="row between wrap"><b>{a.autor}</b><span className="small muted">{new Date(a.quando).toLocaleDateString("pt-BR")}</span></div>
            <Estrelas n={a.nota} />
            {a.texto ? <p>{a.texto}</p> : <p className="small muted">(Avaliação sem comentário)</p>}
            {a.resposta ? <div className="g-resp"><span className="small muted">Sua resposta</span><p>{a.resposta}</p></div> : pode && (
              <div className="stack" style={{ gap: 6 }}>
                <textarea className="input" rows={2} placeholder="Escreva sua resposta pública…" value={texto[a.id] ?? ""} onChange={(e) => setTexto((x) => ({ ...x, [a.id]: e.target.value }))} />
                <div className="row" style={{ gap: 6 }}>
                  <button className="btn btn-ghost btn-sm" onClick={() => sugestao(a)}>Sugerir resposta</button>
                  <button className="btn btn-primary btn-sm" disabled={enviando === a.id || (texto[a.id] ?? "").trim().length < 2} onClick={() => void responder(a)}><MessageSquareReply size={15} /> {enviando === a.id ? "Enviando…" : "Responder"}</button>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
      {!lista.length && <p className="small muted">Nenhuma avaliação neste filtro.</p>}
    </div>
  );
}
