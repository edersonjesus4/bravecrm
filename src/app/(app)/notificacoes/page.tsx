"use client";
// Central de notificações: tudo o que pede atenção da equipe, num lugar só.
import Link from "next/link";
import { useState } from "react";
import { useStore } from "@/lib/store";
import { useNotificacoes } from "@/components/use-notificacoes";
import { ROTULO_TIPO, type Notificacao, type TipoNotif } from "@/lib/notificacoes";
import { Empty } from "@/components/ui";
import { AlertTriangle, CalendarCheck, CalendarClock, CheckCheck, ClipboardList, MessageCircleWarning, PhoneMissed, UserRoundX, WifiOff, MessageSquareText, Receipt, Hourglass } from "lucide-react";

const ICONE: Record<TipoNotif, typeof AlertTriangle> = {
  agendamento: CalendarClock, agenda_hoje: CalendarCheck, tarefa: ClipboardList, retorno: UserRoundX,
  canal: WifiOff, ia: MessageCircleWarning, chamada: PhoneMissed, mensagem: MessageSquareText, cobranca: Receipt, parado: Hourglass,
};

type Filtro = "nao_lidas" | "todas" | TipoNotif;

function tempo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  if (diff < 0) return new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  const min = Math.round(diff / 60_000);
  if (min < 1) return "agora";
  if (min < 60) return `há ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `há ${h} h`;
  const dias = Math.round(h / 24);
  return dias === 1 ? "ontem" : `há ${dias} dias`;
}

export default function Notificacoes() {
  const s = useStore();
  const n = useNotificacoes();
  const [filtro, setFiltro] = useState<Filtro>("nao_lidas");
  const tipos = [...new Set(n.lista.map((x) => x.tipo))];
  const visiveis = n.lista.filter((x) => filtro === "todas" ? true : filtro === "nao_lidas" ? !n.lidas.has(x.id) : x.tipo === filtro);

  function executar(x: Notificacao) {
    if (!x.acao) return;
    if (x.acao.tipo === "concluir_tarefa") s.toggleFollowUp(x.acao.alvo);
    if (x.acao.tipo === "resolver_alerta") {
      s.mutate("editar", "Alerta resolvido", x.titulo, (d) => {
        const a = d.alertas?.find((y) => y.id === x.acao!.alvo);
        if (a) a.resolvido = true;
      }, "Alerta marcado como resolvido.");
    }
    n.marcar([x.id]);
  }

  return (
    <>
      <div className="page-head">
        <div><h1>Notificações</h1><p>Tudo o que precisa da sua atenção: pedidos de horário, agenda do dia, tarefas atrasadas, clientes sumidos, alertas da IA, chamadas e redes desconectadas.</p></div>
        {n.naoLidas.length > 0 && <button className="btn btn-ghost btn-sm" onClick={() => n.marcar(n.naoLidas.map((x) => x.id))}><CheckCheck size={16} /> Marcar tudo como lido</button>}
      </div>
      <div className="segmented notif-filtros" role="tablist" style={{ marginBottom: 16 }}>
        <button role="tab" aria-selected={filtro === "nao_lidas"} onClick={() => setFiltro("nao_lidas")}>Não lidas ({n.naoLidas.length})</button>
        <button role="tab" aria-selected={filtro === "todas"} onClick={() => setFiltro("todas")}>Todas ({n.lista.length})</button>
        {tipos.map((t) => <button key={t} role="tab" aria-selected={filtro === t} onClick={() => setFiltro(t)}>{ROTULO_TIPO[t]} ({n.lista.filter((x) => x.tipo === t).length})</button>)}
      </div>
      <section className="card" style={{ padding: 8 }}>
        <ul className="notif-lista">
          {visiveis.map((x) => {
            const Ico = ICONE[x.tipo];
            const lida = n.lidas.has(x.id);
            return (
              <li key={x.id} className={`notif-item p-${x.prioridade}${lida ? " lida" : ""}`}>
                <span className="notif-ico" aria-hidden="true"><Ico size={20} /></span>
                <div className="notif-corpo">
                  <div className="notif-topo"><span className="eyebrow">{ROTULO_TIPO[x.tipo]}{x.prioridade === "alta" ? " · importante" : ""}</span><span className="small muted">{tempo(x.quando)}</span></div>
                  <b>{x.titulo}</b>
                  {x.texto && <p className="small">{x.texto}</p>}
                  <div className="row wrap" style={{ gap: 8, marginTop: 8 }}>
                    {x.href && <Link className="btn btn-primary btn-sm" href={x.href} onClick={() => n.marcar([x.id])}>Abrir</Link>}
                    {x.acao && s.can("editar") && <button className="btn btn-ghost btn-sm" onClick={() => executar(x)}>{x.acao.rotulo}</button>}
                    {lida ? <button className="link-btn small" onClick={() => n.desmarcar(x.id)}>Marcar como não lida</button>
                      : <button className="link-btn small" onClick={() => n.marcar([x.id])}>Marcar como lida</button>}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
        {!visiveis.length && <Empty titulo={filtro === "nao_lidas" ? "Tudo em dia por aqui" : "Nenhuma notificação"} texto="Quando algo precisar da sua atenção, aparece nesta tela e no sino do topo." />}
      </section>
    </>
  );
}
