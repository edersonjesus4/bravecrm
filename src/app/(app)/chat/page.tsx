"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { brl, contatoNovo, hora, idade, possiveisDuplicados, telefoneTexto, ultimoAtendimentoDe } from "@/lib/domain";
import { oportunidadeDe, useStore } from "@/lib/store";
import { CANAL_INFO, CanalBadge, I } from "@/components/icons";
import { useOverlay } from "@/components/overlays";
import { Avatar, Empty } from "@/components/ui";
import type { Canal, Conversation } from "@/lib/types";
import { Paperclip, Smile, PanelRight, X, Search, Mic, Square } from "lucide-react";
import { CHAT_BUCKET, CHAT_FILE_LIMIT, chatFileUrl, conversationClient } from "@/lib/chat";
import { sb } from "@/lib/supabase-browser";
import { AttachmentView } from "@/components/chat-attachment";
import { horarioTexto } from "@/lib/agenda-rules";
import { Indisponibilidade } from "./indisponibilidade";
import { TempChip } from "@/components/ui";
import { BotoesChamada } from "@/components/chamadas";

type Aba = "todas" | Canal | "indisponivel";
const STATUS: Record<Conversation["status"], [string, string]> = {
  aberta: ["Nova", "iris"], aguardando: ["Aguardando resposta", "warn"], humano: ["Com atendente", "ok"], ia: ["IA atendendo", "lime"], encerrada: ["Encerrada", ""],
};

interface Sug { resposta: string; transferir: boolean; motivo?: string; simulado: boolean; modelo: string }

export default function Chat() {
  const s = useStore();
  const d = s.data!;
  const [aba, setAba] = useState<Aba>("todas");
  const [sel, setSel] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [showClient, setShowClient] = useState(false);
  const convs = d.conversations.filter((c) => (aba === "todas" || aba === "indisponivel" || c.canal === aba) && `${conversationClient(d.clients, c)?.nome ?? c.nomeExibicao} ${c.identificador}`.toLowerCase().includes(query.toLowerCase())).sort((a, b) => b.atualizadoEm.localeCompare(a.atualizadoEm));
  const conv = d.conversations.find((c) => c.id === sel) ?? null;
  // Link vindo do cartão do contato (/chat?c=<conversa>).
  useEffect(() => { const c = new URLSearchParams(location.search).get("c"); if (c) setSel(c); }, []);
  const count = (a: Aba) => a === "indisponivel" ? 0 : d.conversations.filter((c) => (a === "todas" || c.canal === a) && c.naoLidas > 0).length;
  // Novas mensagens dos canais chegam pelo servidor: atualiza a bandeja a cada 5 s.
  useEffect(() => {
    if (!s.remote) return;
    const t = setInterval(() => { if (!document.hidden) void s.refresh(); }, 2500);
    return () => clearInterval(t);
  }, [s]);

  return (
    <div className="chat-workspace">
      <div className="page-head chat-title">
        <div><h1>Conversas</h1></div>
        {!s.remote && <div className="row wrap">
          <span className="small muted">Simular mensagem:</span>
          {(Object.keys(CANAL_INFO) as Canal[]).map((c) => (
            <button key={c} className="icon-btn sm" onClick={() => s.simulateIncoming(c)} aria-label={`Simular mensagem recebida no ${CANAL_INFO[c].nome}`} disabled={!s.can("editar")}><CanalBadge canal={c} size={24} /></button>
          ))}
        </div>}
      </div>

      <div className="tabs" role="tablist" aria-label="Canais">
        {(["todas", "whatsapp", "instagram", "facebook", "tiktok"] as const).map((a) => (
          <button key={a} role="tab" aria-selected={aba === a} onClick={() => setAba(a)}>
            {a !== "todas" && <CanalBadge canal={a} size={18} />} {a === "todas" ? "Todas" : CANAL_INFO[a].nome}
            {count(a) > 0 && <span className="unread">{count(a)}</span>}
          </button>
        ))}
        <button role="tab" aria-selected={aba === "indisponivel"} onClick={() => setAba("indisponivel")}><I.clock size={18} /> Indisponibilidade</button>
      </div>

      {aba === "indisponivel" ? <Indisponibilidade /> : <div className={`chat${conv ? " has-open" : ""}${showClient ? " with-client" : ""}`}>
        <section className="card conv-pane" aria-label="Lista de conversas">
          <label className="chat-search"><Search size={18} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar conversa" aria-label="Buscar conversa" /></label>
          <div className="conv-list">
            {convs.map((c) => {
              const last = d.messages.filter((m) => m.conversationId === c.id).at(-1);
              const cliente = conversationClient(d.clients, c);
              const resp = d.members.find((m) => m.id === c.responsavelId);
              return (
                <button key={c.id} className="conv" aria-current={sel === c.id} onClick={() => { setSel(c.id); if (c.naoLidas) s.updateConversation(c.id, { naoLidas: 0 }); }}>
                  <span className="ch"><Avatar nome={cliente?.nome ?? c.nomeExibicao} foto={c.fotoPath ? chatFileUrl(c.fotoPath) : undefined} /><CanalBadge canal={c.canal} /></span>
                  <span style={{ minWidth: 0 }}>
                    <b style={{ display: "block", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{cliente?.nome ?? c.nomeExibicao}</b>
                    <span className="small muted" style={{ display: "block", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{last?.autor === "ia" ? "IA: " : ""}{last?.texto}</span>
                    <span className="row" style={{ gap: 6, marginTop: 6 }}><span className={`chip ${STATUS[c.status][1]}`} style={{ height: 22 }}>{STATUS[c.status][0]}</span>{contatoNovo(d, { client: cliente, conversationId: c.id }) && <span className="chip ct-novo" style={{ height: 22 }}>Novo</span>}<TempChip t={cliente?.temperatura} />{resp && <span className="small muted">{resp.nome.split(" ")[0]}</span>}</span>
                  </span>
                  <span style={{ display: "grid", justifyItems: "end", gap: 6 }}>
                    <span className="small muted num">{hora(c.atualizadoEm)}</span>
                    {c.naoLidas > 0 && <span className="unread" aria-label={`${c.naoLidas} não lidas`}>{c.naoLidas}</span>}
                  </span>
                </button>
              );
            })}
            {!convs.length && <Empty titulo="Nenhuma conversa neste canal" texto="Até o canal estar conectado, use as anotações manuais na ficha." />}
          </div>
        </section>

        {conv ? <Thread key={conv.id} conv={conv} onBack={() => setSel(null)} onToggleClient={() => setShowClient(!showClient)} /> : (
          <section className="card thread-pane" style={{ display: "grid", placeItems: "center" }}><Empty titulo="Selecione uma conversa" /></section>
        )}
        {conv && showClient && <div className="client-drawer"><button className="icon-btn client-drawer-close" onClick={() => setShowClient(false)} aria-label="Fechar ficha"><X size={20} /></button><ClientPane conv={conv} /></div>}
      </div>}
    </div>
  );
}

function Thread({ conv, onBack, onToggleClient }: { conv: Conversation; onBack(): void; onToggleClient(): void }) {
  const s = useStore();
  const d = s.data!;
  const [texto, setTexto] = useState("");
  const [sug, setSug] = useState<Sug | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState("");
  const fim = useRef<HTMLDivElement>(null);
  const msgs = useMemo(() => d.messages.filter((m) => m.conversationId === conv.id), [d.messages, conv.id]);
  const cliente = conversationClient(d.clients, conv);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const attachmentRequest = useRef<{ file: File; requestId: string; path: string; texto: string; uploaded: boolean } | null>(null);
  const [emojis, setEmojis] = useState(false);
  const [recording, setRecording] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const micStream = useRef<MediaStream | null>(null);
  const messageInput = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (!file) { setPreview(""); return; }
    const url = URL.createObjectURL(file); setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  useEffect(() => () => { if (recorder.current?.state === "recording") recorder.current.stop(); micStream.current?.getTracks().forEach((track) => track.stop()); }, []);
  useEffect(() => {
    const input = messageInput.current;
    if (input) { input.style.height = "auto"; input.style.height = `${Math.min(input.scrollHeight + 2, 140)}px`; input.style.overflowY = input.scrollHeight > 138 ? "auto" : "hidden"; }
  }, [texto]);
  const canalCfg = d.channels.find((c) => c.canal === conv.canal);
  const pode = s.can("editar");

  useEffect(() => { fim.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [msgs.length]);

  const [enviando, setEnviando] = useState(false);

  async function sugerir(): Promise<Sug | null> {
    setCarregando(true); setErro("");
    try {
      const res = await fetch("/api/ia/sugerir", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(s.remote ? { companyId: d.company.id, conversationId: conv.id } : {
          empresa: d.company.nome, canal: conv.canal, modelo: d.aiModel,
          comportamento: { ...d.aiBehavior, apresentacao: d.aiBehavior.apresentacao.replace("{empresa}", d.company.nome) },
          conhecimento: d.knowledge.filter((k) => k.aprovado).map((k) => ({ pergunta: k.pergunta, resposta: k.resposta })),
          // Após "Reiniciar memória", a IA só considera mensagens posteriores.
          mensagens: msgs.filter((m) => !d.aiMemoryResetAt || m.criadoEm > d.aiMemoryResetAt).map((m) => ({ autor: m.autor, texto: m.texto })),
        }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error ?? "Falha na IA.");
      setSug(j);
      return j;
    } catch (e) {
      setErro((e as Error).message);
      return null;
    } finally { setCarregando(false); }
  }

  // Modo automático: junta mensagens picadas (espera configurável) e responde como assistente virtual.
  const ultima = msgs.at(-1);
  useEffect(() => {
    // Em produção quem responde sozinho é o servidor (webhook). Aqui só na demonstração.
    if (s.remote || !conv.iaAutomatica || ultima?.autor !== "cliente" || !pode) return;
    const espera = Math.min(d.aiBehavior.esperaAgruparSeg, 3) * 1000; // demo: no máximo 3 s
    const t = setTimeout(async () => {
      const r = await sugerir();
      if (!r) return;
      s.sendMessage(conv.id, r.resposta, "ia");
      if (r.transferir) s.updateConversation(conv.id, { iaAutomatica: false, status: "aguardando" });
      else s.updateConversation(conv.id, { status: "ia" });
      setSug(null);
    }, espera);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ultima?.id, conv.iaAutomatica]);

  async function enviar(e?: React.FormEvent) {
    e?.preventDefault();
    if ((!texto.trim() && !file) || enviando) return;
    setEnviando(true);
    setErro("");
    try {
      if (file) {
        if (!s.remote || conv.canal !== "whatsapp" || !conectado) throw new Error("Conecte o WhatsApp para enviar anexos.");
        if (attachmentRequest.current?.file !== file || attachmentRequest.current.texto !== texto.trim()) {
          const requestId = crypto.randomUUID();
          attachmentRequest.current = { file, requestId, path: `${d.company.id}/${conv.id}/${requestId}/${file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`, texto: texto.trim(), uploaded: false };
        }
        const request = attachmentRequest.current;
        const { requestId, path } = request;
        if (!request.uploaded) {
          const { error } = await sb().storage.from(CHAT_BUCKET).upload(path, file, { contentType: file.type || "application/octet-stream" });
          if (error) throw new Error("Não foi possível enviar o arquivo. Tente novamente.");
          request.uploaded = true;
        }
        const response = await fetch("/api/canais/enviar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ companyId: d.company.id, conversationId: conv.id, texto: texto.trim(), requestId, anexo: { caminho: path, nome: file.name, tipo: file.type || "application/octet-stream", tamanho: file.size } }) });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Falha ao enviar o anexo.");
        attachmentRequest.current = null; setFile(null); setTexto(""); setSug(null); await s.refresh();
      } else if (await s.sendToChannel(conv.id, texto.trim())) { setTexto(""); setSug(null); }
    } catch (error) { setErro((error as Error).message); }
    finally { setEnviando(false); }
  }

  function selectFile(selected?: File) {
    if (!selected) return;
    if (selected.size > CHAT_FILE_LIMIT) { setErro("O limite é de 50 MB por arquivo."); return; }
    setFile(selected); setErro("");
  }

  async function recordAudio() {
    if (recorder.current?.state === "recording") { recorder.current.stop(); return; }
    try {
      if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) throw new Error("Este navegador não oferece gravação de áudio. Use o botão de anexar.");
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStream.current = stream;
      const chunks: Blob[] = [];
      const media = new MediaRecorder(stream);
      recorder.current = media;
      media.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
      media.onstop = () => {
        selectFile(new File(chunks, `audio-${Date.now()}.${media.mimeType.includes("mp4") ? "m4a" : "webm"}`, { type: media.mimeType }));
        stream.getTracks().forEach((track) => track.stop()); setRecording(false);
      };
      media.start(); setRecording(true); setErro("");
    } catch (error) { setErro((error as Error).message); }
  }

  const iaLigada = conv.iaAutomatica;
  const conectado = canalCfg?.estado === "conectado";
  function alternarIa() {
    s.updateConversation(conv.id, iaLigada
      ? { iaAutomatica: false, status: "humano", responsavelId: conv.responsavelId ?? s.me!.id }
      : { iaAutomatica: true, status: "ia" });
  }

  return (
    <section className="card thread-pane" aria-label={`Conversa com ${cliente?.nome ?? conv.nomeExibicao}`}>
      <div className="thread-header">
        <div className="row">
          <button className="icon-btn sm list-only" onClick={onBack} aria-label="Voltar para a lista"><I.back size={18} /></button>
          <Avatar nome={cliente?.nome ?? conv.nomeExibicao} foto={conv.fotoPath ? chatFileUrl(conv.fotoPath) : undefined} />
          <div className="thread-contact"><b>{cliente?.nome ?? conv.nomeExibicao}</b><span className="small muted">{telefoneTexto(conv.identificador)} · {iaLigada ? "IA atendendo" : "Atendimento da equipe"}</span></div>
        </div>
        <div className="row wrap" style={{ gap: 6, justifyContent: "flex-end" }}>
          {(conv.canal === "whatsapp" || cliente?.whatsapp) && <BotoesChamada telefone={cliente?.whatsapp || (conv.canal === "whatsapp" && !conv.identificador.startsWith("lid:") ? conv.identificador : "")} nome={cliente?.nome ?? conv.nomeExibicao} />}
          <select className="input" style={{ minHeight: 34, width: "auto", fontSize: 13, padding: "4px 8px" }} value={conv.responsavelId ?? ""} disabled={!pode} onChange={(e) => s.updateConversation(conv.id, { responsavelId: e.target.value || undefined })} aria-label="Responsável pela conversa">
            <option value="">Sem responsável</option>
            {d.members.filter((m) => m.cargo !== "Somente leitura").map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
          </select>
          <button type="button" role="switch" aria-checked={iaLigada} disabled={!pode} onClick={alternarIa}
            className={`ia-switch${iaLigada ? " on" : ""}`} title={iaLigada ? "A IA responde sozinha nesta conversa. Clique para desligar." : "Você está atendendo. Clique para a IA voltar a responder."}>
            <span className="knob" aria-hidden="true" /><I.sparkle size={14} /> IA {iaLigada ? "ligada" : "desligada"}
          </button>
          <button className="btn btn-ghost btn-sm" disabled={!pode} onClick={() => s.updateConversation(conv.id, { status: conv.status === "encerrada" ? "ia" : "encerrada", iaAutomatica: conv.status === "encerrada" })}>{conv.status === "encerrada" ? "Reabrir" : "Encerrar"}</button>
          <button className="icon-btn sm" onClick={onToggleClient} aria-label="Mostrar ou ocultar ficha do contato" title="Ficha do contato"><PanelRight size={20} /></button>
        </div>
      </div>

      <div className="thread" aria-live="polite">
        {msgs.map((m) => m.acao?.tipo === "agendar" ? (
          <div key={m.id} className={`agenda-sug ${m.acao.estado}`} role="group" aria-label="Pedido de horário (visível só para a equipe)">
            <span className="agenda-sug-ico"><I.cal size={18} /></span>
            <div className="agenda-sug-txt">
              <small>Só a equipe vê · {hora(m.criadoEm)}</small>
              <b>{m.acao.estado === "agendado" ? "Agendado" : m.acao.estado === "dispensado" ? "Pedido dispensado" : "Cliente pediu"}: {horarioTexto(m.acao.inicio, d.company.fuso)}</b>
              {m.acao.estado === "pendente" && <span className="small muted">{m.texto}</span>}
            </div>
            {m.acao.estado === "pendente" && pode && (
              <div className="row" style={{ gap: 6 }}>
                <button className="btn btn-primary btn-sm" onClick={() => { if (s.agendarSugestao(m.id) === "conflito" && confirm("Esse horário já tem alguém marcado ou está fora do expediente. Agendar mesmo assim?")) s.agendarSugestao(m.id, true); }}><I.check size={16} /> Agendar este dia e hora</button>
                <button className="btn btn-ghost btn-sm" onClick={() => s.dispensarSugestao(m.id)}>Dispensar</button>
              </div>
            )}
          </div>
        ) : (
          <div key={m.id} className={`bubble ${m.autor === "cliente" ? "in" : m.autor === "ia" ? "ia" : m.autor === "sistema" ? "sys" : "out"}`}>
            {m.anexo && <AttachmentView attachment={m.anexo} />}
            {m.texto && <span>{m.texto}</span>}
            {m.autor !== "sistema" && <small>{m.autor === "ia" ? "Assistente virtual · " : m.autor === "humano" ? `${m.autorNome ?? "Equipe"} · ` : ""}{hora(m.criadoEm)}</small>}
          </div>
        ))}
        <div ref={fim} />
      </div>

      <div className="composer">
        {sug && (
          <div className="suggest" role="status">
            <div className="row between" style={{ marginBottom: 6 }}>
              <b className="small row" style={{ gap: 6 }}><I.sparkle size={14} /> Sugestão da IA {sug.simulado ? "(simulada — sem chave NVIDIA)" : `· ${sug.modelo}`}</b>
              {sug.transferir && <span className="chip warn">Recomenda pessoa: {sug.motivo ?? "revisão"}</span>}
            </div>
            <p>{sug.resposta}</p>
            <div className="row" style={{ marginTop: 8 }}>
              <button className="btn btn-primary btn-sm" onClick={() => { setTexto(sug.resposta); setSug(null); }}>Usar e revisar</button>
              <button className="btn btn-ghost btn-sm" onClick={() => setSug(null)}>Descartar</button>
            </div>
          </div>
        )}
        {erro && <p className="chip err" role="alert" style={{ height: "auto", padding: 8 }}>{erro}</p>}
        {file && <div className="chat-selected-file">{preview && (file.type.startsWith("image/") && file.type !== "image/svg+xml" ? <img src={preview} alt="Prévia do anexo" /> : file.type.startsWith("video/") ? <video src={preview} controls preload="metadata" /> : file.type.startsWith("audio/") ? <audio src={preview} controls /> : null)}<div className="chat-file-preview"><Paperclip size={18} /><span><b>{file.name}</b><small>{(file.size / 1024 / 1024).toFixed(1)} MB · pronto para enviar</small></span><button className="icon-btn sm" disabled={enviando} onClick={() => setFile(null)} aria-label="Remover anexo"><X size={18} /></button></div></div>}
        {texto.startsWith("/") && !texto.includes(" ") && (() => {
          const busca = texto.slice(1).toLowerCase();
          const opcoes = [
            ...(d.respostasRapidas ?? []).map((q) => ({ id: q.id, rotulo: `/${q.atalho}`, texto: q.texto })),
            ...d.templates.map((t) => ({ id: t.id, rotulo: t.titulo, texto: t.texto })),
          ].filter((o) => !busca || o.rotulo.toLowerCase().includes(busca) || o.texto.toLowerCase().includes(busca)).slice(0, 8);
          const primeiro = (cliente?.nome ?? conv.nomeExibicao ?? "").split(" ")[0] ?? "";
          return (
            <div className="respostas-rapidas" role="listbox" aria-label="Respostas rápidas">
              {opcoes.map((o) => (
                <button key={o.id} type="button" role="option" aria-selected={false} onClick={() => { setTexto(o.texto.replaceAll("{nome}", primeiro).replaceAll("{empresa}", d.company.nome).replaceAll("{servico}", "").replace(/ {2,}/g, " ")); messageInput.current?.focus(); }}>
                  <b>{o.rotulo}</b><span className="small muted">{o.texto}</span>
                </button>
              ))}
              {!opcoes.length && <p className="small muted" style={{ padding: 10 }}>Nenhuma resposta rápida. Crie em Configurações › Recursos.</p>}
            </div>
          );
        })()}
        {emojis && <div className="emoji-picker" aria-label="Emojis">{["😀","😊","😍","🥰","😅","😂","😉","🤗","🤔","🙏","👍","👏","🙌","❤️","💜","💚","✨","🎉","✅","📅","📍","💬","🌷","🔥","👋","🤝","💰","💳","⭐","🎁"].map((emoji) => <button key={emoji} type="button" onClick={() => { setTexto((current) => current + emoji); messageInput.current?.focus(); }} aria-label={`Inserir ${emoji}`}>{emoji}</button>)}</div>}
        <form onSubmit={enviar} className="chat-compose-row" onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); selectFile(event.dataTransfer.files[0]); }}>
          <input ref={fileInput} type="file" className="sr-only" tabIndex={-1} onChange={(event) => { selectFile(event.target.files?.[0]); event.target.value = ""; }} />
          <button type="button" className="icon-btn" disabled={!pode || enviando || conv.canal !== "whatsapp"} onClick={() => fileInput.current?.click()} aria-label="Anexar foto, vídeo, áudio ou arquivo"><Paperclip size={22} /></button>
          <button type="button" className="icon-btn" disabled={!pode} onClick={() => setEmojis(!emojis)} aria-label="Escolher emoji" aria-expanded={emojis}><Smile size={22} /></button>
          <label className="sr-only" htmlFor="msg">Mensagem</label>
          <textarea ref={messageInput} id="msg" className="input" rows={1} value={texto} disabled={!pode || enviando} placeholder={recording ? "Gravando áudio… toque no quadrado para terminar" : pode ? "Digite uma mensagem" : "Somente leitura"}
            onPaste={(event) => { const pasted = event.clipboardData.files[0]; if (pasted) { event.preventDefault(); selectFile(pasted); } }}
            onChange={(e) => setTexto(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); enviar(); } }} />
          <button type="button" className="icon-btn" onClick={sugerir} disabled={carregando || !pode} aria-label="Pedir sugestão à IA">{carregando ? <span style={{ animation: "pulse 1s infinite" }}><I.sparkle size={18} /></span> : <I.sparkle size={18} />}</button>
          {!texto.trim() && !file && <button type="button" className={`icon-btn${recording ? " recording" : ""}`} disabled={!pode || conv.canal !== "whatsapp"} onClick={recordAudio} aria-label={recording ? "Terminar gravação" : "Gravar áudio"}>{recording ? <Square size={20} /> : <Mic size={22} />}</button>}
          <button className="btn btn-primary chat-send" disabled={(!texto.trim() && !file) || !pode || enviando || recording} aria-label="Enviar">{enviando ? "…" : <I.send size={20} />}</button>
        </form>
        {!conectado && <p className="small muted">Conecte o {CANAL_INFO[conv.canal].nome} em Configurações → Canais para enviar mensagens.</p>}
      </div>
    </section>
  );
}

function ClientPane({ conv }: { conv: Conversation }) {
  const s = useStore();
  const { open } = useOverlay();
  const d = s.data!;
  const c = conversationClient(d.clients, conv);
  const tel = conv.canal === "whatsapp" ? conv.identificador : undefined;
  const candidatos = c ? [] : possiveisDuplicados(d.clients, { whatsapp: tel, identificador: conv.identificador });

  if (c) {
    const op = oportunidadeDe(d, c.id);
    const etapa = d.stages.find((x) => x.id === op?.stageId);
    const hist = d.timeline.filter((t) => t.clientId === c.id).slice(0, 4);
    return (
      <aside className="card client-pane" style={{ padding: 20, overflowY: "auto" }} aria-label="Ficha do contato">
        <div className="row"><Avatar nome={c.nome} size="lg" /><div><b style={{ fontSize: 17 }}>{c.nome}</b><br /><span className="small muted">{idade(c.nascimento) !== null ? `${idade(c.nascimento)} anos · ` : ""}{telefoneTexto(c.whatsapp)}</span></div></div>
        <dl className="kv" style={{ marginTop: 18, gridTemplateColumns: "90px 1fr" }}>
          <dt>Etapa</dt><dd>{etapa?.nome ?? "Carteira"}</dd>
          <dt>Lead</dt><dd>{c.temperatura ? <TempChip t={c.temperatura} /> : <span className="muted">Ainda sem leitura</span>}</dd>
          <dt>Valor</dt><dd><b>{op ? brl(op.valor) : "—"}</b></dd>
          {op?.interesseIa && <><dt>Interesse</dt><dd>{op.interesseIa.servico}{op.interesseIa.valor ? ` · ${brl(op.interesseIa.valor)}` : ""}</dd></>}
          <dt>Atendido</dt><dd>{ultimoAtendimentoDe(c) ? new Date(ultimoAtendimentoDe(c)!).toLocaleDateString("pt-BR") : "Ainda não"}</dd>
        </dl>
        <h3 style={{ margin: "18px 0 10px" }}>Histórico</h3>
        <ul className="timeline" style={{ padding: 0, margin: 0 }}>{hist.map((t) => <li key={t.id}>{t.texto}</li>)}{!hist.length && <li>Sem eventos.</li>}</ul>
        <div className="stack" style={{ marginTop: 16 }}>
          <button className="btn btn-dark" onClick={() => open({ t: "ficha", id: c.id })}><I.edit size={16} /> Abrir e editar ficha</button>
          {s.can("editar") && <button className="btn btn-ghost" onClick={() => open({ t: "agendar", clientId: c.id })}><I.cal size={16} /> Agendar</button>}
        </div>
      </aside>
    );
  }

  const vincular = (id: string) => s.updateConversation(conv.id, { clientId: id });
  const identidade = { canal: conv.canal, identificador: conv.identificador };
  const nomeSugerido = conv.nomeExibicao.startsWith("+") || conv.nomeExibicao.startsWith("@") ? "" : conv.nomeExibicao;
  return (
    <aside className="card client-pane" style={{ padding: 20, overflowY: "auto" }} aria-label="Contato novo">
      <span className="chip iris">Contato sem ficha</span>
      <p className="muted small" style={{ marginTop: 12 }}>Antes de criar um cadastro, confira se esta pessoa já é cliente.</p>
      {candidatos.length > 0 && (
        <div className="stack" style={{ marginTop: 14 }}>
          <b className="small">Possível ficha existente</b>
          {candidatos.map((x) => (
            <div key={x.id} className="row between" style={{ padding: 10, borderRadius: 12, background: "var(--hover)" }}>
              <span>{x.nome}<br /><span className="small muted">{telefoneTexto(x.whatsapp)}</span></span>
              <button className="btn btn-primary btn-sm" disabled={!s.can("editar")} onClick={() => vincular(x.id)}>Vincular</button>
            </div>
          ))}
        </div>
      )}
      {s.can("editar") && (
        <div className="stack" style={{ marginTop: 18 }}>
          <button className="btn btn-dark" onClick={() => open({ t: "novo", destino: "funil", preset: { nome: nomeSugerido, whatsapp: tel ? telefoneTexto(tel) : "", identidade }, onCreated: (nc) => vincular(nc.id) })}><I.funnel size={16} /> Cadastrar como lead do Funil</button>
          <button className="btn btn-ghost" onClick={() => open({ t: "novo", destino: "carteira", preset: { nome: nomeSugerido, whatsapp: tel ? telefoneTexto(tel) : "", identidade }, onCreated: (nc) => vincular(nc.id) })}><I.wallet size={16} /> Cadastrar como cliente da Carteira</button>
          <BuscarVincular onPick={vincular} />
        </div>
      )}
    </aside>
  );
}

function BuscarVincular({ onPick }: { onPick(id: string): void }) {
  const d = useStore().data!;
  const [q, setQ] = useState("");
  const lista = q.length >= 2 ? d.clients.filter((c) => c.nome.toLowerCase().includes(q.toLowerCase())).slice(0, 5) : [];
  return (
    <div className="stack" style={{ gap: 6 }}>
      <label className="field"><span>Vincular a ficha existente</span><input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar pelo nome" /></label>
      {lista.map((c) => <button key={c.id} className="btn btn-ghost btn-sm" style={{ justifyContent: "flex-start" }} onClick={() => onPick(c.id)}>{c.nome}</button>)}
    </div>
  );
}
