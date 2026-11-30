"use client";
// Campanhas da Carteira: mensagem (texto + fotos, vídeos, áudios ou arquivos) enviada pelo WhatsApp conectado,
// um contato por vez, no dia/hora agendados e com intervalo entre envios (boas práticas da Meta contra bloqueios).
import { useEffect, useRef, useState } from "react";
import { useStore } from "@/lib/store";
import { preencherModelo, uid } from "@/lib/domain";
import { CHAT_BUCKET, CHAT_FILE_LIMIT } from "@/lib/chat";
import { sb } from "@/lib/supabase-browser";
import { I } from "@/components/icons";
import { Dialog, Empty } from "@/components/ui";
import { Destinatarios, type Selecao } from "./destinatarios";
import type { Campaign, ChatAttachment } from "@/lib/types";
import { Paperclip, Pause, Play, Copy, Trash2, X } from "lucide-react";

const ESTADO: Record<Campaign["estado"], [string, string]> = {
  rascunho: ["Rascunho", ""], agendada: ["Agendada", "iris"], enviando: ["Enviando", "lime"], pausada: ["Pausada", "warn"], concluida: ["Concluída", "ok"],
};
const INTERVALOS = [30, 45, 60, 90, 120, 180, 300, 600];
const tempo = (seg: number) => seg < 60 ? `${seg} s` : seg < 3600 ? `${Math.floor(seg / 60)} min${seg % 60 ? ` ${seg % 60} s` : ""}` : `${Math.floor(seg / 3600)} h ${Math.round((seg % 3600) / 60)} min`;

export function Campanhas({ preSelecionados, onConsumido }: { preSelecionados: string[] | null; onConsumido(): void }) {
  const s = useStore();
  const d = s.data!;
  const [editar, setEditar] = useState<Campaign | null>(null);
  const lista = [...(d.campanhas ?? [])].sort((a, b) => b.criadoEm.localeCompare(a.criadoEm));
  const wa = d.channels.find((c) => c.canal === "whatsapp");
  const qr = wa?.estado === "conectado" && wa.contaId === "qr";

  const nova = (ids: string[] = []): Campaign => ({
    id: uid("cp"), nome: "", mensagem: "Olá, {nome}! ", anexos: [], destinatarios: ids, agendadoPara: new Date(Date.now() + 3_600_000).toISOString(),
    intervaloSeg: 90, variarComIa: true, estado: "rascunho", enviados: [], criadoEm: new Date().toISOString(), criadoPor: s.me?.nome ?? "",
  });

  useEffect(() => {
    if (preSelecionados) { setEditar(nova(preSelecionados)); onConsumido(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preSelecionados]);

  const salvar = (c: Campaign, msg: string) => s.mutate("editar", "Campanha salva", c.nome, (dd) => {
    const l = dd.campanhas ?? [];
    dd.campanhas = l.some((x) => x.id === c.id) ? l.map((x) => (x.id === c.id ? { ...c, enviados: x.enviados, ultimoEnvio: x.ultimoEnvio } : x)) : [c, ...l];
  }, msg);
  const estado = (c: Campaign, e: Campaign["estado"], msg: string) => s.mutate("editar", "Campanha", `${c.nome} → ${e}`, (dd) => {
    const x = dd.campanhas?.find((y) => y.id === c.id); if (x) x.estado = e;
  }, msg);

  return (
    <div className="stack">
      {!qr && <p className="chip warn" style={{ height: "auto", padding: 12, borderRadius: 12 }}>Para disparar campanhas, conecte o WhatsApp por QR Code em Configurações → Canais. As campanhas ficam salvas e começam assim que ele estiver conectado.</p>}
      <div className="row between wrap">
        <p className="small muted" style={{ maxWidth: 640 }}>A IA envia para cada contato, um de cada vez, no horário agendado e com o intervalo que você escolher. Envie só para quem conhece sua empresa e autorizou contato — isso protege seu número de bloqueios.</p>
        {s.can("editar") && <button className="btn btn-primary" onClick={() => setEditar(nova())}><I.plus size={18} /> Nova campanha</button>}
      </div>

      <div className="grid camp-grid">
        {lista.map((c) => {
          const ok = c.enviados.filter((e) => e.ok).length;
          const falhas = c.enviados.length - ok;
          const totalDest = c.destinatarios.length + (c.avulsos?.length ?? 0);
          const pct = totalDest ? (c.enviados.length / totalDest) * 100 : 0;
          const resta = Math.max(0, totalDest - c.enviados.length);
          return (
            <section key={c.id} className="card camp-card">
              <div className="row between" style={{ gap: 8 }}>
                <b style={{ fontSize: 17 }}>{c.nome || "Sem nome"}</b>
                <span className={`chip ${ESTADO[c.estado][1]}`}>{ESTADO[c.estado][0]}</span>
              </div>
              <p className="small muted camp-msg">{c.mensagem}</p>
              {c.anexos.length > 0 && <p className="small row" style={{ gap: 6 }}><Paperclip size={14} /> {c.anexos.map((a) => a.nome).join(", ")}</p>}
              <div className="bar-track" style={{ height: 8 }}><span className="bar-fill" style={{ display: "block", width: `${pct}%` }} /></div>
              <div className="row between small">
                <span><b className="num">{ok}</b> enviada(s){falhas ? ` · ${falhas} sem envio` : ""} de {totalDest}</span>
                <span className="muted">{c.estado === "concluida" ? "Finalizada" : `${new Date(c.agendadoPara).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })} · a cada ${tempo(c.intervaloSeg)}`}</span>
              </div>
              {resta > 0 && c.estado !== "rascunho" && c.estado !== "concluida" && <p className="small muted">Tempo estimado restante: {tempo(resta * c.intervaloSeg)}</p>}
              {s.can("editar") && (
                <div className="row wrap" style={{ gap: 6 }}>
                  {(c.estado === "rascunho" || c.estado === "pausada" || c.estado === "agendada") && <button className="btn btn-ghost btn-sm" onClick={() => setEditar(c)}><I.edit size={15} /> Editar</button>}
                  {c.estado === "rascunho" && <button className="btn btn-primary btn-sm" disabled={!totalDest || !c.mensagem.trim()} onClick={() => estado(c, "agendada", "Campanha agendada.")}><Play size={15} /> Agendar</button>}
                  {(c.estado === "agendada" || c.estado === "enviando") && <button className="btn btn-ghost btn-sm" onClick={() => estado(c, "pausada", "Campanha pausada.")}><Pause size={15} /> Pausar</button>}
                  {c.estado === "pausada" && <button className="btn btn-primary btn-sm" onClick={() => estado(c, "agendada", "Campanha retomada.")}><Play size={15} /> Retomar</button>}
                  <button className="btn btn-ghost btn-sm" onClick={() => setEditar({ ...nova(c.destinatarios), avulsos: c.avulsos, nome: `${c.nome} (cópia)`, mensagem: c.mensagem, anexos: c.anexos, intervaloSeg: c.intervaloSeg, variarComIa: c.variarComIa })}><Copy size={15} /> Duplicar</button>
                  {(c.estado === "rascunho" || c.estado === "concluida" || c.estado === "pausada") && <button className="btn btn-ghost btn-sm" onClick={() => { if (confirm(`Excluir a campanha “${c.nome}”? O histórico de envios dela será removido.`)) s.mutate("editar", "Campanha excluída", c.nome, (dd) => { dd.campanhas = (dd.campanhas ?? []).filter((x) => x.id !== c.id); }, "Campanha excluída."); }}><Trash2 size={15} /></button>}
                </div>
              )}
            </section>
          );
        })}
      </div>
      {!lista.length && <section className="card"><Empty titulo="Nenhuma campanha ainda" texto="Crie uma promoção ou campanha de reativação para os clientes da carteira." /></section>}

      {editar && <EditorCampanha inicial={editar} onClose={() => setEditar(null)} onSave={(c, agendar) => { salvar({ ...c, estado: agendar ? "agendada" : c.estado === "rascunho" ? "rascunho" : c.estado }, agendar ? "Campanha agendada. A IA começa a enviar no horário marcado." : "Campanha salva."); setEditar(null); }} />}
    </div>
  );
}

function EditorCampanha({ inicial, onClose, onSave }: { inicial: Campaign; onClose(): void; onSave(c: Campaign, agendar: boolean): void }) {
  const s = useStore();
  const d = s.data!;
  const [c, setC] = useState<Campaign>(inicial);
  const [selecao, setSelecao] = useState<Selecao>({ ids: inicial.destinatarios, avulsos: inicial.avulsos ?? [] });
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const alvoClientes = d.clients.filter((x) => selecao.ids.includes(x.id) && x.whatsapp);
  const total = alvoClientes.length + selecao.avulsos.length;
  const primeiro = alvoClientes[0]?.nome ?? selecao.avulsos[0]?.nome;
  const local = c.agendadoPara ? new Date(new Date(c.agendadoPara).getTime() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 16) : "";
  const exemplo = preencherModelo(c.mensagem, { nome: primeiro?.split(" ")[0] ?? "Maria", empresa: d.company.nome });

  async function anexar(files: FileList | null) {
    if (!files?.length) return;
    setErro(""); setEnviando(true);
    try {
      const novos: ChatAttachment[] = [];
      for (const f of [...files].slice(0, 5 - c.anexos.length)) {
        if (f.size > CHAT_FILE_LIMIT) throw new Error(`${f.name}: o limite é 50 MB por arquivo.`);
        const caminho = `${d.company.id}/campanhas/${c.id}/${crypto.randomUUID()}/${f.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
        if (s.remote) {
          const { error } = await sb().storage.from(CHAT_BUCKET).upload(caminho, f, { contentType: f.type || "application/octet-stream" });
          if (error) throw new Error(`Não foi possível enviar ${f.name}. Tente de novo.`);
        }
        novos.push({ caminho, nome: f.name, tipo: f.type || "application/octet-stream", tamanho: f.size });
      }
      setC({ ...c, anexos: [...c.anexos, ...novos] });
    } catch (e) { setErro((e as Error).message); }
    finally { setEnviando(false); }
  }

  function concluir(agendar: boolean) {
    if (!c.nome.trim()) return setErro("Dê um nome para a campanha.");
    if (!c.mensagem.trim() && !c.anexos.length) return setErro("Escreva a mensagem ou anexe um arquivo.");
    if (agendar && !total) return setErro("Escolha ao menos um contato para receber.");
    if (agendar && new Date(c.agendadoPara).getTime() < Date.now() - 60_000 && !confirm("O horário escolhido já passou. Começar a enviar agora?")) return;
    onSave({ ...c, nome: c.nome.trim(), destinatarios: alvoClientes.map((x) => x.id), avulsos: selecao.avulsos }, agendar);
  }

  return (
    <Dialog wide title={inicial.nome ? "Editar campanha" : "Nova campanha"} subtitle="Texto, fotos, vídeos, áudios ou arquivos — enviados um contato por vez pelo seu WhatsApp conectado." onClose={onClose}>
      <div className="camp-editor">
        <div className="stack">
          <label className="field"><span>Nome da campanha (só a equipe vê)</span><input className="input" value={c.nome} maxLength={80} placeholder="Ex.: Promoção de dezembro" onChange={(e) => setC({ ...c, nome: e.target.value })} /></label>
          <label className="field"><span>Mensagem · use {"{nome}"} para o primeiro nome</span><textarea className="input" rows={6} maxLength={3000} value={c.mensagem} onChange={(e) => setC({ ...c, mensagem: e.target.value })} placeholder="Olá, {nome}! Temos uma condição especial para você esta semana…" /></label>
          <div className="stack" style={{ gap: 6 }}>
            <div className="row wrap" style={{ gap: 6 }}>
              {c.anexos.map((a) => <span key={a.caminho} className="chip iris">{a.nome}<button className="icon-btn sm" style={{ width: 22, height: 22 }} aria-label={`Remover ${a.nome}`} onClick={() => setC({ ...c, anexos: c.anexos.filter((x) => x.caminho !== a.caminho) })}><X size={12} /></button></span>)}
            </div>
            <input ref={fileRef} type="file" multiple className="sr-only" accept="image/*,video/*,audio/*,application/pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip,.txt" onChange={(e) => { void anexar(e.target.files); e.target.value = ""; }} />
            <button type="button" className="btn btn-ghost btn-sm" style={{ width: "fit-content" }} disabled={enviando || c.anexos.length >= 5} onClick={() => fileRef.current?.click()}><Paperclip size={15} /> {enviando ? "Enviando arquivo…" : "Anexar foto, vídeo, áudio ou arquivo"}</button>
            <span className="small muted">Até 5 arquivos de 50 MB. O primeiro leva a mensagem como legenda.</span>
          </div>

          <div className="field"><span>Quem recebe</span><Destinatarios valor={selecao} onChange={setSelecao} /></div>
        </div>

        <div className="stack">
          <div className="grid g-2" style={{ gap: 10 }}>
            <label className="field"><span>Começar em</span><input className="input" type="datetime-local" value={local} onChange={(e) => e.target.value && setC({ ...c, agendadoPara: new Date(e.target.value).toISOString() })} /></label>
            <label className="field"><span>Intervalo entre mensagens</span><select className="input" value={c.intervaloSeg} onChange={(e) => setC({ ...c, intervaloSeg: Number(e.target.value) })}>{INTERVALOS.map((x) => <option key={x} value={x}>{tempo(x)}{x === 90 ? " (recomendado)" : x < 60 ? " (arriscado)" : ""}</option>)}</select></label>
          </div>
          <label className="check"><input type="checkbox" checked={c.variarComIa} onChange={(e) => setC({ ...c, variarComIa: e.target.checked })} /> A IA varia levemente o texto de cada envio (mensagens idênticas em massa chamam atenção do WhatsApp)</label>
          <div className="camp-preview">
            <small className="muted">Prévia para {primeiro ?? "um cliente"}</small>
            <div className="bubble out" style={{ maxWidth: "100%" }}>{c.anexos.length > 0 && <span className="small row" style={{ gap: 6 }}><Paperclip size={14} /> {c.anexos[0]!.nome}</span>}<span>{exemplo}</span></div>
          </div>
          <div className="kpi-mini"><span className="small muted">Destinatários</span><b>{total}</b><span className="small muted">Duração estimada: {tempo(total * c.intervaloSeg)}</span></div>
          {erro && <p className="chip err" role="alert" style={{ height: "auto", padding: 10 }}>{erro}</p>}
        </div>
      </div>
      <div className="dialog-foot">
        <button className="btn btn-ghost" onClick={onClose}>Cancelar</button>
        <button className="btn btn-ghost" disabled={enviando} onClick={() => concluir(false)}>Salvar rascunho</button>
        <button className="btn btn-primary" disabled={enviando} onClick={() => concluir(true)}><I.send size={16} /> Agendar envio</button>
      </div>
    </Dialog>
  );
}
