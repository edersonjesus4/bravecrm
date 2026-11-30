// Funil da versão leve: etapas uma abaixo da outra, com mudança de etapa por seletor.
import { contexto, brlF, telF } from "@/lib/server/leve";
import { Avisos, Rodape, Topo } from "../ui";

export const dynamic = "force-dynamic";

export default async function FunilLeve({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const ctx = await contexto();
  const d = ctx.data;
  const etapas = [...d.stages].sort((a, b) => a.ordem - b.ordem);
  const ativos = new Map(d.clients.filter((c) => !c.arquivado).map((c) => [c.id, c]));
  const ops = d.opportunities.filter((o) => !o.arquivada && ativos.has(o.clientId));

  return (
    <>
      <Topo ctx={ctx} ativo="/leve/funil" />
      <main className="lv-conteudo">
        <Avisos sp={sp} />
        <h1>Funil comercial</h1>
        {etapas.map((st) => {
          const col = ops.filter((o) => o.stageId === st.id);
          // Perdidos saem do funil (ficam na aba Perdidos da Carteira, na versão completa).
          if (st.tipo === "perda") return <p key={st.id} className="lv-aviso info">{col.length} cliente(s) marcados como perdidos ficam na Carteira › Perdidos.</p>;
          return (
            <section key={st.id} className="lv-card lv-etapa">
              <h2>{st.nome} <span>· {col.length} · {brlF(col.reduce((t, o) => t + o.valor, 0))}</span></h2>
              {col.map((o) => {
                const c = ativos.get(o.clientId)!;
                return (
                  <div key={o.id} className="lv-linha" style={{ display: "block" }}>
                    <div><a href={`/leve/clientes/${encodeURIComponent(c.id)}`}><b>{c.nome}</b></a> <span className="lv-pequeno">{telF(c.whatsapp)} · {brlF(o.valor)}</span></div>
                    {st.tipo !== "perda" && (
                      <form method="post" action="/leve/acao" style={{ marginTop: 6 }}>
                        <input type="hidden" name="op" value="mover" /><input type="hidden" name="id" value={o.id} /><input type="hidden" name="voltar" value="/leve/funil" />
                        <select name="stageId" defaultValue={o.stageId} aria-label={`Etapa de ${c.nome}`} style={{ width: "auto", display: "inline-block", maxWidth: "60%" }}>
                          {etapas.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
                        </select>{" "}
                        <input type="text" name="motivo" placeholder="Motivo (se perda)" style={{ width: "auto", display: "inline-block", maxWidth: "35%" }} aria-label="Motivo da perda" />{" "}
                        <button className="lv-btn pequeno" type="submit">Mover</button>
                      </form>
                    )}
                  </div>
                );
              })}
              {!col.length && <p className="lv-pequeno">Nenhuma oportunidade.</p>}
            </section>
          );
        })}
      </main>
      <Rodape ctx={ctx} />
    </>
  );
}
