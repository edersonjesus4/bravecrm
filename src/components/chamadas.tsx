"use client";
// Chamadas do WhatsApp: tela de "chamada recebida" (como no celular) e botões para ligar por áudio ou vídeo.
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Phone, PhoneOff, Video, MessageCircle, Smartphone } from "lucide-react";
import { useStore } from "@/lib/store";
import { acaoChamada, tocandoAgora, useChamadas, useMonitorChamadas } from "@/lib/chamadas";
import { conversationClient, chatFileUrl } from "@/lib/chat";
import { telefoneTexto } from "@/lib/domain";
import { Avatar, Dialog } from "./ui";

/** Toque suave gerado no navegador (sem arquivo de áudio). Só toca se o navegador permitir. */
function useToque(ativo: boolean) {
  useEffect(() => {
    if (!ativo) return;
    let ctx: AudioContext | null = null;
    try { ctx = new AudioContext(); } catch { return; }
    const tocar = () => {
      if (!ctx || ctx.state === "closed") return;
      [0, 0.25].forEach((atraso) => {
        const o = ctx!.createOscillator(), g = ctx!.createGain();
        o.frequency.value = 880; o.type = "sine";
        g.gain.setValueAtTime(0.0001, ctx!.currentTime + atraso);
        g.gain.exponentialRampToValueAtTime(0.15, ctx!.currentTime + atraso + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, ctx!.currentTime + atraso + 0.2);
        o.connect(g).connect(ctx!.destination); o.start(ctx!.currentTime + atraso); o.stop(ctx!.currentTime + atraso + 0.22);
      });
    };
    tocar();
    const t = setInterval(tocar, 2000);
    return () => { clearInterval(t); void ctx?.close(); };
  }, [ativo]);
}

/** Fica no layout: consulta as chamadas e mostra a tela quando alguém liga no WhatsApp conectado por QR Code. */
export function ChamadaRecebida() {
  const s = useStore();
  const d = s.data!;
  const usaQr = d.channels.some((c) => c.canal === "whatsapp" && c.contaId === "qr" && c.estado === "conectado");
  useMonitorChamadas(s.remote ? d.company.id : undefined, usaQr);
  const chamadas = useChamadas();
  const [, tic] = useState(0);
  useEffect(() => { const t = setInterval(() => tic((x) => x + 1), 5000); return () => clearInterval(t); }, []);
  const atual = tocandoAgora(chamadas);
  useToque(Boolean(atual));
  const anterior = useRef<string | null>(null);
  useEffect(() => {
    // Aviso do sistema operacional quando a aba está em segundo plano.
    if (!atual || anterior.current === atual.callId) return;
    anterior.current = atual.callId;
    if (document.hidden && "Notification" in window && Notification.permission === "granted") {
      try { new Notification(`Chamada de ${atual.video ? "vídeo" : "voz"} no WhatsApp`, { body: atual.nome || telefoneTexto(atual.de) }); } catch { /* ignora */ }
    }
  }, [atual]);
  if (!atual || typeof document === "undefined") return null;
  const conv = d.conversations.find((c) => c.canal === "whatsapp" && c.identificador === atual.de);
  const cliente = conv ? conversationClient(d.clients, conv) : undefined;
  const nome = cliente?.nome ?? conv?.nomeExibicao ?? atual.nome ?? telefoneTexto(atual.de);
  return createPortal(
    <div className="chamada-overlay" role="alertdialog" aria-modal="true" aria-label={`Chamada de ${nome}`}>
      <div className="chamada-card">
        <span className="eyebrow">{atual.video ? "Chamada de vídeo" : "Chamada de voz"} · WhatsApp</span>
        <div className="chamada-avatar"><Avatar nome={nome} foto={conv?.fotoPath ? chatFileUrl(conv.fotoPath) : undefined} size="lg" /></div>
        <b className="chamada-nome">{nome}</b>
        <span className="small chamada-sub">{telefoneTexto(atual.de)} · tocando…</span>
        <p className="small chamada-dica"><Smartphone size={14} /> Para conversar, atenda no celular (ou no WhatsApp do computador) conectado ao Brave.</p>
        <div className="chamada-botoes">
          <button className="chamada-btn recusar" onClick={() => void acaoChamada(d.company.id, atual.callId, "recusar")} aria-label="Recusar chamada"><PhoneOff size={26} /><span>Recusar</span></button>
          {conv && <Link className="chamada-btn conversa" href={`/chat?c=${conv.id}`} onClick={() => void acaoChamada(d.company.id, atual.callId, "vista")} aria-label="Abrir conversa"><MessageCircle size={24} /><span>Conversa</span></Link>}
          <button className="chamada-btn atender" onClick={() => void acaoChamada(d.company.id, atual.callId, "vista")} aria-label="Vou atender no celular">{atual.video ? <Video size={26} /> : <Phone size={26} />}<span>Atender no celular</span></button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** Botões de chamada de áudio e vídeo para contatos do WhatsApp. */
export function BotoesChamada({ telefone, nome }: { telefone?: string | null; nome: string }) {
  const [tipo, setTipo] = useState<"audio" | "video" | null>(null);
  const num = (telefone ?? "").replace(/\D/g, "");
  if (!num || num.length < 10) return null;
  const celular = typeof navigator !== "undefined" && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  return (
    <>
      <button className="icon-btn sm" onClick={() => setTipo("audio")} aria-label={`Ligar para ${nome} (áudio)`} title="Chamada de áudio"><Phone size={18} /></button>
      <button className="icon-btn sm" onClick={() => setTipo("video")} aria-label={`Chamada de vídeo com ${nome}`} title="Chamada de vídeo"><Video size={18} /></button>
      {tipo && (
        <Dialog title={tipo === "video" ? "Chamada de vídeo" : "Chamada de áudio"} subtitle={`${nome} · ${telefoneTexto(num)}`} onClose={() => setTipo(null)}>
          <p className="small" style={{ marginBottom: 14 }}>
            A ligação sai pelo seu WhatsApp, com o mesmo número conectado ao Brave. Vamos abrir a conversa desse contato no WhatsApp: toque no ícone de {tipo === "video" ? "câmera" : "telefone"} lá em cima para ligar.
          </p>
          <div className="stack" style={{ gap: 8 }}>
            <a className="btn btn-primary" href={celular ? `https://wa.me/${num}` : `whatsapp://send?phone=${num}`} onClick={() => setTipo(null)}>
              {tipo === "video" ? <Video size={18} /> : <Phone size={18} />} Abrir no WhatsApp{celular ? "" : " do computador"}
            </a>
            {!celular && <a className="btn btn-ghost" href={`https://web.whatsapp.com/send?phone=${num}`} target="_blank" rel="noreferrer" onClick={() => setTipo(null)}>Abrir no WhatsApp Web</a>}
            {tipo === "audio" && <a className="btn btn-ghost" href={`tel:+${num}`} onClick={() => setTipo(null)}><Phone size={18} /> Ligação comum (operadora)</a>}
          </div>
          <p className="small muted" style={{ marginTop: 12 }}>O WhatsApp não permite que sistemas externos façam a ligação sozinhos; por isso ela é feita no app do WhatsApp (celular ou computador).</p>
        </Dialog>
      )}
    </>
  );
}
