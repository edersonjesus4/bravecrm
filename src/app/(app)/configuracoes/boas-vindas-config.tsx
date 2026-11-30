"use client";
// Configuração das boas-vindas automáticas no Instagram e Facebook.
import { useState } from "react";
import { HandHeart } from "lucide-react";
import { useStore } from "@/lib/store";
import { CANAL_INFO } from "@/components/icons";
import { montarBoasVindas, TEXTO_BOAS_VINDAS_PADRAO } from "@/lib/boas-vindas";
import type { CompanyData } from "@/lib/types";

type BV = NonNullable<CompanyData["boasVindas"]>;

export function BoasVindasConfig() {
  const s = useStore();
  const d = s.data!;
  const pode = s.can("editar");
  const [f, setF] = useState<BV>(() => d.boasVindas ?? { comentario: false, primeiraMensagem: false, canais: ["instagram", "facebook"], texto: TEXTO_BOAS_VINDAS_PADRAO, servicoIds: [] });
  const conectados = (["instagram", "facebook"] as const).filter((c) => d.channels.some((x) => x.canal === c && x.estado === "conectado"));
  const previa = montarBoasVindas({ ...d, boasVindas: f }, "Maria");
  const alternar = <T,>(lista: T[], v: T) => (lista.includes(v) ? lista.filter((x) => x !== v) : [...lista, v]);
  function salvar() {
    if (f.canais.length === 0 && (f.comentario || f.primeiraMensagem)) return s.toast("Escolha ao menos uma rede.", "err");
    s.mutate("editar", "Boas-vindas automáticas", `${f.comentario ? "comentários" : ""} ${f.primeiraMensagem ? "primeira mensagem" : ""}`.trim() || "desligadas", (x) => { x.boasVindas = { ...f, texto: f.texto.trim().slice(0, 900) }; }, "Boas-vindas salvas.");
  }
  return (
    <section className="card stack" style={{ marginTop: 16 }}>
      <h2 className="row" style={{ gap: 8 }}><HandHeart size={20} /> Boas-vindas automáticas (Instagram e Facebook)</h2>
      <p className="small muted">A IA dá as boas-vindas e oferece seus serviços no Direct ou no Messenger. Pelas regras da Meta, a empresa só pode mandar mensagem para quem interagiu: por isso a mensagem sai quando a pessoa <b>comenta num post</b> ou <b>manda a primeira mensagem</b>. Cada pessoa recebe as boas-vindas uma vez só.</p>
      {!conectados.length && <p className="chip warn" style={{ height: "auto", padding: 10, borderRadius: 12 }}>Conecte o Instagram ou o Facebook acima para usar.</p>}
      <label className="check"><input type="checkbox" disabled={!pode} checked={f.comentario} onChange={(e) => setF({ ...f, comentario: e.target.checked })} /> Quando alguém comentar num post, mandar as boas-vindas no privado</label>
      <label className="check"><input type="checkbox" disabled={!pode} checked={f.primeiraMensagem} onChange={(e) => setF({ ...f, primeiraMensagem: e.target.checked })} /> Na primeira mensagem da pessoa, começar com as boas-vindas</label>
      <div className="row wrap" style={{ gap: 8 }}>
        <span className="small"><b>Redes:</b></span>
        {(["instagram", "facebook"] as const).map((c) => { const L = CANAL_INFO[c].Logo; return <label key={c} className="check"><input type="checkbox" disabled={!pode} checked={f.canais.includes(c)} onChange={() => setF({ ...f, canais: alternar(f.canais, c) })} /> <L size={14} /> {CANAL_INFO[c].nome}</label>; })}
      </div>
      <label className="stack" style={{ gap: 6 }}><span className="small"><b>Mensagem</b> — use {"{nome}"}, {"{empresa}"} e {"{servicos}"}</span>
        <textarea className="input" rows={3} disabled={!pode} value={f.texto} maxLength={900} onChange={(e) => setF({ ...f, texto: e.target.value })} /></label>
      <div className="stack" style={{ gap: 6 }}>
        <span className="small"><b>Serviços a oferecer</b> (sem marcar, usa os 3 primeiros ativos)</span>
        <div className="row wrap" style={{ gap: 6 }}>
          {d.services.filter((x) => x.ativo).map((sv) => <button key={sv.id} type="button" disabled={!pode} className={`chip ${f.servicoIds.includes(sv.id) ? "iris" : ""}`} style={{ height: "auto", padding: "5px 10px", cursor: "pointer", border: 0 }} aria-pressed={f.servicoIds.includes(sv.id)} onClick={() => setF({ ...f, servicoIds: alternar(f.servicoIds, sv.id) })}>{sv.nome}</button>)}
        </div>
      </div>
      <div className="g-resp"><span className="small muted">Prévia</span><p style={{ margin: 0 }}>{previa}</p></div>
      {pode && <div><button className="btn btn-primary btn-sm" onClick={salvar}>Salvar boas-vindas</button></div>}
    </section>
  );
}
