"use client";
// Redes e avaliações: estatísticas do Instagram e Facebook + avaliações do Google, num lugar só.
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ExternalLink, Heart, MessageCircle, RefreshCw, Share2, Star } from "lucide-react";
import { useStore } from "@/lib/store";
import { CANAL_INFO } from "@/components/icons";
import { AvaliacoesGoogle } from "@/components/google-avaliacoes";

interface Post { id: string; legenda: string; tipo: string; img?: string; link?: string; quando: string; curtidas: number; comentarios: number; compart?: number }
interface Rede { nome?: string; seguidores?: number; publicacoes?: number; totais: Record<string, number>; serie: { dia: string; valor: number }[]; posts: Post[]; avisos: string[] }
interface Insights { instagram?: Rede; facebook?: Rede; dias: number }

const ROT: [string, string][] = [["reach", "Alcance"], ["views", "Visualizações"], ["accounts_engaged", "Contas engajadas"], ["total_interactions", "Interações"], ["likes", "Curtidas"], ["comments", "Comentários"], ["shares", "Compartilhamentos"], ["saves", "Salvamentos"], ["follows", "Seguidores novos"]];
const num = (n?: number) => (n ?? 0).toLocaleString("pt-BR");

function useInsights(dias = 28) {
  const s = useStore();
  const id = s.data?.company.id;
  const [dados, setDados] = useState<Insights | null>(null);
  const [carregando, setCarregando] = useState(false);
  const carregar = useCallback(async () => {
    if (!id || !s.remote) return;
    setCarregando(true);
    setDados(await fetch(`/api/social/insights?companyId=${id}&dias=${dias}`).then((r) => r.json()).catch(() => null));
    setCarregando(false);
  }, [id, s.remote, dias]);
  useEffect(() => { void carregar(); }, [carregar]);
  return { dados, carregando, carregar };
}

function Grafico({ serie }: { serie: { dia: string; valor: number }[] }) {
  if (serie.length < 2) return null;
  const max = Math.max(1, ...serie.map((x) => x.valor));
  return (
    <div className="rd-graf" role="img" aria-label="Alcance por dia">
      {serie.map((x) => <span key={x.dia} style={{ height: `${Math.max(3, (x.valor / max) * 100)}%` }} title={`${new Date(x.dia + "T12:00").toLocaleDateString("pt-BR")}: ${num(x.valor)}`} />)}
    </div>
  );
}

function PainelRede({ rede, r }: { rede: "instagram" | "facebook"; r?: Rede }) {
  const L = CANAL_INFO[rede].Logo;
  if (!r) return <section className="card"><h2 className="row" style={{ gap: 8 }}><L size={18} /> {CANAL_INFO[rede].nome}</h2><p className="small muted" style={{ marginTop: 8 }}>Não conectado. Conecte em <Link href="/configuracoes?aba=canais">Configurações › Canais</Link>.</p></section>;
  const cards = ROT.filter(([k]) => r.totais[k] !== undefined);
  return (
    <section className="card stack">
      <div className="row between wrap">
        <h2 className="row" style={{ gap: 8 }}><span className="pub-rede" style={{ background: CANAL_INFO[rede].fundo, width: 26, height: 26 }}><L size={14} /></span> {r.nome ?? CANAL_INFO[rede].nome}</h2>
        <div className="row" style={{ gap: 8 }}>
          {r.seguidores !== undefined && <span className="chip iris" style={{ height: "auto", padding: "5px 10px" }}>{num(r.seguidores)} seguidores</span>}
          {r.publicacoes !== undefined && <span className="chip" style={{ height: "auto", padding: "5px 10px" }}>{num(r.publicacoes)} posts</span>}
        </div>
      </div>
      {r.avisos.map((a) => <p key={a} className="chip warn" style={{ height: "auto", padding: 10, borderRadius: 12 }}>{a}</p>)}
      {cards.length > 0 && <div className="rd-kpis">{cards.map(([k, l]) => <div key={k} className="rd-kpi"><span className="small muted">{l}</span><b className="num">{num(r.totais[k])}</b></div>)}</div>}
      <Grafico serie={r.serie} />
      {r.posts.length > 0 && <>
        <h3 style={{ fontSize: 15 }}>Últimas postagens</h3>
        <ul className="rd-posts">
          {r.posts.map((p) => (
            <li key={p.id}>
              <a href={p.link} target="_blank" rel="noopener noreferrer" className="rd-thumb">{p.img ? <img src={p.img} alt="" loading="lazy" /> : <span className="small muted">Texto</span>}<span className="rd-tipo">{p.tipo}</span></a>
              <div className="rd-meta">
                <span className="small muted">{new Date(p.quando).toLocaleDateString("pt-BR")}</span>
                <p className="rd-leg">{p.legenda || "(sem legenda)"}</p>
                <div className="row" style={{ gap: 10 }}>
                  <span className="small row" style={{ gap: 3 }}><Heart size={13} /> {num(p.curtidas)}</span>
                  <span className="small row" style={{ gap: 3 }}><MessageCircle size={13} /> {num(p.comentarios)}</span>
                  {p.compart !== undefined && <span className="small row" style={{ gap: 3 }}><Share2 size={13} /> {num(p.compart)}</span>}
                  {p.link && <a className="small row" style={{ gap: 3 }} href={p.link} target="_blank" rel="noopener noreferrer"><ExternalLink size={13} /> Abrir</a>}
                </div>
              </div>
            </li>
          ))}
        </ul>
      </>}
    </section>
  );
}

export default function Redes() {
  const s = useStore();
  const [aba, setAba] = useState<"redes" | "google">("redes");
  const [dias, setDias] = useState(28);
  const { dados, carregando, carregar } = useInsights(dias);
  return (
    <>
      <div className="page-head">
        <div><h1>Redes e avaliações</h1><p>Alcance, interações e postagens do Instagram e Facebook, e as avaliações do Google para responder por aqui.</p></div>
      </div>
      <div className="row between wrap" style={{ marginBottom: 14 }}>
        <div className="segmented" role="tablist">
          <button role="tab" aria-selected={aba === "redes"} onClick={() => setAba("redes")}>Instagram e Facebook</button>
          <button role="tab" aria-selected={aba === "google"} onClick={() => setAba("google")}><Star size={14} /> Avaliações do Google</button>
        </div>
        {aba === "redes" && <div className="row" style={{ gap: 8 }}>
          <select className="input" style={{ width: "auto", minHeight: 36 }} value={dias} onChange={(e) => setDias(Number(e.target.value))} aria-label="Período">
            <option value={7}>Últimos 7 dias</option><option value={28}>Últimos 28 dias</option><option value={90}>Últimos 90 dias</option>
          </select>
          <button className="icon-btn" onClick={() => void carregar()} disabled={carregando} aria-label="Atualizar"><RefreshCw size={16} /></button>
        </div>}
      </div>
      {aba === "google" ? <section className="card"><AvaliacoesGoogle /></section>
        : !s.remote ? <p className="small muted">Disponível na versão publicada.</p>
        : !dados ? <p className="small muted">{carregando ? "Buscando dados nas redes…" : "Não foi possível carregar."}</p>
        : <div className="stack"><PainelRede rede="instagram" r={dados.instagram} /><PainelRede rede="facebook" r={dados.facebook} /></div>}
    </>
  );
}
