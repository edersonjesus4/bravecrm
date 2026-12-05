"use client";
// Menus em cascata do topo: sino (notificações, como nas redes sociais) e foto do usuário (atalhos da conta).
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Bell, CalendarCheck, CalendarClock, CheckCheck, ClipboardList, GraduationCap, HelpCircle, LogOut, MessageCircleWarning, MessageSquareText, Moon, Newspaper, PhoneMissed, Receipt, Settings, Sparkles, Sun, UserRound, UserRoundX, Users, WifiOff, Hourglass } from "lucide-react";
import { useStore } from "@/lib/store";
import { ROTULO_TIPO } from "@/lib/notificacoes";
import { useNotificacoes } from "./use-notificacoes";
import { Avatar } from "./ui";
import { I } from "./icons";
import { Novidades } from "./novidades";
import { abrirTutorial } from "./tutorial";
import { pastaMascote, useMascote } from "./mascote-pessoa";
import { InstalarAppDialog, instalarDireto, useInstalarApp } from "./instalar-app";
import { Smartphone } from "lucide-react";
import { abrirConfiguracaoInicial } from "./configuracao-inicial";
import { Wand2 } from "lucide-react";

/** Abre/fecha com clique fora e Esc. */
function usePopover() {
  const [aberto, setAberto] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!aberto) return;
    const fora = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setAberto(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setAberto(false); };
    document.addEventListener("mousedown", fora);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", fora); document.removeEventListener("keydown", esc); };
  }, [aberto]);
  return { aberto, setAberto, ref };
}

function tempo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  if (diff < 0) return new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  const min = Math.round(diff / 60_000);
  if (min < 1) return "agora";
  if (min < 60) return `${min} min`;
  const h = Math.round(min / 60);
  return h < 24 ? `${h} h` : `${Math.round(h / 24)} d`;
}

const ICONE_TIPO: Record<string, typeof Bell> = {
  agendamento: CalendarClock, agenda_hoje: CalendarCheck, tarefa: ClipboardList, retorno: UserRoundX,
  canal: WifiOff, ia: MessageCircleWarning, chamada: PhoneMissed, mensagem: MessageSquareText, cobranca: Receipt, parado: Hourglass,
};

export function SinoNotificacoes({ compacto }: { compacto?: boolean }) {
  const n = useNotificacoes();
  const router = useRouter();
  const { aberto, setAberto, ref } = usePopover();
  const [aba, setAba] = useState<"todas" | "nao_lidas">("todas");
  const tipoMascote = useMascote();
  const [balanca, setBalanca] = useState(false);
  const [aviso, setAviso] = useState<{ id: string; titulo: string; href?: string } | null>(null);
  const anterior = useRef<Set<string> | null>(null);
  // Chegou algo novo e importante: o sino balança e o mascote avisa (como nas redes sociais).
  useEffect(() => {
    const ids = new Set(n.naoLidas.map((x) => x.id));
    if (anterior.current) {
      const novos = n.naoLidas.filter((x) => !anterior.current!.has(x.id) && x.prioridade !== "info");
      if (novos.length) {
        setBalanca(true); setTimeout(() => setBalanca(false), 1200);
        const top = novos[0]!;
        setAviso({ id: top.id, titulo: top.titulo, href: top.href });
      }
    }
    anterior.current = ids;
  }, [n.naoLidas]);
  useEffect(() => { if (!aviso) return; const t = setTimeout(() => setAviso(null), 7000); return () => clearTimeout(t); }, [aviso]);

  const base = aba === "nao_lidas" ? n.naoLidas : n.lista;
  const itens = base.slice(0, 15);
  const pose = n.contagem ? (n.contagem > 5 ? "correndo" : "apontando") : "sentado";
  const frase = n.contagem ? (n.contagem === 1 ? "Tem 1 coisa esperando por você!" : `Tem ${n.contagem} coisas esperando por você!`) : "Tudo em dia! Pode respirar.";
  return (
    <div className="pop-wrap" ref={ref}>
      <button className={`icon-btn sino${compacto ? " sm" : ""}${balanca ? " balanca" : ""}`} aria-haspopup="dialog" aria-expanded={aberto} onClick={() => { setAberto(!aberto); setAviso(null); }}
        aria-label={n.contagem ? `Notificações: ${n.contagem} não lidas` : "Notificações"} title="Notificações">
        <I.bell size={18} />{n.contagem ? <span className="sino-badge" key={n.contagem}>{n.contagem > 99 ? "99+" : n.contagem}</span> : null}
      </button>
      {aviso && !aberto && (
        <button className="notif-toast" onClick={() => { n.marcar([aviso.id]); setAviso(null); router.push(aviso.href ?? "/notificacoes"); }}>
          <img src={`${pastaMascote(tipoMascote)}/apontando.png`} alt="" />
          <span><span className="eyebrow">Nova notificação</span><b>{aviso.titulo}</b></span>
        </button>
      )}
      {aberto && (
        <div className="pop-painel pop-notif" role="dialog" aria-label="Notificações">
          <div className="pop-hero">
            <img src={`${pastaMascote(tipoMascote)}/${pose}.png`} alt="" className="pop-hero-mascote" />
            <div><b>Notificações</b><span className="small">{frase}</span></div>
          </div>
          <div className="pop-cabeca">
            <div className="pop-abas" role="tablist">
              <button role="tab" aria-selected={aba === "todas"} onClick={() => setAba("todas")}>Todas</button>
              <button role="tab" aria-selected={aba === "nao_lidas"} onClick={() => setAba("nao_lidas")}>Não lidas{n.naoLidas.length ? ` (${n.naoLidas.length})` : ""}</button>
            </div>
            {n.naoLidas.length > 0 && <button className="link-btn small" onClick={() => n.marcar(n.naoLidas.map((x) => x.id))}><CheckCheck size={14} /> Ler todas</button>}
          </div>
          <ul className="pop-lista">
            {itens.map((x, k) => {
              const lida = n.lidas.has(x.id);
              const Ico = ICONE_TIPO[x.tipo] ?? Bell;
              return (
                <li key={x.id} style={{ animationDelay: `${Math.min(k, 10) * 35}ms` }}>
                  <button className={`pop-notif-item p-${x.prioridade}${lida ? " lida" : ""}`} onClick={() => { n.marcar([x.id]); setAberto(false); router.push(x.href ?? "/notificacoes"); }}>
                    <span className="pop-notif-ico" aria-hidden="true"><Ico size={18} /></span>
                    <span className="pop-notif-txt">
                      <span className="eyebrow">{ROTULO_TIPO[x.tipo]}</span>
                      <b>{x.titulo}</b>
                      {x.texto && <span className="small muted">{x.texto}</span>}
                      <span className="small pop-tempo">{tempo(x.quando)}</span>
                    </span>
                    {!lida && <span className="pop-ponto" aria-label="Não lida" />}
                  </button>
                </li>
              );
            })}
            {!itens.length && <li className="pop-vazio"><img src={`${pastaMascote(tipoMascote)}/sentado.png`} alt="" /><span>{aba === "nao_lidas" ? "Você leu tudo. Mandou bem!" : "Nada por aqui ainda."}</span></li>}
          </ul>
          <Link className="pop-rodape" href="/notificacoes" onClick={() => setAberto(false)}>Ver todas as notificações{n.lista.length > itens.length ? ` (${n.lista.length})` : ""}</Link>
        </div>
      )}
    </div>
  );
}

export function MenuUsuario({ compacto }: { compacto?: boolean }) {
  const s = useStore();
  const router = useRouter();
  const { aberto, setAberto, ref } = usePopover();
  const [novidades, setNovidades] = useState(false);
  const [instalar, setInstalar] = useState(false);
  const app = useInstalarApp();
  const me = s.me!;
  const d = s.data!;
  const ir = (href: string) => { setAberto(false); router.push(href); };
  return (
    <div className="pop-wrap" ref={ref}>
      <button className="avatar-btn" aria-haspopup="menu" aria-expanded={aberto} onClick={() => setAberto(!aberto)} aria-label="Menu da conta" title="Sua conta">
        <Avatar nome={me.nome} cor={me.corAvatar} foto={me.fotoUrl} size={compacto ? "sm" : undefined} />
      </button>
      {aberto && (
        <div className="pop-painel pop-menu" role="menu" aria-label="Sua conta">
          <div className="pop-perfil">
            <Avatar nome={me.nome} cor={me.corAvatar} foto={me.fotoUrl} />
            <div><b>{me.nome}</b><span className="small muted">{me.email}</span><span className="small muted">{me.cargo} · {d.company.nome}</span></div>
          </div>
          <button role="menuitem" onClick={() => ir("/usuario")}><UserRound size={18} /> Meu perfil</button>
          <button role="menuitem" onClick={() => ir("/configuracoes")}><Settings size={18} /> Configurações</button>
          {s.can("equipe") && <button role="menuitem" onClick={() => ir("/configuracoes?aba=empresa")}><Users size={18} /> Empresa e equipe</button>}
          {s.can("canais") && <button role="menuitem" onClick={() => ir("/configuracoes?aba=resumo")}><Newspaper size={18} /> Resumo diário no WhatsApp</button>}
          {s.conta.admin && <button role="menuitem" onClick={() => ir("/testes")}><I.person size={18} /> Contas de teste</button>}
          <button role="menuitem" onClick={() => { setAberto(false); setNovidades(true); }}><Sparkles size={18} /> Novidades do Brave</button>
          <button role="menuitem" onClick={() => { setAberto(false); abrirTutorial(); }}><GraduationCap size={18} /> Tutorial</button>
          {s.can("servicos") && <button role="menuitem" onClick={() => { setAberto(false); abrirConfiguracaoInicial(); }}><Wand2 size={18} /> Configuração guiada</button>}
          <button role="menuitem" onClick={() => s.setTheme(s.theme === "dark" ? "light" : "dark")}>{s.theme === "dark" ? <Sun size={18} /> : <Moon size={18} />} Tema {s.theme === "dark" ? "claro" : "escuro"}</button>
          {!app.instalado && <button role="menuitem" className="pop-destaque" onClick={async () => { setAberto(false); if (app.podeDireto && await instalarDireto()) { s.toast("App instalado! Procure o ícone do Brave na tela inicial."); return; } setInstalar(true); }}><Smartphone size={18} /> Instalar o app no celular</button>}
          <a role="menuitem" href="/leve" onClick={() => setAberto(false)}><HelpCircle size={18} /> Versão leve (aparelhos antigos)</a>
          {s.companies.length > 1 && (
            <label className="pop-empresa"><span className="small muted">Empresa ativa</span>
              <select className="input" value={d.company.id} onChange={(e) => { setAberto(false); s.switchCompany(e.target.value); }}>
                {s.companies.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
              </select>
            </label>
          )}
          <hr />
          <button role="menuitem" className="pop-sair" onClick={() => { setAberto(false); s.logout(); router.replace("/entrar"); }}><LogOut size={18} /> Sair</button>
        </div>
      )}
      {novidades && <Novidades abrir onFechar={() => setNovidades(false)} />}
      {instalar && <InstalarAppDialog onClose={() => setInstalar(false)} />}
    </div>
  );
}
