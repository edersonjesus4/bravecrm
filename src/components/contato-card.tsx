"use client";
// Cartão do contato (Funil, Carteira e Agenda): nome, valor, origem, etiquetas e ações rápidas.
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { brl, contatoNovo, diasParadoNoFunil, diasSemAtendimento, linkWhatsApp, marcoParado, telefoneTexto } from "@/lib/domain";
import { useStore } from "@/lib/store";
import { conversationClient } from "@/lib/chat";
import { useOverlay } from "./overlays";
import { Avatar } from "./ui";
import { CANAL_INFO, WhatsAppLogo } from "./icons";
import type { Client, Opportunity } from "@/lib/types";
import { BotaoCobrar } from "./cobrar";
import { AlertTriangle, Bot, CalendarPlus, CheckCircle2, Flame, Hourglass, MessageSquare, MoreVertical, Plus, Snowflake, X } from "lucide-react";

function desde(iso?: string | null) {
  if (!iso) return "";
  const min = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  if (min < 60) return `${min || 1}min`;
  if (min < 1440) return `${Math.floor(min / 60)}h`;
  return `${Math.floor(min / 1440)}d`;
}

export function ContatoCard({ client: c, op, onPerder, onGanhar, remover, className = "", ...rest }: { client: Client; op?: Opportunity; onPerder?(): void; /** Marca como ganho (etapa concluída). */ onGanhar?(): void;/** Remove só deste local (funil, carteira, agenda…). */ remover?: { rotulo: string; confirmar: string; acao(): void } } &Omit<React.HTMLAttributes<HTMLElement>, "children">) {
  const s = useStore();
  const { open } = useOverlay();
  const d = s.data!;
  const pode = s.can("editar");
  const [menu, setMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menu) return;
    const fora = (e: MouseEvent) => { if (!menuRef.current?.contains(e.target as Node)) setMenu(false); };
    document.addEventListener("mousedown", fora);
    return () => document.removeEventListener("mousedown", fora);
  }, [menu]);

  const conv = d.conversations.filter((x) => x.clientId === c.id || conversationClient(d.clients, x)?.id === c.id).sort((a, b) => b.atualizadoEm.localeCompare(a.atualizadoEm))[0];
  const novo = contatoNovo(d, { client: c });
  const fus = d.followUps.filter((f) => f.clientId === c.id);
  const feitos = fus.filter((f) => f.status === "concluida").length;
  const atrasado = fus.some((f) => f.status === "pendente" && new Date(f.prazo) < new Date(new Date().setHours(0, 0, 0, 0)));
  const dias = diasSemAtendimento(c);
  const alerta = atrasado ? "Retorno atrasado" : dias !== null && dias >= 30 ? `${dias} dias sem atendimento` : "";
  const servico = op?.serviceIds.map((id) => d.services.find((x) => x.id === id)?.nome).filter(Boolean).join(" + ") || op?.interesseIa?.servico;
  const canal = conv ? CANAL_INFO[conv.canal]?.nome : undefined;
  const origens = [c.origem, canal && canal !== c.origem ? canal : undefined, servico].filter(Boolean) as string[];
  const etapa = op ? d.stages.find((x) => x.id === op.stageId) : undefined;
  const modelo = d.templates.find((t) => t.canal === "whatsapp");
  // Lead parado no funil: selo a partir de 5 dias sem movimentação (fora de concluído/perda).
  const diasParado = op && etapa?.tipo !== "concluido" && etapa?.tipo !== "perda" ? diasParadoNoFunil(op) : 0;
  const marco = marcoParado(diasParado);

  function valor() {
    if (!op) return;
    const v = prompt(`Valor da oportunidade de ${c.nome} (R$):`, op.valor ? String(op.valor) : "");
    if (v === null) return;
    const n = Number(v.replace(/[^\d,.-]/g, "").replace(/\.(?=\d{3})/g, "").replace(",", "."));
    if (!Number.isFinite(n) || n < 0) { s.toast("Digite um valor válido, ex.: 180 ou 180,00.", "err"); return; }
    s.mutate("editar", "Valor da oportunidade", `${c.nome}: ${brl(n)}`, (dd) => { const o = dd.opportunities.find((x) => x.id === op.id); if (o) { o.valor = n; o.atualizadoEm = new Date().toISOString(); } }, "Valor atualizado.");
  }
  function addTag() {
    const t = prompt("Nova etiqueta:")?.trim();
    if (t && !c.etiquetas.includes(t)) s.updateClient(c.id, { etiquetas: [...c.etiquetas, t.slice(0, 30)] });
  }

  return (
    <article className={`ct-card${marco && marco >= 15 ? ` ct-card-parado-${marco}` : ""} ${className}`} {...rest}>
      <div className="ct-top">
        <div className="ct-menu-wrap" ref={menuRef}>
          <button type="button" className="ct-icone" aria-label={`Ações de ${c.nome}`} aria-expanded={menu} onClick={() => setMenu(!menu)}><MoreVertical size={18} /></button>
          {menu && (
            <div className="ct-menu" role="menu">
              <button role="menuitem" onClick={() => { setMenu(false); open({ t: "ficha", id: c.id }); }}>Abrir ficha</button>
              {pode && <button role="menuitem" onClick={() => { setMenu(false); open({ t: "agendar", clientId: c.id }); }}>Agendar</button>}
              {pode && <button role="menuitem" onClick={() => { setMenu(false); open({ t: "registro", clientId: c.id }); }}>Registrar serviço</button>}
              {pode && <button role="menuitem" onClick={() => { setMenu(false); open({ t: "followup", clientId: c.id }); }}>Criar retorno (follow-up)</button>}
              {pode && <button role="menuitem" onClick={() => { setMenu(false); open({ t: "ficha", id: c.id, editar: true }); }}>Editar contato</button>}
              {pode && op && etapa?.tipo !== "perda" && onPerder && <button role="menuitem" className="perigo" onClick={() => { setMenu(false); onPerder(); }}>Marcar como perdido</button>}
              {pode && remover && <button role="menuitem" className="perigo" onClick={() => { setMenu(false); if (confirm(remover.confirmar)) remover.acao(); }}>{remover.rotulo}</button>}
            </div>
          )}
        </div>
        <Avatar nome={c.nome} size="sm" foto={undefined} />
        <button type="button" className="ct-nome" onClick={() => open({ t: "ficha", id: c.id })} title={telefoneTexto(c.whatsapp)}>{c.nome}</button>
        {op && <button type="button" className={`ct-valor${op.valor ? " tem" : ""}`} disabled={!pode} onClick={valor}>{op.valor ? brl(op.valor) : "+ Valor"}</button>}
      </div>

      {(novo || origens.length > 0) && <div className="ct-origens">{novo && <span className="ct-origem ct-novo">Novo</span>}{origens.slice(0, 3).map((o) => <span key={o} className="ct-origem">{o}</span>)}</div>}

      <div className="ct-tags">
        {marco && <span className={`ct-parado parado-${marco}`} title="Dias sem movimentação no funil"><Hourglass size={12} strokeWidth={2.2} aria-hidden="true" /> Parado há {diasParado} dias</span>}
        {c.temperatura && <span className={`ct-tag temp-${c.temperatura}`}>{c.temperatura === "quente" ? <><Flame size={12} strokeWidth={2.2} aria-hidden="true" /> quente</> : c.temperatura === "frio" ? <><Snowflake size={12} strokeWidth={2.2} aria-hidden="true" /> frio</> : "morno"}</span>}
        {c.etiquetas.filter((t) => !/^Lead (quente|morno|frio)$/.test(t)).slice(0, 4).map((t) => (
          <span key={t} className="ct-tag">{t}{pode && <button type="button" aria-label={`Remover etiqueta ${t}`} onClick={() => s.updateClient(c.id, { etiquetas: c.etiquetas.filter((x) => x !== t) })}><X size={11} /></button>}</span>
        ))}
        {pode && <button type="button" className="ct-add" aria-label="Adicionar etiqueta" onClick={addTag}><Plus size={14} /></button>}
      </div>

      {pode && (onGanhar || (onPerder && etapa?.tipo !== "perda")) && (
        <div className="ct-resultado">
          {onGanhar && <button type="button" className="ct-ganho" onClick={onGanhar} title="Finalizado: venda fechada"><CheckCircle2 size={16} /> Ganho</button>}
          {onPerder && etapa?.tipo !== "perda" && <button type="button" className="ct-perdido" onClick={onPerder} title="Desqualificado ou perdido: vai para Perdidos"><X size={16} /> Perdido</button>}
        </div>
      )}

      <div className="ct-foot">
        <div className="ct-acoes">
          {conv && <Link className="ct-icone" href={`/chat?c=${encodeURIComponent(conv.id)}`} aria-label="Abrir conversa" title="Abrir conversa"><MessageSquare size={16} /></Link>}
          {c.whatsapp && <a className="ct-icone" href={linkWhatsApp(c.whatsapp, modelo ? modelo.texto.replace("{nome}", c.nome.split(" ")[0] ?? "").replace("{empresa}", d.company.nome).replace("{servico}", servico || "nossos serviços") : "")} target="_blank" rel="noopener noreferrer" aria-label="WhatsApp" title="WhatsApp"><WhatsAppLogo size={15} /></a>}
          {pode && <button type="button" className="ct-icone" aria-label="Agendar" title="Agendar" onClick={() => open({ t: "agendar", clientId: c.id })}><CalendarPlus size={16} /></button>}
          {pode && <BotaoCobrar clientId={c.id} compacto />}
          {conv && pode && <button type="button" className={`ct-icone${conv.iaAutomatica ? " ia-on" : ""}`} aria-pressed={conv.iaAutomatica} title={conv.iaAutomatica ? "IA atendendo — clique para desligar" : "IA desligada — clique para ligar"} onClick={() => s.updateConversation(conv.id, conv.iaAutomatica ? { iaAutomatica: false, status: "humano" } : { iaAutomatica: true, status: "ia" })}><Bot size={16} /></button>}
        </div>
        <div className="ct-status">
          <span title="Desde a última atualização">{desde(op?.atualizadoEm ?? c.atualizadoEm)}</span>
          <span className="ct-fu" title="Retornos feitos / total"><CheckCircle2 size={14} /> {feitos}/{fus.length}</span>
          {alerta && <span className="ct-alerta" title={alerta} aria-label={alerta}><AlertTriangle size={14} /></span>}
        </div>
      </div>
    </article>
  );
}
