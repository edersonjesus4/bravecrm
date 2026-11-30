// Conversas da versão leve: lista com as mais recentes primeiro.
import { contexto, horaF, diaF, telF } from "@/lib/server/leve";
import { conversationClient } from "@/lib/chat";
import { Avisos, Rodape, Topo } from "../ui";

export const dynamic = "force-dynamic";
const CANAL: Record<string, string> = { whatsapp: "WhatsApp", instagram: "Instagram", facebook: "Facebook", tiktok: "TikTok" };

export default async function ConversasLeve({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const ctx = await contexto();
  const d = ctx.data;
  const q = (sp.q ?? "").toLowerCase();
  const lista = d.conversations
    .filter((c) => !q || `${conversationClient(d.clients, c)?.nome ?? c.nomeExibicao} ${c.identificador}`.toLowerCase().includes(q))
    .sort((a, b) => b.atualizadoEm.localeCompare(a.atualizadoEm)).slice(0, 80);

  return (
    <>
      <Topo ctx={ctx} ativo="/leve/conversas" />
      <main className="lv-conteudo">
        <Avisos sp={sp} />
        <h1>Conversas</h1>
        <form method="get" action="/leve/conversas" style={{ marginBottom: 12 }}>
          <input type="search" name="q" defaultValue={sp.q ?? ""} placeholder="Buscar nome ou telefone" aria-label="Buscar" />
        </form>
        <p className="lv-pequeno" style={{ marginBottom: 10 }}>Novas mensagens aparecem ao abrir ou atualizar a página. <a href="/leve/conversas">Atualizar</a></p>
        <section className="lv-card">
          {lista.map((c) => {
            const ultima = d.messages.filter((m) => m.conversationId === c.id).slice(-1)[0];
            const cli = conversationClient(d.clients, c);
            const pedido = d.messages.some((m) => m.conversationId === c.id && m.acao?.tipo === "agendar" && m.acao.estado === "pendente");
            return (
              <a key={c.id} className="lv-linha" href={`/leve/conversas/${encodeURIComponent(c.id)}`} style={{ textDecoration: "none", color: "#201d26" }}>
                <div>
                  <b>{cli?.nome ?? c.nomeExibicao}</b>{" "}
                  {c.naoLidas > 0 && <span className="lv-chip erro">{c.naoLidas} nova(s)</span>}
                  {pedido && <span className="lv-chip alerta">pediu horário</span>}
                  {cli?.temperatura === "quente" && <span className="lv-chip quente">quente</span>}
                  {cli?.temperatura === "frio" && <span className="lv-chip frio">frio</span>}
                  <div className="lv-pequeno" style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{CANAL[c.canal]} · {telF(c.identificador)} · {ultima ? `${ultima.autor === "ia" ? "IA: " : ""}${ultima.texto}` : ""}</div>
                </div>
                <span className="lv-pequeno">{diaF(c.atualizadoEm, ctx.fuso)} {horaF(c.atualizadoEm, ctx.fuso)}</span>
              </a>
            );
          })}
          {!lista.length && <p className="lv-pequeno">Nenhuma conversa encontrada.</p>}
        </section>
      </main>
      <Rodape ctx={ctx} />
    </>
  );
}
