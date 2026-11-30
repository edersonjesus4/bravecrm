"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useStore } from "@/lib/store";
import { I } from "./icons";
import { OverlayProvider } from "./overlays";
import { Avatar } from "./ui";
import { Award, BarChart3, BellRing, Megaphone, Receipt, TrendingUp } from "lucide-react";
import { aReceber } from "@/lib/cobranca";
import { Novidades } from "./novidades";
import { useNotificacoes } from "./use-notificacoes";
import { ChamadaRecebida } from "./chamadas";
import { MenuUsuario, SinoNotificacoes } from "./menus-topo";
import { Tutorial } from "./tutorial";
import { ConfiguracaoInicial } from "./configuracao-inicial";
import { cap, termos } from "@/lib/segmentos";

const NAV = [
  { href: "/painel", label: "Visão geral", short: "Início", icon: I.home },
  { href: "/funil", label: "Funil comercial", short: "Funil", icon: I.funnel },
  { href: "/agenda", label: "Agenda", short: "Agenda", icon: I.cal },
  { href: "/carteira", label: "Carteira", short: "Carteira", icon: I.wallet },
  { href: "/chat", label: "Conversas", short: "Chat", icon: I.chat },
  { href: "/follow-ups", label: "Follow-ups", short: "Retornos", icon: I.bell },
  { href: "/publicacoes", label: "Publicações", short: "Posts", icon: Megaphone },
  { href: "/redes", label: "Redes e avaliações", short: "Redes", icon: TrendingUp },
  { href: "/cobranca", label: "Cobrança", short: "Cobrança", icon: Receipt },
  { href: "/relatorios", label: "Relatórios", short: "Relatórios", icon: BarChart3 },
] as const;

const TITULOS: Record<string, string> = {
  "/painel": "Visão geral", "/funil": "Funil comercial", "/agenda": "Agenda", "/carteira": "Carteira",
  "/chat": "Conversas", "/follow-ups": "Follow-ups", "/notificacoes": "Notificações", "/relatorios": "Relatórios", "/cobranca": "Cobrança", "/publicacoes": "Publicações", "/redes": "Redes e avaliações", "/usuario": "Meu perfil", "/configuracoes": "Configurações", "/testes": "Contas de teste", "/certificados": "Certificados",
};

/** Faixa da conta de teste com o tempo restante (a saída automática fica no store). */
function FaixaTeste({ expira }: { expira: string }) {
  const [agora, setAgora] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setAgora(Date.now()), 15_000); return () => clearInterval(t); }, []);
  const min = Math.max(0, Math.ceil((new Date(expira).getTime() - agora) / 60_000));
  return (
    <div className={`faixa-teste${min <= 5 ? " fim" : ""}`} role="status">
      <b>Conta de teste</b> · dados fictícios · {min > 60 ? `${Math.floor(min / 60)} h ${min % 60} min` : `${min} min`} restantes. Ao terminar, você será desconectado automaticamente.
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const s = useStore();
  const path = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const notif = useNotificacoes();

  useEffect(() => { setCollapsed(localStorage.getItem("bravecrm-nav") === "1"); }, []);
  // Com o sistema aberto, a cada 5 min confere conversas sem resposta há 30+ min (a IA retoma).
  const empresaId = s.data?.company.id;
  useEffect(() => {
    if (!s.remote || !empresaId || s.conta.testeExpiraEm) return;
    const conferir = () => { if (!document.hidden) void fetch("/api/automacoes/retomar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ companyId: empresaId }) }).then(() => s.refresh()).catch(() => null); };
    const primeira = setTimeout(conferir, 20_000);
    const t = setInterval(conferir, 5 * 60_000);
    return () => { clearTimeout(primeira); clearInterval(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.remote, empresaId]);
  useEffect(() => { if (s.ready && !s.session) router.replace(s.semEmpresa ? "/comecar" : "/entrar"); }, [s.ready, s.session, s.semEmpresa, router]);

  if (!s.ready || !s.session || !s.data || !s.me) {
    return <div style={{ minHeight: "100dvh", display: "grid", placeItems: "center" }} aria-busy="true"><img src="/brand/simbolo-lima.svg" alt="Carregando" style={{ width: 56, animation: "pulse 1.4s infinite" }} /></div>;
  }

  const d = s.data;
  const badges: Record<string, number> = {
    "/chat": d.conversations.reduce((t, c) => t + c.naoLidas, 0),
    "/follow-ups": d.followUps.filter((f) => f.status === "pendente" && new Date(f.prazo) <= new Date(new Date().setHours(23, 59, 59))).length,
    "/notificacoes": notif.contagem,
    "/cobranca": aReceber(d).filter((x) => x.vencido).length,
  };
  const active = (href: string) => path === href || path.startsWith(href + "/");
  const toggle = () => { const v = !collapsed; setCollapsed(v); localStorage.setItem("bravecrm-nav", v ? "1" : "0"); };
  const themeBtn = (
    <button className="icon-btn" onClick={() => s.setTheme(s.theme === "dark" ? "light" : "dark")} aria-label={s.theme === "dark" ? "Usar tema claro" : "Usar tema escuro"}>
      {s.theme === "dark" ? <I.sun size={18} /> : <I.moon size={18} />}
    </button>
  );

  return (
    <OverlayProvider>
      <a href="#conteudo" className="skip-link">Pular para o conteúdo</a>
      <Novidades />
      <ChamadaRecebida />
      <Tutorial />
      <ConfiguracaoInicial />
      <div className={`shell${collapsed ? " collapsed" : ""}`}>
        <aside className="sidebar" aria-label="Menu principal">
          <div className="brand">
            <img className="full" src="/brand/assinatura-clara.svg" alt="Brave CRM" />
            <img className={collapsed ? "" : "sr-only"} src="/brand/simbolo-lima.svg" alt="" style={{ height: 24 }} />
          </div>
          <span className="section-label eyebrow">Espaço de trabalho</span>
          <nav style={{ display: "grid", gap: 4 }}>
            <Link href="/notificacoes" className="nav-item" aria-current={active("/notificacoes") ? "page" : undefined} title="Notificações">
              <BellRing size={20} /> <span className="nav-label">Notificações</span>
              {badges["/notificacoes"] ? <span className="badge" aria-label={`${badges["/notificacoes"]} não lidas`}>{badges["/notificacoes"]}</span> : null}
            </Link>
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} className="nav-item" aria-current={active(n.href) ? "page" : undefined} title={n.href === "/carteira" ? cap(termos(d).clientes) : n.label}>
                <n.icon size={20} /> <span className="nav-label">{n.href === "/carteira" && d.termos ? cap(termos(d).clientes) : n.label}</span>
                {badges[n.href] ? <span className="badge" aria-label={`${badges[n.href]} pendentes`}>{badges[n.href]}</span> : null}
              </Link>
            ))}
            {d.certificados?.ativo && (
              <Link href="/certificados" className="nav-item" aria-current={active("/certificados") ? "page" : undefined} title="Certificados">
                <Award size={20} /> <span className="nav-label">Certificados</span>
              </Link>
            )}
          </nav>
          <span className="section-label eyebrow" style={{ marginTop: 10 }}>Conta</span>
          <Link href="/configuracoes" className="nav-item" aria-current={active("/configuracoes") ? "page" : undefined} title="Configurações"><I.gear size={20} /> <span className="nav-label">Configurações</span></Link>
          {s.conta.admin && <Link href="/testes" className="nav-item" aria-current={active("/testes") ? "page" : undefined} title="Contas de teste"><I.person size={20} /> <span className="nav-label">Contas de teste</span></Link>}
          <div className="side-foot">
            <Link href="/usuario" className="company" style={{ textDecoration: "none", color: "#fff" }} title="Meu perfil">
              <Avatar nome={s.me.nome} cor={s.me.corAvatar} foto={s.me.fotoUrl} />
              <span className="who"><b style={{ fontSize: 14 }}>{s.me.nome}</b><br /><span className="small" style={{ opacity: 0.6 }}>{s.me.cargo}</span></span>
            </Link>
            {s.companies.length > 1 && (
              <label className="who"><span className="sr-only">Empresa ativa</span>
                <select value={d.company.id} onChange={(e) => s.switchCompany(e.target.value)}>
                  {s.companies.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
                </select>
              </label>
            )}
            <button className="nav-item collapse-btn" onClick={toggle} aria-label={collapsed ? "Expandir menu" : "Recolher menu"}><I.sidebar size={20} /> <span className="nav-label">Recolher menu</span></button>
            <button className="nav-item collapse-btn" onClick={() => { s.logout(); router.replace("/entrar"); }}><I.exit size={20} /> <span className="nav-label">Sair</span></button>
          </div>
        </aside>

        <main className={`main${path === "/chat" ? " main-chat" : ""}`} id="conteudo" tabIndex={-1}>
          <header className="mobile-top">
            <img src="/brand/assinatura-clara.svg" alt="Brave CRM" />
            <div className="row" style={{ gap: 8 }}>
              <Link href="/cobranca" className="icon-btn sino" aria-label="Cobrança" title="Cobrança"><Receipt size={18} />{badges["/cobranca"] ? <span className="sino-badge">{badges["/cobranca"]}</span> : null}</Link>
              {d.certificados?.ativo && <Link href="/certificados" className="icon-btn" aria-label="Certificados"><Award size={18} /></Link>}
              <SinoNotificacoes />
              <MenuUsuario compacto />
            </div>
          </header>
          <div className="topbar">
            <div className="crumbs">{d.company.segmento} / <strong>{TITULOS[path] ?? ""}</strong></div>
            <div className="top-actions">
              {s.remote
                ? <span className="demo-pill" role="status" aria-live="polite"><span className="dot" style={{ color: s.saving ? "var(--warn)" : "var(--success)" }} /> {s.saving ? "Salvando…" : "Tudo salvo"}</span>
                : <span className="demo-pill"><span className="dot" /> Demonstração · dados fictícios</span>}
              {themeBtn}
              <SinoNotificacoes />
              <MenuUsuario />
            </div>
          </div>
          {s.conta.testeExpiraEm && <FaixaTeste expira={s.conta.testeExpiraEm} />}
          {children}
        </main>

        <nav className="bottom-nav" aria-label="Navegação rápida">
          {NAV.slice(0, 5).map((n) => (
            <Link key={n.href} href={n.href} aria-current={active(n.href) ? "page" : undefined}>
              <n.icon size={22} /> {n.short}
              {badges[n.href] ? <span className="badge">{badges[n.href]}</span> : null}
            </Link>
          ))}
        </nav>
      </div>
    </OverlayProvider>
  );
}
