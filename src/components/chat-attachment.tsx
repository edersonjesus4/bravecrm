"use client";
import type { ChatAttachment } from "@/lib/types";
import { chatFileUrl } from "@/lib/chat";
import { Download, FileText } from "lucide-react";

export function AttachmentView({ attachment }: { attachment: ChatAttachment }) {
  const url = chatFileUrl(attachment.caminho);
  const type = attachment.tipo;
  return <div className="chat-attachment">
    {type.startsWith("image/") && type !== "image/svg+xml" ? <a href={url} target="_blank" rel="noreferrer"><img src={url} alt={attachment.nome} loading="lazy" /></a>
      : type.startsWith("video/") ? <video controls preload="metadata" src={url} />
        : type.startsWith("audio/") ? <audio controls preload="metadata" src={url} />
          : <a className="chat-document" href={url} target="_blank" rel="noreferrer"><FileText size={28} /><span>{attachment.nome}<small>{(attachment.tamanho / 1024 / 1024).toFixed(1)} MB</small></span><Download size={18} /></a>}
    {attachment.estado === "pendente" && <small>Enviando…</small>}
    {attachment.estado === "erro" && <small role="alert">Falha ao enviar. Tente anexar novamente.</small>}
  </div>;
}
