"use client";
// Pagamento do agendamento: sinal, recebimentos, saldo e Pix copia e cola (com QR Code) para enviar ao cliente.
import { useEffect, useState } from "react";
import { Copy, QrCode, Send, Wallet } from "lucide-react";
import { useStore } from "@/lib/store";
import { brl, uid } from "@/lib/domain";
import { conversationClient } from "@/lib/chat";
import { pixCopiaECola } from "@/lib/pix";
import { ROTULO_SITUACAO, recebido, saldo, sinalSugerido, situacaoPagamento, totalAgendamento } from "@/lib/pagamentos";
import type { Pagamento } from "@/lib/types";

export function PagamentoAgendamento({ apptId }: { apptId: string }) {
  const s = useStore();
  const d = s.data!;
  const a = d.appointments.find((x) => x.id === apptId);
  const pix = d.recursos?.pix;
  const pode = s.can("editar");
  const [valor, setValor] = useState("");
  const [forma, setForma] = useState<Pagamento["recebimentos"][number]["forma"]>("pix");
  const [qr, setQr] = useState("");
  const [mostrarPix, setMostrarPix] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const total = a ? totalAgendamento(a) : 0;
  const falta = a ? saldo(a) : 0;
  const sinal = a?.pagamento?.sinal ?? 0;
  const pagoAte = a ? recebido(a) : 0;
  const cobrarValor = sinal && pagoAte < sinal ? sinal - pagoAte : falta;
  const codigo = pix?.ativo && pix.chave && a && cobrarValor > 0 ? pixCopiaECola(pix, cobrarValor, `AG${a.id.replace(/\W/g, "").slice(-12)}`, d.company.nome) : "";

  useEffect(() => {
    if (!mostrarPix || !codigo) return;
    void import("qrcode").then((Q) => Q.default.toDataURL(codigo, { margin: 1, width: 220 })).then(setQr).catch(() => null);
  }, [mostrarPix, codigo]);

  if (!a) return null;
  const [rotulo, cls] = ROTULO_SITUACAO[situacaoPagamento(a)];
  const cliente = d.clients.find((c) => c.id === a.clientId);
  const conv = d.conversations.filter((c) => conversationClient(d.clients, c)?.id === a.clientId).sort((x, y) => y.atualizadoEm.localeCompare(x.atualizadoEm))[0];

  const salvarPagamento = (fn: (p: Pagamento) => void, acao: string, ok: string) =>
    s.mutate("editar", acao, `${cliente?.nome ?? ""}`, (x) => {
      const ap = x.appointments.find((y) => y.id === a.id);
      if (!ap) return;
      ap.pagamento ??= { recebimentos: [] };
      fn(ap.pagamento);
    }, ok);

  function registrar() {
    const v = Number(valor.replace(/\./g, "").replace(",", "."));
    if (!Number.isFinite(v) || v <= 0) return;
    salvarPagamento((p) => { p.recebimentos.push({ id: uid("pg"), valor: Math.round(v * 100) / 100, forma, quando: new Date().toISOString(), por: s.me?.nome }); }, "Pagamento registrado", `Recebimento de ${brl(v)} registrado.`);
    setValor("");
  }

  async function enviarPix() {
    if (!conv || !codigo) return;
    setEnviando(true);
    const primeiro = (cliente?.nome ?? "").split(" ")[0];
    const texto = `${primeiro ? `Oi, ${primeiro}! ` : ""}Segue o Pix${sinal && pagoAte < sinal ? " do sinal para garantir seu horário" : ""}: ${brl(cobrarValor)}.\n\nCopie o código abaixo e cole no app do seu banco (Pix › Copia e cola):\n\n${codigo}\n\nDepois é só mandar o comprovante por aqui. 😊`;
    const ok = await s.sendToChannel(conv.id, texto);
    if (ok) salvarPagamento((p) => { p.pixEnviadoEm = new Date().toISOString(); }, "Pix enviado", "Pix enviado ao cliente.");
    setEnviando(false);
  }

  return (
    <section className="pag-box">
      <div className="row between wrap" style={{ gap: 8 }}>
        <b className="row" style={{ gap: 8 }}><Wallet size={18} /> Pagamento</b>
        <span className={`chip ${cls}`}>{rotulo}</span>
      </div>
      <div className="pag-numeros">
        <span><small className="muted">Total</small><b>{brl(total)}</b></span>
        {sinal > 0 && <span><small className="muted">Sinal</small><b>{brl(sinal)}</b></span>}
        <span><small className="muted">Recebido</small><b>{brl(pagoAte)}</b></span>
        <span><small className="muted">Falta</small><b>{brl(falta)}</b></span>
      </div>

      {pode && (
        <div className="row wrap" style={{ gap: 8, alignItems: "end" }}>
          {!sinal && sinalSugerido(d, a) > 0 && <button className="btn btn-ghost btn-sm" onClick={() => salvarPagamento((p) => { p.sinal = sinalSugerido(d, a); }, "Sinal definido", "Sinal definido.")}>Pedir sinal de {brl(sinalSugerido(d, a))}</button>}
          {sinal > 0 && pagoAte === 0 && <button className="link-btn small" onClick={() => salvarPagamento((p) => { p.sinal = undefined; }, "Sinal removido", "Sinal removido.")}>Remover sinal</button>}
        </div>
      )}

      {pix?.ativo && cobrarValor > 0 && (
        <div className="stack" style={{ gap: 8 }}>
          <div className="row wrap" style={{ gap: 8 }}>
            <button className="btn btn-ghost btn-sm" onClick={() => setMostrarPix(!mostrarPix)}><QrCode size={16} /> {mostrarPix ? "Ocultar Pix" : `Pix de ${brl(cobrarValor)}`}</button>
            {conv && pode && <button className="btn btn-primary btn-sm" disabled={enviando} onClick={enviarPix}><Send size={16} /> {enviando ? "Enviando…" : "Enviar Pix ao cliente"}</button>}
          </div>
          {mostrarPix && (
            <div className="pag-pix">
              {qr && <img src={qr} alt="QR Code Pix" width={160} height={160} />}
              <div className="stack" style={{ gap: 6, minWidth: 0 }}>
                <code className="pag-codigo">{codigo}</code>
                <button className="btn btn-ghost btn-sm" style={{ width: "fit-content" }} onClick={() => { void navigator.clipboard.writeText(codigo); s.toast("Código Pix copiado."); }}><Copy size={14} /> Copiar código</button>
                <p className="small muted">Quando o cliente pagar, confira no app do banco e registre abaixo.</p>
              </div>
            </div>
          )}
          {a.pagamento?.pixEnviadoEm && <p className="small muted">Pix enviado em {new Date(a.pagamento.pixEnviadoEm).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}.</p>}
        </div>
      )}
      {!pix?.ativo && pode && <p className="small muted">Ative a cobrança por Pix em Configurações › Recursos para gerar o código copia e cola.</p>}

      {(a.pagamento?.recebimentos ?? []).length > 0 && (
        <ul className="pag-lista">
          {a.pagamento!.recebimentos.map((r) => (
            <li key={r.id}>
              <span>{brl(r.valor)} · {{ pix: "Pix", dinheiro: "Dinheiro", cartao: "Cartão", outro: "Outro" }[r.forma]}</span>
              <span className="small muted">{new Date(r.quando).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}{r.por ? ` · ${r.por}` : ""}</span>
              {pode && <button className="link-btn small" onClick={() => confirm("Remover este recebimento?") && salvarPagamento((p) => { p.recebimentos = p.recebimentos.filter((x) => x.id !== r.id); }, "Recebimento removido", "Recebimento removido.")}>Remover</button>}
            </li>
          ))}
        </ul>
      )}

      {pode && falta > 0 && (
        <div className="row wrap" style={{ gap: 8, alignItems: "end" }}>
          <label className="field" style={{ width: 130 }}><span>Valor recebido</span><input className="input" inputMode="decimal" placeholder={cobrarValor.toFixed(2).replace(".", ",")} value={valor} onChange={(e) => setValor(e.target.value.replace(/[^\d,.]/g, ""))} /></label>
          <label className="field" style={{ width: 140 }}><span>Forma</span>
            <select className="input" value={forma} onChange={(e) => setForma(e.target.value as typeof forma)}>
              <option value="pix">Pix</option><option value="dinheiro">Dinheiro</option><option value="cartao">Cartão</option><option value="outro">Outro</option>
            </select>
          </label>
          <button className="btn btn-ghost btn-sm" onClick={() => { if (!valor) setValor(cobrarValor.toFixed(2).replace(".", ",")); else registrar(); }}>{valor ? "Registrar" : `Recebi ${brl(cobrarValor)}`}</button>
        </div>
      )}
    </section>
  );
}
