"use client";
// Botão “Cobrar” (em qualquer lugar com cliente) e a pergunta “Realizou o pagamento?” ao concluir um atendimento.
import { useState } from "react";
import { CheckCircle2, HandCoins, Send } from "lucide-react";
import { useStore } from "@/lib/store";
import { brl, normalizarTelefone, uid } from "@/lib/domain";
import { ROTULO_FORMA, aReceber, mensagemCobranca, type ItemReceber } from "@/lib/cobranca";
import { saldo, totalAgendamento } from "@/lib/pagamentos";
import type { CompanyData, FormaPagamento } from "@/lib/types";
import { Dialog } from "./ui";

const FORMAS: FormaPagamento[] = ["pix", "dinheiro", "cartao", "boleto", "link", "outro"];
const numero = (v: string) => Math.round(Number(v.replace(/\./g, "").replace(",", ".")) * 100) / 100;

function temFormas(d: CompanyData) { return !!d.recursos?.pix?.ativo || !!d.formasPagamento?.linkCartao || !!d.formasPagamento?.linkBoleto; }

/** Envia a cobrança pelo WhatsApp (Pix + cartão + boleto conforme configurado). */
export async function enviarCobrancaWhats(d: CompanyData, telefone: string | undefined, nome: string, descricao: string, valor: number, chave: string, vencimento?: string): Promise<string | null> {
  if (!telefone) return "Este cliente não tem WhatsApp cadastrado. Adicione na ficha.";
  if (!temFormas(d)) return "Configure uma forma de pagamento em Cobrança › Formas de pagamento.";
  const texto = mensagemCobranca(d, nome, descricao, valor, vencimento, chave.replace(/\W/g, "").slice(-14).toUpperCase());
  const r = await fetch("/api/cobranca/enviar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ companyId: d.company.id, telefone, nome, texto, chave }) }).catch(() => null);
  if (!r) return "Sem conexão.";
  if (!r.ok) { const j = await r.json().catch(() => ({})); return j.error ?? "Não foi possível enviar."; }
  return null;
}

export function BotaoCobrar({ clientId, compacto, rotulo = "Cobrar" }: { clientId: string; compacto?: boolean; rotulo?: string }) {
  const [aberto, setAberto] = useState(false);
  return (
    <>
      {compacto
        ? <button type="button" className="ct-icone" onClick={(e) => { e.stopPropagation(); setAberto(true); }} aria-label="Cobrar cliente" title="Cobrar"><HandCoins size={15} /></button>
        : <button type="button" className="btn btn-ghost btn-sm" onClick={(e) => { e.stopPropagation(); setAberto(true); }}><HandCoins size={15} /> {rotulo}</button>}
      {aberto && <CobrarDialog clientId={clientId} onClose={() => setAberto(false)} />}
    </>
  );
}

function CobrarDialog({ clientId, onClose }: { clientId: string; onClose(): void }) {
  const s = useStore();
  const d = s.data!;
  const c = d.clients.find((x) => x.id === clientId);
  const pendentes = aReceber(d).filter((x) => x.clientId === clientId);
  const [descricao, setDescricao] = useState("");
  const [valor, setValor] = useState("");
  const [enviando, setEnviando] = useState<string | null>(null);
  const [pagar, setPagar] = useState<ItemReceber | null>(null);
  if (!c) return null;
  const pode = s.can("editar");

  async function cobrar(x: ItemReceber) {
    setEnviando(x.chave);
    const erro = await enviarCobrancaWhats(d, c!.whatsapp, c!.nome, x.descricao, x.valor, `${x.origem === "agenda" ? "AG" : "CB"}${x.id}`, x.origem === "avulsa" ? x.vencimento : undefined);
    setEnviando(null);
    if (erro) return s.toast(erro, "err");
    s.mutate("editar", "Cobrança enviada", `${c!.nome} · ${brl(x.valor)}`, (dd) => {
      const agora = new Date().toISOString();
      if (x.origem === "avulsa") { const cb = dd.cobrancas?.find((y) => y.id === x.id); if (cb) cb.enviadaEm = agora; }
      else { const a = dd.appointments.find((y) => y.id === x.id); if (a) { a.pagamento ??= { recebimentos: [] }; a.pagamento.pixEnviadoEm = agora; } }
    }, "Cobrança enviada pelo WhatsApp.");
  }

  async function novaEEnviar() {
    const v = numero(valor);
    if (!(v > 0) || descricao.trim().length < 2) return;
    const id = uid("cb");
    const hoje = new Date().toLocaleDateString("sv-SE");
    s.mutate("editar", "Cobrança criada", `${c!.nome} · ${brl(v)}`, (x) => {
      x.cobrancas = [{ id, clientId: c!.id, nome: c!.nome, telefone: c!.whatsapp ? normalizarTelefone(c!.whatsapp) : undefined, descricao: descricao.trim().slice(0, 140), valor: v, vencimento: hoje, status: "pendente", criadaEm: new Date().toISOString(), criadaPor: s.me?.nome }, ...(x.cobrancas ?? [])];
    });
    setEnviando("nova");
    const erro = await enviarCobrancaWhats(d, c!.whatsapp, c!.nome, descricao.trim(), v, `CB${id}`, hoje);
    setEnviando(null);
    if (erro) s.toast(`Cobrança criada, mas não enviada: ${erro}`, "err");
    else { s.toast("Cobrança criada e enviada pelo WhatsApp."); setDescricao(""); setValor(""); }
  }

  return (
    <Dialog title={`Cobrar ${c.nome}`} subtitle={c.whatsapp ? `WhatsApp ${c.whatsapp}` : "Sem WhatsApp na ficha"} onClose={onClose}>
      <div className="stack">
        {!temFormas(d) && <p className="chip warn" style={{ height: "auto", padding: 10, borderRadius: 12 }}>Configure Pix, cartão ou boleto em <a href="/cobranca">Cobrança › Formas de pagamento</a>.</p>}
        <b>Em aberto</b>
        {pendentes.length ? (
          <ul className="cob-lista">
            {pendentes.map((x) => (
              <li key={x.chave} className={x.vencido ? "vencido" : ""} style={{ gridTemplateColumns: "1fr auto" }}>
                <div className="cob-info"><b>{x.descricao}</b><span className="small muted">{x.vencido ? "Vencido" : `Vence ${x.vencimento.slice(0, 10).split("-").reverse().join("/")}`}{x.pago > 0 ? ` · pago ${brl(x.pago)}` : ""}</span></div>
                <b className="cob-valor">{brl(x.valor)}</b>
                {pode && (
                  <div className="cob-acoes" style={{ gridColumn: "1 / -1", justifyContent: "flex-start" }}>
                    <button className="btn btn-ghost btn-sm" disabled={enviando === x.chave} onClick={() => void cobrar(x)}><Send size={14} /> {enviando === x.chave ? "Enviando…" : "Enviar cobrança"}</button>
                    <button className="btn btn-primary btn-sm" onClick={() => setPagar(x)}><CheckCircle2 size={14} /> Recebi</button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        ) : <p className="small muted">Nada em aberto para este cliente.</p>}
        {pode && (
          <>
            <b style={{ marginTop: 6 }}>Nova cobrança rápida</b>
            <div className="row wrap" style={{ gap: 8, alignItems: "end" }}>
              <label className="field" style={{ flex: 1, minWidth: 180 }}><span>Descrição</span><input className="input" value={descricao} onChange={(e) => setDescricao(e.target.value)} placeholder="Ex.: Produto, mensalidade, saldo" /></label>
              <label className="field" style={{ width: 120 }}><span>Valor</span><input className="input" inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value.replace(/[^\d,.]/g, ""))} placeholder="0,00" /></label>
              <button className="btn btn-primary btn-sm" disabled={!(numero(valor) > 0) || descricao.trim().length < 2 || enviando === "nova"} onClick={() => void novaEEnviar()}><Send size={14} /> Criar e enviar</button>
            </div>
          </>
        )}
      </div>
      {pagar && <RegistrarPagamento item={pagar} onClose={() => setPagar(null)} />}
    </Dialog>
  );
}

/** Registra um recebimento (agenda ou cobrança avulsa). */
function RegistrarPagamento({ item, onClose }: { item: ItemReceber; onClose(): void }) {
  const s = useStore();
  const [valor, setValor] = useState(item.valor.toFixed(2).replace(".", ","));
  const [forma, setForma] = useState<FormaPagamento>("pix");
  function confirmar() {
    const v = numero(valor);
    if (!(v > 0)) return;
    s.mutate("editar", "Pagamento recebido", `${item.nome} · ${brl(v)}`, (x) => {
      const agora = new Date().toISOString();
      if (item.origem === "agenda") {
        const a = x.appointments.find((y) => y.id === item.id); if (!a) return;
        a.pagamento ??= { recebimentos: [] };
        a.pagamento.recebimentos.push({ id: uid("pg"), valor: v, forma: forma === "boleto" || forma === "link" ? "outro" : forma, quando: agora, por: s.me?.nome, obs: forma === "boleto" ? "Boleto" : forma === "link" ? "Link de pagamento" : undefined });
      } else {
        const cb = x.cobrancas?.find((y) => y.id === item.id); if (!cb) return;
        cb.status = "pago"; cb.pagaEm = agora; cb.forma = forma; cb.valor = v;
      }
    }, "Pagamento registrado.");
    onClose();
  }
  return (
    <Dialog title="Registrar pagamento" subtitle={`${item.nome} · ${item.descricao}`} onClose={onClose}
      footer={<><button className="btn btn-ghost" onClick={onClose}>Cancelar</button><button className="btn btn-primary" onClick={confirmar}>Confirmar recebimento</button></>}>
      <div className="stack">
        <label className="field"><span>Valor recebido</span><input className="input" inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value.replace(/[^\d,.]/g, ""))} /></label>
        <div className="cob-formas">{FORMAS.map((f) => <button key={f} type="button" className={forma === f ? "sel" : ""} onClick={() => setForma(f)}>{ROTULO_FORMA[f]}</button>)}</div>
      </div>
    </Dialog>
  );
}

/** “Concluir atendimento”: pergunta se o cliente pagou e já registra (ou deixa a receber / envia cobrança). */
export function ConcluirAtendimento({ apptId, onClose, onFeito }: { apptId: string; onClose(): void; onFeito?(): void }) {
  const s = useStore();
  const d = s.data!;
  const a = d.appointments.find((x) => x.id === apptId);
  const falta = a ? saldo(a) : 0;
  const [valor, setValor] = useState(falta.toFixed(2).replace(".", ","));
  const [forma, setForma] = useState<FormaPagamento>("pix");
  const [enviando, setEnviando] = useState(false);
  if (!a) return null;
  const c = d.clients.find((x) => x.id === a.clientId);
  const total = totalAgendamento(a);

  function concluir() { s.setAppointmentStatus(a!.id, "concluido"); }
  function pagou() {
    const v = numero(valor);
    concluir();
    if (v > 0) s.mutate("editar", "Pagamento recebido", `${c?.nome ?? ""} · ${brl(v)}`, (x) => {
      const ap = x.appointments.find((y) => y.id === a!.id); if (!ap) return;
      ap.pagamento ??= { recebimentos: [] };
      ap.pagamento.recebimentos.push({ id: uid("pg"), valor: v, forma: forma === "boleto" || forma === "link" ? "outro" : forma, quando: new Date().toISOString(), por: s.me?.nome, obs: forma === "boleto" ? "Boleto" : forma === "link" ? "Link de pagamento" : undefined });
    }, "Atendimento concluído e pagamento registrado.");
    onFeito?.(); onClose();
  }
  async function naoPagou(cobrarAgora: boolean) {
    concluir();
    if (cobrarAgora && c && falta > 0) {
      setEnviando(true);
      const erro = await enviarCobrancaWhats(d, c.whatsapp, c.nome, a!.itens.map((i) => i.nome).join(" + "), falta, `AG${a!.id}`);
      setEnviando(false);
      if (erro) s.toast(`Atendimento concluído. Cobrança não enviada: ${erro}`, "err"); else s.toast("Atendimento concluído e cobrança enviada pelo WhatsApp.");
    }
    onFeito?.(); onClose();
  }

  return (
    <Dialog title="Concluir atendimento" subtitle={`${c?.nome ?? "Cliente"} · ${a.itens.map((i) => i.nome).join(" + ")}`} onClose={onClose}>
      <div className="stack">
        {total > 0 && falta <= 0 ? (
          <>
            <p className="chip ok" style={{ height: "auto", padding: 10, borderRadius: 12 }}>Já está pago ({brl(total)}).</p>
            <button className="btn btn-primary" onClick={() => { concluir(); onFeito?.(); onClose(); }}><CheckCircle2 size={16} /> Concluir atendimento</button>
          </>
        ) : (
          <>
            <b className="concluir-pergunta">O cliente realizou o pagamento?</b>
            {total > 0 && <p className="small muted">Total {brl(total)}{falta < total ? ` · falta ${brl(falta)}` : ""}</p>}
            <div className="concluir-sim">
              <label className="field" style={{ width: 140 }}><span>Valor pago</span><input className="input" inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value.replace(/[^\d,.]/g, ""))} /></label>
              <div className="cob-formas">{FORMAS.map((f) => <button key={f} type="button" className={forma === f ? "sel" : ""} onClick={() => setForma(f)}>{ROTULO_FORMA[f]}</button>)}</div>
              <button className="btn btn-primary" onClick={pagou}><CheckCircle2 size={16} /> Sim, pagou — concluir</button>
            </div>
            <div className="row wrap" style={{ gap: 8 }}>
              <button className="btn btn-ghost" disabled={enviando} onClick={() => void naoPagou(true)}><Send size={15} /> {enviando ? "Enviando…" : "Não pagou — concluir e enviar cobrança"}</button>
              <button className="btn btn-ghost" disabled={enviando} onClick={() => void naoPagou(false)}>Concluir e cobrar depois</button>
            </div>
            <p className="small muted">O que não foi pago fica em Cobrança › A receber.</p>
          </>
        )}
      </div>
    </Dialog>
  );
}
