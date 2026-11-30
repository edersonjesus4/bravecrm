"use client";
// Página pública de agendamento: o cliente escolhe serviço, dia e horário livre — sem precisar de conta.
import { use, useEffect, useMemo, useState } from "react";

interface Servico { id: string; nome: string; preco: number; duracaoMin: number }
interface Info { empresa: { nome: string; segmento: string; endereco?: string; referencia?: string; horarios?: string; instagram?: string; mensagem?: string }; servicos: Servico[]; diasAFrente: number; folgas: number[]; sinal: number; mascote?: "m" | "f" }

const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const dur = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? String(m % 60).padStart(2, "0") : ""}` : `${m} min`);
const SEM = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

export default function AgendarOnline({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const [info, setInfo] = useState<Info | null>(null);
  const [erroCarga, setErroCarga] = useState("");
  const [servico, setServico] = useState<Servico | null>(null);
  const [dia, setDia] = useState<string>("");
  const [horarios, setHorarios] = useState<{ iso: string; hora: string }[] | null>(null);
  const [hora, setHora] = useState<{ iso: string; hora: string } | null>(null);
  const [f, setF] = useState({ nome: "", whatsapp: "", obs: "", site: "" });
  const [aceite, setAceite] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");
  const [feito, setFeito] = useState<{ quando: string; servico: string; sinal: number; pix?: string } | null>(null);
  const [qr, setQr] = useState("");
  const [recarga, setRecarga] = useState(0);

  useEffect(() => {
    fetch(`/api/agendar/${encodeURIComponent(slug)}`).then(async (r) => { if (!r.ok) throw new Error(); setInfo(await r.json()); }).catch(() => setErroCarga("Este link de agendamento não está disponível no momento."));
  }, [slug]);

  const dias = useMemo(() => {
    if (!info) return [];
    const out: { iso: string; rotulo: string; sem: string; folga: boolean }[] = [];
    for (let i = 0; i <= Math.min(60, info.diasAFrente); i++) {
      const x = new Date(); x.setDate(x.getDate() + i);
      out.push({ iso: x.toLocaleDateString("sv-SE"), rotulo: `${String(x.getDate()).padStart(2, "0")}/${String(x.getMonth() + 1).padStart(2, "0")}`, sem: i === 0 ? "hoje" : i === 1 ? "amanhã" : SEM[x.getDay()]!, folga: info.folgas.includes(x.getDay()) });
    }
    return out;
  }, [info]);

  useEffect(() => {
    if (!servico || !dia) return;
    setHorarios(null); setHora(null);
    fetch(`/api/agendar/${encodeURIComponent(slug)}?data=${dia}&servico=${servico.id}`).then((r) => r.json()).then((j) => setHorarios(j.horarios ?? [])).catch(() => setHorarios([]));
  }, [servico, dia, slug, recarga]);

  useEffect(() => { if (feito?.pix) void import("qrcode").then((Q) => Q.default.toDataURL(feito.pix!, { margin: 1, width: 220 })).then(setQr).catch(() => null); }, [feito]);

  async function confirmar(e: React.FormEvent) {
    e.preventDefault(); setErro("");
    if (!servico || !hora) return;
    if (f.nome.trim().length < 3) return setErro("Digite seu nome.");
    if (f.whatsapp.replace(/\D/g, "").length < 10) return setErro("Digite seu WhatsApp com DDD.");
    if (!aceite) return setErro("Confirme que aceita receber a confirmação pelo WhatsApp.");
    setEnviando(true);
    try {
      const r = await fetch(`/api/agendar/${encodeURIComponent(slug)}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ servico: servico.id, inicio: hora.iso, nome: f.nome, whatsapp: f.whatsapp, obs: f.obs || undefined, aceite: true, site: f.site || undefined }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { setErro(j.error ?? "Não foi possível agendar."); if (r.status === 409) { setHora(null); setRecarga((x) => x + 1); } }
      else setFeito(j);
    } catch { setErro("Sem conexão. Tente de novo."); }
    setEnviando(false);
  }

  const pasta = info?.mascote === "f" ? "/brand/mascote-f" : "/brand/mascote";
  if (erroCarga) return <main className="ag-pub"><div className="ag-card ag-centro"><img src="/brand/mascote/sentado.png" alt="" className="ag-mascote" /><h1>Ops!</h1><p>{erroCarga}</p></div></main>;
  if (!info) return <main className="ag-pub"><div className="ag-card ag-centro"><img src="/brand/simbolo-lima.svg" alt="Carregando" style={{ width: 48, animation: "pulse 1.4s infinite" }} /></div></main>;

  if (feito) return (
    <main className="ag-pub">
      <div className="ag-card ag-centro">
        <img src={`${pasta}/pulando.png`} alt="" className="ag-mascote" />
        <h1>Agendado!</h1>
        <p><b>{feito.servico}</b><br />{feito.quando}</p>
        <p className="ag-muted">Você vai receber a confirmação no WhatsApp. {info.empresa.endereco ? `Endereço: ${info.empresa.endereco}.` : ""}</p>
        {feito.pix && (
          <div className="ag-pix">
            <b>Para garantir seu horário, pague o sinal de {brl(feito.sinal)} pelo Pix:</b>
            {qr && <img src={qr} alt="QR Code Pix" width={200} height={200} />}
            <code>{feito.pix}</code>
            <button type="button" className="ag-btn" onClick={() => void navigator.clipboard.writeText(feito.pix!)}>Copiar código Pix</button>
            <p className="ag-muted">Depois, envie o comprovante pelo WhatsApp.</p>
          </div>
        )}
      </div>
      <p className="ag-rodape">Agendamento feito com Brave CRM</p>
    </main>
  );

  return (
    <main className="ag-pub">
      <header className="ag-topo">
        <img src={`${pasta}/acenando.png`} alt="" className="ag-mascote-sm" />
        <div><h1>{info.empresa.nome}</h1><p className="ag-muted">{info.empresa.mensagem || "Escolha o serviço, o dia e o horário. É rapidinho!"}</p>
          {(info.empresa.endereco || info.empresa.horarios) && <p className="ag-muted ag-mini">{[info.empresa.endereco, info.empresa.horarios].filter(Boolean).join(" · ")}</p>}
        </div>
      </header>

      <section className="ag-card">
        <h2><span>1</span> Serviço</h2>
        <div className="ag-servicos">
          {info.servicos.map((s) => (
            <button key={s.id} type="button" className={`ag-opcao${servico?.id === s.id ? " sel" : ""}`} onClick={() => { setServico(s); setHora(null); }}>
              <b>{s.nome}</b><span>{dur(s.duracaoMin)}{s.preco ? ` · ${brl(s.preco)}` : ""}</span>
            </button>
          ))}
          {!info.servicos.length && <p className="ag-muted">Nenhum serviço disponível para agendamento online.</p>}
        </div>
      </section>

      {servico && (
        <section className="ag-card">
          <h2><span>2</span> Dia</h2>
          <div className="ag-dias">
            {dias.map((x) => (
              <button key={x.iso} type="button" disabled={x.folga} className={`ag-dia${dia === x.iso ? " sel" : ""}`} onClick={() => setDia(x.iso)}>
                <small>{x.sem}</small><b>{x.rotulo}</b>
              </button>
            ))}
          </div>
        </section>
      )}

      {servico && dia && (
        <section className="ag-card">
          <h2><span>3</span> Horário</h2>
          {horarios === null ? <p className="ag-muted">Buscando horários livres…</p>
            : horarios.length ? <div className="ag-horas">{horarios.map((h) => <button key={h.iso} type="button" className={`ag-hora${hora?.iso === h.iso ? " sel" : ""}`} onClick={() => setHora(h)}>{h.hora}</button>)}</div>
            : <p className="ag-muted">Sem horários livres neste dia. Escolha outro dia.</p>}
        </section>
      )}

      {hora && servico && (
        <form className="ag-card" onSubmit={confirmar} noValidate>
          <h2><span>4</span> Seus dados</h2>
          <label className="ag-campo"><span>Seu nome</span><input value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} autoComplete="name" /></label>
          <label className="ag-campo"><span>WhatsApp (com DDD)</span><input value={f.whatsapp} onChange={(e) => setF({ ...f, whatsapp: e.target.value })} inputMode="tel" autoComplete="tel" placeholder="(51) 99999-9999" /></label>
          <label className="ag-campo"><span>Observação (opcional)</span><input value={f.obs} onChange={(e) => setF({ ...f, obs: e.target.value })} maxLength={300} /></label>
          <input className="ag-armadilha" tabIndex={-1} autoComplete="off" aria-hidden="true" value={f.site} onChange={(e) => setF({ ...f, site: e.target.value })} />
          <label className="ag-check"><input type="checkbox" checked={aceite} onChange={(e) => setAceite(e.target.checked)} /> Aceito receber a confirmação e lembretes deste agendamento pelo WhatsApp.</label>
          <div className="ag-resumo"><b>{servico.nome}</b><span>{new Date(hora.iso).toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long" })} às {hora.hora}</span>{info.sinal > 0 && servico.preco > 0 && <span>Sinal para garantir o horário: {brl(Math.max(1, Math.round((servico.preco * info.sinal) / 100)))} (Pix)</span>}</div>
          {erro && <p className="ag-erro" role="alert">{erro}</p>}
          <button className="ag-btn" disabled={enviando}>{enviando ? "Agendando…" : "Confirmar agendamento"}</button>
          <p className="ag-muted ag-mini">Seus dados são usados só para este atendimento. <a href="/privacidade" target="_blank" rel="noreferrer">Privacidade</a></p>
        </form>
      )}
      <p className="ag-rodape">Agendamento feito com Brave CRM</p>
    </main>
  );
}
