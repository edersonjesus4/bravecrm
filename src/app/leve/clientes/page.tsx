// Clientes da versão leve: busca e lista com dias sem atendimento.
import { contexto, telF } from "@/lib/server/leve";
import { diasSemAtendimento } from "@/lib/domain";
import { Avisos, Rodape, Topo } from "../ui";

export const dynamic = "force-dynamic";

export default async function ClientesLeve({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const ctx = await contexto();
  const d = ctx.data;
  const q = (sp.q ?? "").toLowerCase();
  const digitos = q.replace(/\D/g, "");
  const lista = d.clients.filter((c) => !c.arquivado && (!q || c.nome.toLowerCase().includes(q) || (digitos && (c.whatsapp ?? "").includes(digitos)))).sort((a, b) => a.nome.localeCompare(b.nome));

  return (
    <>
      <Topo ctx={ctx} ativo="/leve/clientes" />
      <main className="lv-conteudo">
        <Avisos sp={sp} />
        <h1>Clientes</h1>
        <form method="get" action="/leve/clientes" style={{ marginBottom: 12 }}>
          <input type="search" name="q" defaultValue={sp.q ?? ""} placeholder="Buscar nome ou telefone" aria-label="Buscar cliente" />
        </form>
        <p className="lv-pequeno" style={{ marginBottom: 10 }}>{lista.length} cliente(s){lista.length > 150 ? " · mostrando os 150 primeiros, use a busca" : ""}</p>
        <section className="lv-card">
          {lista.slice(0, 150).map((c) => {
            const dias = diasSemAtendimento(c);
            return (
              <a key={c.id} className="lv-linha" href={`/leve/clientes/${encodeURIComponent(c.id)}`} style={{ textDecoration: "none", color: "#201d26" }}>
                <div><b>{c.nome}</b>{c.temperatura === "quente" && <> <span className="lv-chip quente">quente</span></>}{c.temperatura === "frio" && <> <span className="lv-chip frio">frio</span></>}<div className="lv-pequeno">{telF(c.whatsapp)}</div></div>
                {dias !== null && <span className={`lv-chip ${dias >= 30 ? "erro" : "ok"}`}>{dias} dias sem atendimento</span>}
              </a>
            );
          })}
          {!lista.length && <p className="lv-pequeno">Nenhum cliente encontrado.</p>}
        </section>
      </main>
      <Rodape ctx={ctx} />
    </>
  );
}
