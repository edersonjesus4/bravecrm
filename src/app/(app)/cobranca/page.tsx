"use client";
// Cobrança: tudo para receber dos clientes — a receber, recebidos, cobranças avulsas e formas de pagamento.
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Banknote, CalendarClock, CheckCircle2, Copy, CreditCard, FileText, Landmark, Link2, Plus, QrCode, Receipt, Repeat, Send, Trash2, Wallet } from "lucide-react";
import { useStore } from "@/lib/store";
import { brl, normalizarTelefone, uid } from "@/lib/domain";
import { pixCopiaECola } from "@/lib/pix";
import { ROTULO_FORMA, aReceber, excluirAReceber, excluirRecebimento, mensagemCobranca, recebidos, type ItemReceber } from "@/lib/cobranca";
import { Dialog, Empty } from "@/components/ui";
import type { FormaPagamento, FormasPagamento } from "@/lib/types";

type Aba = "receber" | "recebidos" | "nova" | "formas";
const hoje = () => new Date().toLocaleDateString("sv-SE");
const dataBr = (iso: string) => iso.slice(0, 10).split("-").reverse().join("/");

export default function CobrancaPage() {
  const s = useStore();
  const d = s.data!;
  const pode = s.can("editar");
  const [aba, setAba] = useState<Aba>("receber");
  const [filtro, setFiltro] = useState<"todos" | "vencidos" | "sinal">("todos");
  const [receber, setReceber] = useState<ItemReceber | null>(null);
  const [pixDe, setPixDe] = useState<ItemReceber | null>(null);
  const lista = useMemo(() => aReceber(d), [d]);
  const pagos = useMemo(() => recebidos(d), [d]);
  const mesAtual = new Date().toISOString().slice(0, 7);
  const pagosMes = pagos.filter((p) => p.quando.slice(0, 7) === mesAtual);
  const totalReceber = lista.reduce((t, x) => t + x.valor, 0);
  const vencidos = lista.filter((x) => x.vencido);
  const sinais = lista.filter((x) => x.sinalPendente);
  const visiveis = filtro === "vencidos" ? vencidos : filtro === "sinal" ? sinais : lista;
  const pixAtivo = !!d.recursos?.pix?.ativo;
  const temFormas = pixAtivo || !!d.formasPagamento?.linkCartao || !!d.formasPagamento?.linkBoleto;

  function telefoneDe(x: ItemReceber) {
    if (x.origem === "avulsa") { const c = d.cobrancas?.find((y) => y.id === x.id); return c?.telefone || d.clients.find((y) => y.id === c?.clientId)?.whatsapp; }
    return d.clients.find((y) => y.id === x.clientId)?.whatsapp;
  }

  async function enviar(x: ItemReceber) {
    const tel = telefoneDe(x);
    if (!tel) return s.toast("Este cliente não tem WhatsApp cadastrado. Adicione na ficha.", "err");
    if (!temFormas) return s.toast("Configure uma forma de pagamento (Pix, cartão ou boleto) na aba “Formas de pagamento”.", "err");
    const texto = mensagemCobranca(d, x.nome, x.descricao, x.valor, x.origem === "avulsa" ? x.vencimento : undefined, `${x.origem === "agenda" ? "AG" : "CB"}${x.id.replace(/\W/g, "").slice(-12)}`);
    const r = await fetch("/api/cobranca/enviar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ companyId: d.company.id, telefone: tel, nome: x.nome, texto, chave: x.chave }) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    if (!r?.ok) return s.toast(j.error ?? "Não foi possível enviar.", "err");
    s.mutate("editar", "Cobrança enviada", `${x.nome} · ${brl(x.valor)}`, (dd) => {
      const agora = new Date().toISOString();
      if (x.origem === "avulsa") { const c = dd.cobrancas?.find((y) => y.id === x.id); if (c) c.enviadaEm = agora; }
      else { const a = dd.appointments.find((y) => y.id === x.id); if (a) { a.pagamento ??= { recebimentos: [] }; a.pagamento.pixEnviadoEm = agora; } }
    }, "Cobrança enviada pelo WhatsApp.");
  }

  return (
    <>
      <div className="page-head">
        <div><h1>Cobrança</h1><p>Tudo para receber dos seus clientes: Pix, cartão, boleto e dinheiro, num lugar só.</p></div>
        {pode && <button className="btn btn-primary" onClick={() => setAba("nova")}><Plus size={18} /> Nova cobrança</button>}
      </div>

      <div className="cob-kpis">
        <button className={`card cob-kpi${filtro === "todos" && aba === "receber" ? " sel" : ""}`} onClick={() => { setAba("receber"); setFiltro("todos"); }}><span className="cob-ico"><Wallet size={20} /></span><span className="small muted">A receber</span><b>{brl(totalReceber)}</b><span className="small muted">{lista.length} cobrança(s)</span></button>
        <button className={`card cob-kpi alerta${filtro === "vencidos" ? " sel" : ""}`} onClick={() => { setAba("receber"); setFiltro("vencidos"); }}><span className="cob-ico"><CalendarClock size={20} /></span><span className="small muted">Vencido / atendido sem pagar</span><b>{brl(vencidos.reduce((t, x) => t + x.valor, 0))}</b><span className="small muted">{vencidos.length} cobrança(s)</span></button>
        <button className={`card cob-kpi${filtro === "sinal" ? " sel" : ""}`} onClick={() => { setAba("receber"); setFiltro("sinal"); }}><span className="cob-ico"><Banknote size={20} /></span><span className="small muted">Sinais pendentes</span><b>{sinais.length}</b><span className="small muted">para garantir horários</span></button>
        <button className="card cob-kpi ok" onClick={() => setAba("recebidos")}><span className="cob-ico"><CheckCircle2 size={20} /></span><span className="small muted">Recebido neste mês</span><b>{brl(pagosMes.reduce((t, x) => t + x.valor, 0))}</b><span className="small muted">{pagosMes.length} pagamento(s)</span></button>
      </div>

      {!temFormas && <p className="chip warn" style={{ height: "auto", padding: 12, borderRadius: 12, margin: "14px 0" }}>Nenhuma forma de pagamento configurada ainda. <button className="link-btn" onClick={() => setAba("formas")}>Configurar agora</button></p>}

      <div className="segmented" role="tablist" style={{ margin: "16px 0" }}>
        {([["receber", "A receber"], ["recebidos", "Recebidos"], ["nova", "Nova cobrança"], ["formas", "Formas de pagamento"]] as [Aba, string][]).map(([k, l]) => <button key={k} role="tab" aria-selected={aba === k} onClick={() => setAba(k)}>{l}</button>)}
      </div>

      {aba === "receber" && (
        <section className="card" style={{ padding: 8 }}>
          <ul className="cob-lista">
            {visiveis.map((x) => {
              const venceHoje = x.vencimento.slice(0, 10) === hoje();
              return (
                <li key={x.chave} className={x.vencido ? "vencido" : ""}>
                  <span className="cob-ico">{x.origem === "agenda" ? <CalendarClock size={18} /> : <Receipt size={18} />}</span>
                  <div className="cob-info">
                    <b>{x.nome}</b>
                    <span className="small muted">{x.descricao}{x.pago > 0 ? ` · pago ${brl(x.pago)} de ${brl(x.total)}` : ""}</span>
                    <span className="row wrap" style={{ gap: 6 }}>
                      <span className={`chip ${x.vencido ? "err" : venceHoje ? "warn" : ""}`} style={{ height: 22 }}>{x.vencido ? (x.origem === "agenda" ? "Atendido, falta pagar" : `Venceu ${dataBr(x.vencimento)}`) : venceHoje ? "Vence hoje" : `${x.origem === "agenda" ? "Atendimento" : "Vence"} ${dataBr(x.vencimento)}`}</span>
                      {x.sinalPendente && <span className="chip warn" style={{ height: 22 }}>Aguardando sinal</span>}
                      {x.origem === "avulsa" && d.cobrancas?.find((c) => c.id === x.id)?.recorrente && <span className="chip" style={{ height: 22 }}><Repeat size={12} /> Mensal</span>}
                    </span>
                  </div>
                  <b className="cob-valor">{brl(x.valor)}</b>
                  {pode && (
                    <div className="cob-acoes">
                      <button className="btn btn-ghost btn-sm" onClick={() => void enviar(x)} title="Enviar pelo WhatsApp com Pix, cartão e boleto"><Send size={15} /> Cobrar</button>
                      {pixAtivo && <button className="icon-btn sm" onClick={() => setPixDe(x)} aria-label="Ver Pix" title="Pix copia e cola"><QrCode size={17} /></button>}
                      <button className="btn btn-primary btn-sm" onClick={() => setReceber(x)}><CheckCircle2 size={15} /> Recebi</button>
                      <button className="icon-btn sm" title="Excluir esta cobrança" aria-label={`Excluir cobrança de ${x.nome}`} onClick={() => { if (confirm(`Excluir a cobrança de ${x.nome} (${brl(x.valor)})? Ela sai de “A receber”.`)) s.mutate("editar", "Cobrança excluída", `${x.nome}: ${brl(x.valor)}`, (dd) => excluirAReceber(dd, x), "Cobrança excluída."); }}><Trash2 size={16} /></button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          {!visiveis.length && <Empty titulo="Nada a receber por aqui" texto="Agendamentos com valor e cobranças avulsas aparecem nesta lista até serem pagos." />}
        </section>
      )}

      {aba === "recebidos" && <Recebidos pagos={pagos} />}
      {aba === "nova" && <NovaCobranca onCriada={() => setAba("receber")} />}
      {aba === "formas" && <Formas />}

      {receber && <ReceberDialog item={receber} onClose={() => setReceber(null)} />}
      {pixDe && <PixDialog item={pixDe} onClose={() => setPixDe(null)} />}
    </>
  );
}

function Recebidos({ pagos }: { pagos: ReturnType<typeof recebidos> }) {
  const s = useStore();
  const pode = s.can("editar");
  function excluir(p: ReturnType<typeof recebidos>[number]) {
    if (!confirm(`Excluir o recebimento de ${p.nome} (${brl(p.valor)})? Ele sai de Recebidos e do total do mês.`)) return;
    const comAtendimento = p.chave.startsWith("ag:") && confirm("Era um teste? Clique em OK para apagar também o atendimento (sai da agenda e dos números da Visão geral). Cancelar mantém o atendimento.");
    s.mutate("editar", "Recebimento excluído", `${p.nome}: ${brl(p.valor)}`, (dd) => excluirRecebimento(dd, p.chave, comAtendimento), "Recebimento excluído.");
  }
  const [mes, setMes] = useState(new Date().toISOString().slice(0, 7));
  const doMes = pagos.filter((p) => p.quando.slice(0, 7) === mes);
  const porForma = new Map<string, number>();
  for (const p of doMes) porForma.set(p.forma, (porForma.get(p.forma) ?? 0) + p.valor);
  const meses = [...new Set([new Date().toISOString().slice(0, 7), ...pagos.map((p) => p.quando.slice(0, 7))])].sort().reverse().slice(0, 12);
  return (
    <section className="card">
      <div className="row between wrap" style={{ gap: 10 }}>
        <h2>Recebidos</h2>
        <select className="input" style={{ width: "auto" }} value={mes} onChange={(e) => setMes(e.target.value)}>
          {meses.map((m) => <option key={m} value={m}>{new Date(`${m}-15`).toLocaleDateString("pt-BR", { month: "long", year: "numeric" })}</option>)}
        </select>
      </div>
      <div className="row wrap" style={{ gap: 8, margin: "12px 0" }}>
        <span className="chip ok" style={{ height: "auto", padding: "6px 12px" }}>Total: {brl(doMes.reduce((t, x) => t + x.valor, 0))}</span>
        {[...porForma].map(([f, v]) => <span key={f} className="chip" style={{ height: "auto", padding: "6px 12px" }}>{ROTULO_FORMA[f] ?? f}: {brl(v)}</span>)}
      </div>
      <ul className="cob-lista">
        {doMes.map((p) => (
          <li key={p.chave}>
            <span className="cob-ico ok"><CheckCircle2 size={18} /></span>
            <div className="cob-info"><b>{p.nome}</b><span className="small muted">{p.descricao} · {ROTULO_FORMA[p.forma] ?? p.forma} · {new Date(p.quando).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</span></div>
            <b className="cob-valor">{brl(p.valor)}</b>
            {pode && <button className="icon-btn sm" title="Excluir este recebimento" aria-label={`Excluir recebimento de ${p.nome}`} onClick={() => excluir(p)}><Trash2 size={16} /></button>}
          </li>
        ))}
      </ul>
      {!doMes.length && <Empty titulo="Nenhum pagamento neste mês" texto="Quando você marcar “Recebi”, o pagamento aparece aqui." />}
    </section>
  );
}

function NovaCobranca({ onCriada }: { onCriada(): void }) {
  const s = useStore();
  const d = s.data!;
  const [clientId, setClientId] = useState("");
  const [busca, setBusca] = useState("");
  const [nome, setNome] = useState("");
  const [tel, setTel] = useState("");
  const [descricao, setDescricao] = useState("");
  const [valor, setValor] = useState("");
  const [venc, setVenc] = useState(hoje());
  const [recorrente, setRecorrente] = useState(false);
  const sugestoes = busca.length >= 2 ? d.clients.filter((c) => !c.arquivado && c.nome.toLowerCase().includes(busca.toLowerCase())).slice(0, 6) : [];
  const v = Number(valor.replace(/\./g, "").replace(",", "."));
  const ok = (clientId || nome.trim().length >= 2) && descricao.trim().length >= 2 && v > 0 && /^\d{4}-\d{2}-\d{2}$/.test(venc);
  function criar() {
    if (!ok) return;
    const cli = d.clients.find((c) => c.id === clientId);
    s.mutate("editar", "Cobrança criada", `${cli?.nome ?? nome} · ${brl(v)}`, (x) => {
      x.cobrancas = [{ id: uid("cb"), clientId: cli?.id, nome: cli?.nome ?? nome.trim(), telefone: cli?.whatsapp ?? (tel ? normalizarTelefone(tel) : undefined), descricao: descricao.trim().slice(0, 140), valor: Math.round(v * 100) / 100, vencimento: venc, status: "pendente", criadaEm: new Date().toISOString(), criadaPor: s.me?.nome, recorrente }, ...(x.cobrancas ?? [])];
    }, "Cobrança criada. Use “Cobrar” para enviar ao cliente.");
    onCriada();
  }
  return (
    <section className="card stack">
      <h2>Nova cobrança</h2>
      <p className="small muted">Para mensalidades, produtos, serviços já feitos ou qualquer valor fora da agenda. Depois é só clicar em “Cobrar” para enviar pelo WhatsApp com Pix, cartão e boleto.</p>
      <div className="grid g-2">
        <label className="field" style={{ position: "relative" }}><span>Cliente</span>
          <input className="input" value={clientId ? d.clients.find((c) => c.id === clientId)?.nome ?? "" : busca} onChange={(e) => { setClientId(""); setBusca(e.target.value); setNome(e.target.value); }} placeholder="Busque na carteira ou digite um nome" />
          {!clientId && sugestoes.length > 0 && <div className="cob-sugestoes">{sugestoes.map((c) => <button key={c.id} type="button" onClick={() => { setClientId(c.id); setBusca(""); }}>{c.nome}</button>)}</div>}
        </label>
        {!clientId && <label className="field"><span>WhatsApp (se não estiver na carteira)</span><input className="input" inputMode="tel" value={tel} onChange={(e) => setTel(e.target.value)} placeholder="(51) 99999-9999" /></label>}
        <label className="field"><span>Descrição</span><input className="input" value={descricao} onChange={(e) => setDescricao(e.target.value)} placeholder="Ex.: Mensalidade de dezembro" /></label>
        <label className="field"><span>Valor (R$)</span><input className="input" inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value.replace(/[^\d,.]/g, ""))} placeholder="0,00" /></label>
        <label className="field"><span>Vencimento</span><input className="input" type="date" value={venc} onChange={(e) => setVenc(e.target.value)} /></label>
      </div>
      <label className="check"><input type="checkbox" checked={recorrente} onChange={() => setRecorrente(!recorrente)} /> Repetir todo mês (ao receber, a próxima cobrança é criada sozinha)</label>
      <button className="btn btn-primary" style={{ width: "fit-content" }} disabled={!ok} onClick={criar}><Plus size={16} /> Criar cobrança</button>
    </section>
  );
}

function ReceberDialog({ item, onClose }: { item: ItemReceber; onClose(): void }) {
  const s = useStore();
  const [valor, setValor] = useState(item.valor.toFixed(2).replace(".", ","));
  const [forma, setForma] = useState<FormaPagamento>("pix");
  function confirmar() {
    const v = Math.round(Number(valor.replace(/\./g, "").replace(",", ".")) * 100) / 100;
    if (!(v > 0)) return;
    s.mutate("editar", "Pagamento recebido", `${item.nome} · ${brl(v)}`, (x) => {
      const agora = new Date().toISOString();
      if (item.origem === "agenda") {
        const a = x.appointments.find((y) => y.id === item.id);
        if (!a) return;
        a.pagamento ??= { recebimentos: [] };
        a.pagamento.recebimentos.push({ id: uid("pg"), valor: v, forma: forma === "boleto" || forma === "link" ? "outro" : forma, quando: agora, por: s.me?.nome, obs: forma === "boleto" ? "Boleto" : forma === "link" ? "Link de pagamento" : undefined });
      } else {
        const c = x.cobrancas?.find((y) => y.id === item.id);
        if (!c) return;
        c.status = "pago"; c.pagaEm = agora; c.forma = forma; c.valor = v;
        if (c.recorrente) {
          const [a, m, dd] = c.vencimento.split("-").map(Number);
          const prox = new Date(Date.UTC(a!, m!, Math.min(dd!, 28)));
          x.cobrancas = [{ ...c, id: uid("cb"), status: "pendente", vencimento: prox.toISOString().slice(0, 10), criadaEm: agora, pagaEm: undefined, enviadaEm: undefined, forma: undefined }, ...(x.cobrancas ?? [])];
        }
      }
    }, "Pagamento registrado.");
    onClose();
  }
  return (
    <Dialog title="Registrar pagamento" subtitle={`${item.nome} · ${item.descricao}`} onClose={onClose}
      footer={<><button className="btn btn-ghost" onClick={onClose}>Cancelar</button><button className="btn btn-primary" onClick={confirmar}>Confirmar recebimento</button></>}>
      <div className="stack">
        <label className="field"><span>Valor recebido</span><input className="input" inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value.replace(/[^\d,.]/g, ""))} /></label>
        <div className="cob-formas">
          {(["pix", "dinheiro", "cartao", "boleto", "link", "outro"] as FormaPagamento[]).map((f) => <button key={f} type="button" className={forma === f ? "sel" : ""} onClick={() => setForma(f)}>{ROTULO_FORMA[f]}</button>)}
        </div>
        {item.origem === "avulsa" && <p className="small muted">Para cobranças avulsas, o valor recebido quita a cobrança.</p>}
      </div>
    </Dialog>
  );
}

function PixDialog({ item, onClose }: { item: ItemReceber; onClose(): void }) {
  const s = useStore();
  const d = s.data!;
  const pix = d.recursos!.pix!;
  const codigo = pixCopiaECola(pix, item.valor, `${item.origem === "agenda" ? "AG" : "CB"}${item.id.replace(/\W/g, "").slice(-12)}`, d.company.nome);
  const [qr, setQr] = useState("");
  useEffect(() => { void import("qrcode").then((Q) => Q.default.toDataURL(codigo, { margin: 1, width: 240 })).then(setQr).catch(() => null); }, [codigo]);
  return (
    <Dialog title={`Pix de ${brl(item.valor)}`} subtitle={`${item.nome} · ${item.descricao}`} onClose={onClose}>
      <div className="stack" style={{ justifyItems: "center", textAlign: "center" }}>
        {qr && <img src={qr} alt="QR Code Pix" width={220} height={220} style={{ borderRadius: 12, background: "#fff", padding: 6 }} />}
        <code className="pag-codigo" style={{ width: "100%" }}>{codigo}</code>
        <button className="btn btn-ghost btn-sm" onClick={() => { void navigator.clipboard.writeText(codigo); s.toast("Código Pix copiado."); }}><Copy size={14} /> Copiar código</button>
        <p className="small muted">Mostre o QR Code para o cliente pagar na hora ou copie o código. Depois de conferir no app do banco, clique em “Recebi”.</p>
      </div>
    </Dialog>
  );
}

function Formas() {
  const s = useStore();
  const d = s.data!;
  const pode = s.can("canais");
  const pix = d.recursos?.pix;
  const [f, setF] = useState<FormasPagamento>(() => ({ aceitaDinheiro: true, aceitaCartaoPresencial: true, ...(d.formasPagamento ?? {}) }));
  const urlOk = (u?: string) => !u || /^https:\/\/[^\s]+\.[^\s]+/.test(u.trim());
  const salvar = () => s.mutate("canais", "Formas de pagamento", "atualizadas", (x) => {
    x.formasPagamento = { ...f, linkCartao: f.linkCartao?.trim() || undefined, linkBoleto: f.linkBoleto?.trim() || undefined, parcelamento: f.parcelamento?.trim() || undefined, instrucoes: f.instrucoes?.trim() || undefined };
    // A IA também passa a informar as formas de pagamento aceitas.
    const lista = [pix?.ativo && "Pix", f.linkCartao && `cartão${f.parcelamento ? ` (${f.parcelamento})` : ""} por link`, f.linkBoleto && "boleto", f.aceitaCartaoPresencial && "cartão na maquininha", f.aceitaDinheiro && "dinheiro"].filter(Boolean).join(", ");
    if (lista) x.perfilEmpresa = { ...x.perfilEmpresa, formasPagamento: x.perfilEmpresa?.formasPagamento?.trim() ? x.perfilEmpresa.formasPagamento : `Aceitamos ${lista}.` };
  }, "Formas de pagamento salvas.");
  return (
    <div className="stack">
      <section className="card recurso" style={{ animation: "none" }}>
        <div className="recurso-cabeca"><span className="recurso-ico"><QrCode size={20} /></span><div><b>Pix</b><p className="small muted">Código copia e cola com QR Code no valor exato, sem taxa. O dinheiro cai direto na sua conta.</p></div></div>
        <div className="recurso-corpo">
          {pix?.ativo ? <p className="small"><span className="chip ok">Ligado</span> Chave {pix.chave} · {pix.nome}{pix.sinalPercentual ? ` · sinal de ${pix.sinalPercentual}%` : ""}</p> : <p className="small muted">Ainda não configurado.</p>}
          <Link className="btn btn-ghost btn-sm" style={{ width: "fit-content" }} href="/configuracoes?aba=recursos">{pix?.ativo ? "Alterar Pix e sinal" : "Configurar Pix"}</Link>
        </div>
      </section>
      <section className="card recurso" style={{ animation: "none" }}>
        <div className="recurso-cabeca"><span className="recurso-ico"><CreditCard size={20} /></span><div><b>Cartão de crédito e débito (link de pagamento)</b><p className="small muted">Cole o link de pagamento da sua conta no Mercado Pago, InfinitePay, PagSeguro, Stripe, Asaas ou do seu banco. O Brave envia esse link junto com a cobrança.</p></div></div>
        <div className="recurso-corpo">
          <label className="field"><span>Link de pagamento com cartão</span><input className="input" value={f.linkCartao ?? ""} disabled={!pode} onChange={(e) => setF({ ...f, linkCartao: e.target.value })} placeholder="https://…" /></label>
          {!urlOk(f.linkCartao) && <p className="small" style={{ color: "var(--danger)" }}>Use um link completo começando com https://</p>}
          <label className="field"><span>Parcelamento (opcional)</span><input className="input" value={f.parcelamento ?? ""} disabled={!pode} onChange={(e) => setF({ ...f, parcelamento: e.target.value })} placeholder="Ex.: em até 3x sem juros" /></label>
        </div>
      </section>
      <section className="card recurso" style={{ animation: "none" }}>
        <div className="recurso-cabeca"><span className="recurso-ico"><FileText size={20} /></span><div><b>Boleto</b><p className="small muted">Gere o boleto no seu banco ou na plataforma de pagamentos e cole aqui o link (ou um link de checkout que aceite boleto).</p></div></div>
        <div className="recurso-corpo">
          <label className="field"><span>Link para pagar com boleto</span><input className="input" value={f.linkBoleto ?? ""} disabled={!pode} onChange={(e) => setF({ ...f, linkBoleto: e.target.value })} placeholder="https://…" /></label>
          {!urlOk(f.linkBoleto) && <p className="small" style={{ color: "var(--danger)" }}>Use um link completo começando com https://</p>}
        </div>
      </section>
      <section className="card recurso" style={{ animation: "none" }}>
        <div className="recurso-cabeca"><span className="recurso-ico"><Landmark size={20} /></span><div><b>No local e instruções</b><p className="small muted">O que você aceita presencialmente e o recado que vai junto da cobrança.</p></div></div>
        <div className="recurso-corpo">
          <label className="check"><input type="checkbox" checked={!!f.aceitaCartaoPresencial} disabled={!pode} onChange={() => setF({ ...f, aceitaCartaoPresencial: !f.aceitaCartaoPresencial })} /> Cartão na maquininha</label>
          <label className="check"><input type="checkbox" checked={!!f.aceitaDinheiro} disabled={!pode} onChange={() => setF({ ...f, aceitaDinheiro: !f.aceitaDinheiro })} /> Dinheiro</label>
          <label className="field"><span>Instruções na cobrança</span><input className="input" value={f.instrucoes ?? ""} disabled={!pode} onChange={(e) => setF({ ...f, instrucoes: e.target.value })} placeholder="Depois do pagamento, é só mandar o comprovante por aqui. Obrigado!" /></label>
          <label className="check"><input type="checkbox" checked={!!f.lembreteVencimento} disabled={!pode} onChange={() => setF({ ...f, lembreteVencimento: !f.lembreteVencimento })} /> Enviar lembrete automático no WhatsApp no dia do vencimento (cobranças avulsas)</label>
        </div>
      </section>
      <section className="card recurso" style={{ animation: "none" }}>
        <div className="recurso-cabeca"><span className="recurso-ico"><Link2 size={20} /></span><div><b>Confirmação automática de pagamento</b><p className="small muted">Hoje a equipe confirma o recebimento com “Recebi”. Para o Brave saber sozinho que o cliente pagou (Pix, cartão e boleto), o próximo passo é conectar uma plataforma de pagamentos (como Asaas ou Mercado Pago) — fale com a equipe Brave se quiser ativar.</p></div></div>
      </section>
      {pode && <button className="btn btn-primary" style={{ width: "fit-content" }} disabled={!urlOk(f.linkCartao) || !urlOk(f.linkBoleto)} onClick={salvar}>Salvar formas de pagamento</button>}
    </div>
  );
}
