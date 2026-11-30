"use client";
// Cartão da Visão geral: nota do Google, avaliações sem resposta e alcance das redes (28 dias).
import { useEffect, useState } from "react";
import Link from "next/link";
import { useStore } from "@/lib/store";
import { CANAL_INFO } from "./icons";
import { Estrelas, useGoogle } from "./google-avaliacoes";

type Rede = { seguidores?: number; totais: Record<string, number> };

export function ResumoRedes() {
  const s = useStore();
  const d = s.data!;
  const { dados: g } = useGoogle();
  const [ins, setIns] = useState<{ instagram?: Rede; facebook?: Rede } | null>(null);
  const temRede = d.channels.some((c) => (c.canal === "instagram" || c.canal === "facebook") && c.estado === "conectado");
  useEffect(() => {
    if (!s.remote || !temRede) return;
    void fetch(`/api/social/insights?companyId=${d.company.id}&dias=28`).then((r) => r.json()).then(setIns).catch(() => null);
  }, [s.remote, temRede, d.company.id]);
  if (!s.remote || (!temRede && !d.google?.conectado)) return null;
  const semResp = g?.avaliacoes?.filter((a) => !a.resposta).length ?? 0;
  const linha = (rede: "instagram" | "facebook", r?: Rede) => {
    if (!r) return null;
    const L = CANAL_INFO[rede].Logo;
    return (
      <div className="rd-mini">
        <span className="pub-rede" style={{ background: CANAL_INFO[rede].fundo, width: 22, height: 22 }}><L size={12} /></span>
        <span><b className="num">{(r.totais.reach ?? 0).toLocaleString("pt-BR")}</b> <span className="small muted">alcance</span></span>
        <span><b className="num">{(r.totais.total_interactions ?? (r.totais.likes ?? 0) + (r.totais.comments ?? 0)).toLocaleString("pt-BR")}</b> <span className="small muted">interações</span></span>
        {r.seguidores !== undefined && <span><b className="num">{r.seguidores.toLocaleString("pt-BR")}</b> <span className="small muted">seguidores</span></span>}
      </div>
    );
  };
  return (
    <section className="card stack" style={{ gap: 10 }}>
      <div className="row between"><h2>Redes e avaliações</h2><Link href="/redes" className="small">Ver tudo</Link></div>
      {g?.conectado && g.local && (
        <div className="rd-mini">
          <b className="num" style={{ fontSize: 22 }}>{(g.media ?? 0).toFixed(1)}</b><Estrelas n={g.media ?? 0} />
          <span className="small muted">{g.total ?? 0} avaliações no Google</span>
          {semResp > 0 && <Link href="/redes" className="chip warn" style={{ height: "auto", padding: "3px 8px" }}>{semResp} sem resposta</Link>}
        </div>
      )}
      {linha("instagram", ins?.instagram)}
      {linha("facebook", ins?.facebook)}
      <span className="small muted">Últimos 28 dias.</span>
    </section>
  );
}
