"use client";
// Configuração do resumo diário no WhatsApp: liga/desliga, horário, quem recebe, prévia e envio de teste.
import Link from "next/link";
import { useState } from "react";
import { useStore } from "@/lib/store";
import { CARGOS_GESTAO, normalizarTelefone, telefoneTexto } from "@/lib/domain";
import { destinosResumo } from "@/lib/resumo-diario";

export function ResumoDiarioConfig() {
  const s = useStore();
  const d = s.data!;
  const pode = s.can("canais");
  const cfg = d.resumoDiario ?? { ativo: true };
  const ativo = cfg.ativo !== false;
  const hora = cfg.hora ?? 8;
  const [extra, setExtra] = useState("");
  const [previa, setPrevia] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const wa = d.channels.find((c) => c.canal === "whatsapp");
  const waQr = wa?.estado === "conectado" && wa.contaId === "qr";
  const { destinos, semNumero } = destinosResumo(d);
  const conectado = (wa?.rotulo ?? "").replace(/\D/g, "");

  const salvar = (patch: Partial<NonNullable<typeof d.resumoDiario>>, txt: string) =>
    s.mutate("canais", "Resumo diário", txt, (x) => { x.resumoDiario = { ativo: true, ...x.resumoDiario, ...patch }; }, "Resumo diário atualizado.");

  const escolhidos = cfg.destinatarios?.length ? cfg.destinatarios : d.members.filter((m) => CARGOS_GESTAO.includes(m.cargo)).map((m) => m.id);
  function alternarPessoa(id: string) {
    const novo = escolhidos.includes(id) ? escolhidos.filter((x) => x !== id) : [...escolhidos, id];
    salvar({ destinatarios: novo }, `Destinatários: ${novo.length}`);
  }

  async function chamar(acao: "previa" | "enviar") {
    setOcupado(true); setMsg(null);
    try {
      const r = await fetch("/api/resumo", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ companyId: d.company.id, acao }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) setMsg({ ok: false, t: j.error ?? "Não foi possível." });
      else if (acao === "previa") setPrevia(j.texto);
      else setMsg({ ok: true, t: `Resumo enviado para ${j.enviados} pessoa(s). Chega no WhatsApp em alguns segundos.` });
    } catch { setMsg({ ok: false, t: "Sem conexão." }); }
    setOcupado(false);
  }

  return (
    <div className="stack">
      <div><h2>Resumo diário no WhatsApp</h2>
        <p className="muted small" style={{ marginTop: 6 }}>Todo dia, no horário escolhido, o Brave manda um resumo pelo WhatsApp conectado: alertas das Notificações, agenda do dia, clientes com problema, clientes novos, desistências, retornos, conversas esperando resposta e as dúvidas que a IA não conseguiu responder.</p>
      </div>

      {!waQr && <p className="chip warn" style={{ height: "auto", padding: 12, borderRadius: 12 }}>O resumo sai pelo WhatsApp conectado por QR Code. Conecte em <Link href="/configuracoes?aba=canais">Configurações › Canais</Link> para ele funcionar.</p>}

      <div className="card" style={{ animation: "none" }}>
        <label className="check"><input type="checkbox" checked={ativo} disabled={!pode} onChange={() => salvar({ ativo: !ativo }, ativo ? "desligado" : "ligado")} /> <b>Enviar o resumo todos os dias</b></label>
        <label className="field" style={{ marginTop: 12, maxWidth: 220 }}><span>Horário do envio</span>
          <select className="input" value={hora} disabled={!pode || !ativo} onChange={(e) => salvar({ hora: Number(e.target.value) }, `Horário: ${e.target.value}h`)}>
            {Array.from({ length: 15 }, (_, i) => i + 6).map((h) => <option key={h} value={h}>{String(h).padStart(2, "0")}:00</option>)}
          </select>
        </label>
        {cfg.ultimoEnvio && <p className="small muted" style={{ marginTop: 8 }}>Último envio automático: {cfg.ultimoEnvio.split("-").reverse().join("/")}</p>}
      </div>

      <div className="card" style={{ animation: "none" }}>
        <b>Quem recebe</b>
        <div className="list" style={{ marginTop: 10 }}>
          {d.members.filter((m) => m.cargo !== "Somente leitura").map((m) => {
            const tel = m.whatsapp ? normalizarTelefone(m.whatsapp) : "";
            const valido = /^55\d{10,11}$/.test(tel);
            const mesmo = valido && conectado && tel === conectado;
            return (
              <label key={m.id} className="list-row" style={{ gridTemplateColumns: "auto 1fr auto", cursor: "pointer" }}>
                <input type="checkbox" checked={escolhidos.includes(m.id)} disabled={!pode} onChange={() => alternarPessoa(m.id)} />
                <div><b>{m.nome}</b> <span className="small muted">· {m.cargo}</span><br />
                  <span className={`small ${valido ? "muted" : ""}`} style={valido ? undefined : { color: "var(--danger)" }}>
                    {!m.whatsapp ? "Sem WhatsApp no perfil — não recebe." : !valido ? `Número inválido (${m.whatsapp}) — confira o DDD em Meu perfil.` : telefoneTexto(tel)}
                  </span>
                  {mesmo && <><br /><span className="small" style={{ color: "var(--warn)" }}>É o mesmo número conectado ao Brave: a mensagem cai em “Mensagem para você”, sem notificação. Prefira outro número.</span></>}
                </div>
                {m.id === s.me?.id && <Link className="link-btn small" href="/usuario">Editar meu número</Link>}
              </label>
            );
          })}
        </div>
        <div className="row wrap" style={{ gap: 8, marginTop: 12, alignItems: "end" }}>
          <label className="field" style={{ flex: 1, minWidth: 200 }}><span>Número extra (opcional)</span><input className="input" inputMode="tel" placeholder="(11) 91234-5678" value={extra} onChange={(e) => setExtra(e.target.value)} disabled={!pode} /></label>
          <button className="btn btn-ghost btn-sm" disabled={!pode || !/^55\d{10,11}$/.test(normalizarTelefone(extra))} onClick={() => { salvar({ extras: [...new Set([...(cfg.extras ?? []), normalizarTelefone(extra)])] }, "Número extra"); setExtra(""); }}>Adicionar</button>
        </div>
        {(cfg.extras ?? []).map((x) => (
          <div key={x} className="row between small" style={{ marginTop: 6 }}><span>{telefoneTexto(x)}</span>{pode && <button className="link-btn small" onClick={() => salvar({ extras: (cfg.extras ?? []).filter((y) => y !== x) }, "Número removido")}>Remover</button>}</div>
        ))}
        <p className="small muted" style={{ marginTop: 10 }}>{destinos.length ? `${destinos.length} número(s) vão receber.` : "Ninguém vai receber ainda."}{semNumero.length ? ` Sem número válido: ${semNumero.join(", ")}.` : ""}</p>
      </div>

      <div className="row wrap" style={{ gap: 8 }}>
        <button className="btn btn-ghost" disabled={ocupado} onClick={() => chamar("previa")}>Ver como fica hoje</button>
        <button className="btn btn-primary" disabled={ocupado || !pode || !waQr || !destinos.length} onClick={() => chamar("enviar")}>{ocupado ? "Enviando…" : "Enviar um teste agora"}</button>
      </div>
      {msg && <p className={`chip ${msg.ok ? "ok" : "err"}`} role="status" style={{ height: "auto", padding: 12, borderRadius: 12 }}>{msg.t}</p>}
      {previa && <pre className="card small" style={{ whiteSpace: "pre-wrap", fontFamily: "inherit", animation: "none" }}>{previa}</pre>}
    </div>
  );
}
