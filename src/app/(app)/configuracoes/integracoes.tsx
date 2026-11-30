"use client";
// Configurações → Canais (conexão pela janela da Meta, com QR Code do WhatsApp) e Provedor de IA.
import { useCallback, useEffect, useRef, useState } from "react";
import { useStore } from "@/lib/store";
import { CANAL_INFO, I } from "@/components/icons";
import { Dialog, Field } from "@/components/ui";
import type { Canal, ChannelState } from "@/lib/types";

interface MetaCfg {
  ready: boolean; appId: string; configWa: string; configPages: string; graphVersion: string; plataforma: boolean;
  webhookMeta: Record<"facebook" | "instagram" | "whatsapp", string>; verifyTokenApp: string; dominio: string;
  igPronto: boolean; admin: boolean; igRedirect: string;
}
type FBLogin = (cb: (r: { authResponse?: { code?: string; accessToken?: string } | null }) => void, o: object) => void;
type FBType = { init(o: object): void; login: FBLogin };
const fb = () => (window as Window & { FB?: FBType }).FB;

/** Carrega o SDK oficial da Meta uma vez (precisa estar pronto antes do clique para o popup abrir). */
function useMetaSdk(cfg: MetaCfg | null) {
  const [pronto, setPronto] = useState(false);
  useEffect(() => {
    if (!cfg?.appId) return;
    const init = () => { fb()?.init({ appId: cfg.appId, version: cfg.graphVersion || "v24.0", xfbml: false, cookie: false, fedCM: false }); setPronto(true); };
    if (fb()) { init(); return; }
    (window as Window & { fbAsyncInit?: () => void }).fbAsyncInit = init;
    if (!document.getElementById("meta-sdk")) {
      const s = document.createElement("script");
      s.id = "meta-sdk"; s.async = true; s.crossOrigin = "anonymous"; s.src = "https://connect.facebook.net/pt_BR/sdk.js";
      document.body.appendChild(s);
    }
  }, [cfg?.appId, cfg?.graphVersion]);
  return pronto;
}

function useMetaCfg() {
  const s = useStore();
  const [cfg, setCfg] = useState<MetaCfg | null>(null);
  const [erro, setErro] = useState("");
  const carregar = useCallback(async () => {
    if (!s.remote || !s.data) return;
    const r = await fetch(`/api/meta?companyId=${s.data.company.id}`, { cache: "no-store" });
    const j = await r.json().catch(() => ({}));
    if (r.ok) setCfg(j); else setErro(j.error ?? "Não foi possível carregar as integrações.");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.remote, s.data?.company.id, s.data?.metaApp?.appId]);
  useEffect(() => { void carregar(); }, [carregar]);
  return { cfg, erro, carregar };
}

const ESTADO: Record<ChannelState, [string, string]> = {
  desconectado: ["Desconectado", ""], conectado: ["Conectado", "ok"], falha_autenticacao: ["Falha na conexão", "err"], simulado: ["Simulação local", "iris"],
};

async function postMeta(body: object) {
  const r = await fetch("/api/meta", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error ?? "Falha na conexão com a Meta.");
  return j;
}

export function Canais() {
  const s = useStore();
  const d = s.data!;
  const pode = s.can("canais");
  const { cfg, erro, carregar } = useMetaCfg();
  const sdk = useMetaSdk(cfg?.ready ? cfg : null);
  const [ocupado, setOcupado] = useState<Canal | null>(null);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const [paginas, setPaginas] = useState<{ canal: "facebook" | "instagram"; pacote: string; lista: { id: string; nome: string; ig: { id: string; username?: string } | null }[] } | null>(null);
  const [appAberto, setAppAberto] = useState(false);
  const [qrAberto, setQrAberto] = useState(false);
  const pendente = useRef<{ code?: string; evento?: { wabaId: string; phoneNumberId: string | null; coex: boolean }; coex: boolean; enviando: boolean } | null>(null);
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    const ok = q.get("ok"), er = q.get("erro");
    if (ok || er) { setAviso({ ok: !!ok, texto: (ok ?? er)! }); if (ok) void s.refresh(); history.replaceState(null, "", "/configuracoes?aba=canais"); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const marcar = useCallback((canal: Canal, estado: ChannelState, contaId?: string, rotulo?: string) => {
    s.mutate("canais", estado === "conectado" ? "Canal conectado" : estado === "desconectado" ? "Canal desconectado" : "Falha ao conectar canal",
      `${CANAL_INFO[canal].nome}${rotulo ? `: ${rotulo}` : ""}`, (x) => {
        const y = x.channels.find((z) => z.canal === canal)!;
        y.estado = estado; y.contaId = contaId; y.rotulo = rotulo;
      }, estado === "conectado" ? `${CANAL_INFO[canal].nome} conectado.` : undefined);
  }, [s]);

  // WhatsApp: a janela da Meta avisa por mensagem qual conta/número foi escolhido.
  const concluirWa = useCallback(async () => {
    const p = pendente.current;
    if (!p?.code || !p.evento || p.enviando) return;
    p.enviando = true;
    try {
      const j = await postMeta({ acao: "whatsapp", companyId: d.company.id, code: p.code, wabaId: p.evento.wabaId, phoneNumberId: p.evento.phoneNumberId, coexistencia: p.evento.coex || p.coex, pin: null });
      marcar("whatsapp", "conectado", j.contaId, j.rotulo);
      setAviso({ ok: true, texto: `WhatsApp conectado: ${j.rotulo}.${j.pinGerado ? ` Guarde o PIN de segurança do número: ${j.pinGerado}.` : ""}` });
    } catch (e) { setAviso({ ok: false, texto: (e as Error).message }); }
    pendente.current = null; setOcupado(null);
  }, [d.company.id, marcar]);

  useEffect(() => {
    const ouvir = (ev: MessageEvent) => {
      if (!/^https:\/\/(www|web|business)\.facebook\.com$/.test(ev.origin) || !pendente.current) return;
      let v: unknown = ev.data;
      if (typeof v === "string") { try { v = JSON.parse(v); } catch { return; } }
      const m = v as { type?: string; event?: string; data?: { waba_id?: string; phone_number_id?: string; error_message?: string } };
      if (m?.type !== "WA_EMBEDDED_SIGNUP") return;
      if (m.event === "CANCEL") { pendente.current = null; setOcupado(null); setAviso({ ok: false, texto: "Conexão cancelada na janela da Meta." }); return; }
      if (m.event === "ERROR") { pendente.current = null; setOcupado(null); setAviso({ ok: false, texto: `A Meta informou um erro${m.data?.error_message ? `: ${m.data.error_message}` : ""}.` }); return; }
      if (m.data?.waba_id) {
        pendente.current.evento = { wabaId: m.data.waba_id, phoneNumberId: m.data.phone_number_id ?? null, coex: m.event === "FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING" };
        void concluirWa();
      }
    };
    window.addEventListener("message", ouvir);
    return () => window.removeEventListener("message", ouvir);
  }, [concluirWa]);

  function conectarWhatsApp(coex: boolean) {
    const f = fb();
    if (!f || !cfg?.configWa) return setAviso({ ok: false, texto: "Configure o app da Meta (com a configuração do WhatsApp) antes de conectar." });
    setAviso(null); setOcupado("whatsapp");
    pendente.current = { coex, enviando: false };
    f.login((r) => {
      if (!pendente.current) return;
      if (!r.authResponse?.code) { pendente.current = null; setOcupado(null); return setAviso({ ok: false, texto: "A Meta não autorizou. Permita a janela pop-up e tente de novo." }); }
      pendente.current.code = r.authResponse.code;
      void concluirWa();
    }, {
      config_id: cfg.configWa, response_type: "code", override_default_response_type: true,
      extras: coex ? { setup: {}, featureType: "whatsapp_business_app_onboarding", sessionInfoVersion: "3", version: "v4" } : { setup: {}, sessionInfoVersion: "3", version: "v4" },
    });
  }

  function conectarPaginas(canal: "facebook" | "instagram") {
    const f = fb();
    if (!f || !cfg) return;
    setAviso(null); setOcupado(canal);
    const opcoes = cfg.configPages
      ? { config_id: cfg.configPages, response_type: "code", override_default_response_type: true }
      : { scope: "pages_show_list,pages_messaging,pages_manage_metadata,pages_read_engagement,business_management,instagram_basic,instagram_manage_messages,instagram_manage_comments", return_scopes: true };
    f.login(async (r) => {
      const code = r.authResponse?.code;
      const accessToken = r.authResponse?.accessToken;
      if (!code && !accessToken) { setOcupado(null); return setAviso({ ok: false, texto: "Login cancelado na janela da Meta." }); }
      try {
        const j = await postMeta({ acao: "paginas", companyId: d.company.id, ...(code ? { code } : { accessToken }) });
        const lista = j.paginas.filter((p: { ig: unknown }) => canal === "facebook" || p.ig);
        if (!lista.length) throw new Error(canal === "instagram" ? "Nenhuma das Páginas autorizadas tem um Instagram profissional ligado." : "Nenhuma Página autorizada.");
        if (lista.length === 1) await escolher(canal, j.pacote, lista[0].id);
        else setPaginas({ canal, pacote: j.pacote, lista });
      } catch (e) { setAviso({ ok: false, texto: (e as Error).message }); }
      setOcupado(null);
    }, opcoes);
  }

  async function escolher(canal: "facebook" | "instagram", pacote: string, pageId: string) {
    try {
      const j = await postMeta({ acao: "escolher", companyId: d.company.id, pacote, pageId, canal });
      marcar(canal, "conectado", j.contaId, j.rotulo);
      setAviso({ ok: true, texto: `${CANAL_INFO[canal].nome} conectado: ${j.rotulo}.` });
    } catch (e) { setAviso({ ok: false, texto: (e as Error).message }); }
    setPaginas(null);
  }

  async function desconectar(canal: Canal) {
    if (!confirm(`Desconectar o ${CANAL_INFO[canal].nome}? As mensagens deixam de chegar ao CRM.`)) return;
    const cfgCanal = d.channels.find((x) => x.canal === canal);
    if (canal === "whatsapp" && cfgCanal?.contaId === "qr") {
      await fetch("/api/whatsapp/qr", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ companyId: d.company.id, acao: "desconectar" }) });
    } else {
      await fetch("/api/canais", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ companyId: d.company.id, canal, contaId: "", desconectar: true }) });
    }
    marcar(canal, "desconectado");
  }

  const pronto = Boolean(cfg?.ready && sdk);
  return (
    <div className="stack">
      <div className="row between wrap"><h2>Canais</h2>
        {cfg?.admin && <button className="btn btn-ghost btn-sm" onClick={() => setAppAberto(true)}><I.gear size={16} /> Conexão da plataforma com a Meta</button>}
      </div>
      {!s.remote && <p className="chip iris" style={{ height: "auto", padding: 10, borderRadius: 12 }}>Demonstração: a conexão real funciona na versão publicada.</p>}
      {erro && <p className="chip err" style={{ height: "auto", padding: 10, borderRadius: 12 }}>{erro}</p>}
      {s.remote && cfg?.admin && !cfg.igPronto && (
        <div className="suggest" style={{ borderStyle: "solid" }}>
          <b>Administrador: ative “Entrar com Instagram” para todos os clientes.</b>
          <p className="small" style={{ marginTop: 6 }}>É feito uma vez só, por você. Depois disso cada cliente apenas clica em “Entrar com Instagram” e autoriza — sem ver nenhuma configuração técnica.</p>
          <button className="btn btn-primary btn-sm" style={{ marginTop: 10 }} onClick={() => setAppAberto(true)}>Ativar agora</button>
        </div>
      )}
      {aviso && <p className={`chip ${aviso.ok ? "ok" : "err"}`} role="status" style={{ height: "auto", padding: 12, borderRadius: 12 }}>{aviso.texto}</p>}

      {d.channels.map((c) => {
        const ci = CANAL_INFO[c.canal];
        const [txt, cls] = ESTADO[c.estado];
        const busy = ocupado === c.canal;
        return (
          <div key={c.canal} className="card" style={{ animation: "none" }}>
            <div className="channel-tile" style={{ alignItems: "start" }}>
              <span className="social" style={{ background: ci.fundo }}><ci.Logo size={24} /></span>
              <div>
                <b>{ci.nome}</b> <span className={`chip ${cls}`}>{txt}</span>
                <p className="small muted" style={{ marginTop: 6 }}>
                  {c.estado === "conectado" ? c.rotulo
                    : c.canal === "whatsapp" ? "Como no WhatsApp Web: clique, escaneie o QR Code com o celular (WhatsApp comum ou Business) e pronto. O celular continua funcionando normalmente."
                    : c.canal === "tiktok" ? "A TikTok ainda não liberou a API de mensagens diretas para contas no Brasil."
                    : c.canal === "instagram" ? (cfg?.igPronto ? "Clique em “Entrar com Instagram”, faça login e autorize. Pronto: as mensagens do Direct chegam aqui." : "Em breve: a equipe Brave está ativando a conexão com o Instagram.")
                    : pronto || cfg?.igPronto ? "Clique em “Entrar com Facebook”, faça login e autorize sua Página." : "Em breve: a equipe Brave está ativando a conexão com o Facebook."}
                </p>
              </div>
              <div className="stack" style={{ gap: 6, justifyItems: "end" }}>
                {c.estado === "conectado" && pode && <button className="btn btn-ghost btn-sm" onClick={() => desconectar(c.canal)}>Desconectar</button>}
                {c.canal === "whatsapp" && c.estado !== "conectado" && <>
                  <button className="btn btn-primary btn-sm" disabled={!pode || !s.remote} onClick={() => setQrAberto(true)}>Conectar com QR Code</button>
                  {pronto && <button className="link-btn small" style={{ color: "var(--text-2)" }} disabled={!pode || busy} onClick={() => conectarWhatsApp(true)}>{busy ? "Aguardando a Meta…" : "Conexão oficial da Meta"}</button>}
                </>}
                {c.canal === "instagram" && c.estado !== "conectado" && cfg?.igPronto && (
                  pode ? <a className="btn btn-sm btn-instagram" href={`/api/meta/instagram/iniciar?companyId=${d.company.id}`}><ci.Logo size={16} /> Entrar com Instagram</a>
                    : <span className="small muted">Peça a alguém da gestão para conectar.</span>
                )}
                {c.canal === "instagram" && c.estado !== "conectado" && !cfg?.igPronto && pronto && (
                  <button className="btn btn-sm" style={{ background: "#1877F2", color: "#fff" }} disabled={!pode || busy} onClick={() => conectarPaginas("instagram")}>{busy ? "Aguardando a Meta…" : "Entrar com Facebook"}</button>
                )}
                {c.canal === "facebook" && c.estado !== "conectado" && cfg?.igPronto && (
                  pode ? <a className="btn btn-sm" style={{ background: "#1877F2", color: "#fff" }} href={`/api/meta/instagram/iniciar?companyId=${d.company.id}&canal=facebook`}>Entrar com Facebook</a>
                    : <span className="small muted">Peça a alguém da gestão para conectar.</span>
                )}
                {c.canal === "facebook" && c.estado !== "conectado" && pronto && !cfg?.igPronto && (
                  <button className="btn btn-sm" style={{ background: "#1877F2", color: "#fff" }} disabled={!pode || busy} onClick={() => conectarPaginas("facebook")}>
                    {busy ? "Aguardando a Meta…" : "Entrar com Facebook"}
                  </button>
                )}
                {(c.canal === "facebook" || c.canal === "instagram") && c.estado !== "conectado" && !pronto && !cfg?.igPronto && <span className="chip">Em breve</span>}
                {c.canal === "tiktok" && <span className="chip">Em breve</span>}
              </div>
            </div>
            <label className="check small" style={{ marginTop: 12 }}>
              <input type="checkbox" checked={c.iaAutomatica} disabled={!pode || c.canal === "tiktok"} onChange={() => {
                if (!c.iaAutomatica && !confirm(`Ligar a IA por padrão nas conversas novas do ${ci.nome}?\n\nAntes: salve a chave do provedor de IA, revise a base de conhecimento e desligue a saudação automática do app. Você continua podendo desligar a IA em cada conversa.`)) return;
                s.mutate("canais", "IA padrão do canal", `${ci.nome}: ${c.iaAutomatica ? "desligada" : "ligada"}`, (x) => { const y = x.channels.find((z) => z.canal === c.canal)!; y.iaAutomatica = !y.iaAutomatica; });
              }} /> IA atende automaticamente as conversas novas deste canal
            </label>
          </div>
        );
      })}
      <p className="small muted">O QR Code aparece dentro da janela da Meta e deve ser lido pelo app <b>WhatsApp Business</b> (Configurações → Dispositivos conectados). Se você usa o WhatsApp comum, instale o WhatsApp Business no mesmo número antes: as conversas são mantidas.</p>

      {paginas && (
        <Dialog title={`Qual ${paginas.canal === "instagram" ? "conta do Instagram" : "Página"} conectar?`} onClose={() => setPaginas(null)}>
          <div className="stack">
            {paginas.lista.map((p) => (
              <button key={p.id} className="btn btn-ghost" style={{ justifyContent: "flex-start" }} onClick={() => escolher(paginas.canal, paginas.pacote, p.id)}>
                {paginas.canal === "instagram" ? `@${p.ig?.username ?? p.ig?.id} (Página ${p.nome})` : p.nome}
              </button>
            ))}
          </div>
        </Dialog>
      )}
      {appAberto && cfg?.admin && <PlataformaMeta cfg={cfg} onClose={() => { setAppAberto(false); void carregar(); }} />}
      {qrAberto && <WhatsAppQr onClose={() => setQrAberto(false)} onConectado={(numero, nome) => {
        marcar("whatsapp", "conectado", "qr", `WhatsApp ${nome ? nome + " · " : ""}+${numero}`);
        setAviso({ ok: true, texto: "WhatsApp conectado pelo QR Code. As conversas novas já chegam no CRM." });
        setTimeout(() => setQrAberto(false), 1500);
      }} />}
    </div>
  );
}

function Copiar({ rotulo, valor }: { rotulo: string; valor: string }) {
  const s = useStore();
  return (
    <Field label={rotulo}>
      <div className="row" style={{ gap: 6 }}>
        <input className="input" readOnly value={valor} onFocus={(e) => e.target.select()} style={{ flex: 1, fontSize: 13 }} />
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => { void navigator.clipboard.writeText(valor); s.toast(`${rotulo} copiado.`); }}>Copiar</button>
      </div>
    </Field>
  );
}

/** WhatsApp por QR Code (igual ao WhatsApp Web): pede a conexão, mostra o QR e acompanha até conectar. */
function WhatsAppQr({ onClose, onConectado }: { onClose(): void; onConectado(numero: string, nome?: string): void }) {
  const s = useStore();
  const d = s.data!;
  const [st, setSt] = useState<{ status: string; qr?: string | null; numero?: string; nome?: string; erro?: string; online?: boolean } | null>(null);
  const [img, setImg] = useState("");
  const [desde] = useState(Date.now());
  const feito = useRef(false);

  useEffect(() => {
    let vivo = true;
    void fetch("/api/whatsapp/qr", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ companyId: d.company.id, acao: "conectar" }) });
    const tick = async () => {
      const r = await fetch(`/api/whatsapp/qr?companyId=${d.company.id}`, { cache: "no-store" }).catch(() => null);
      const j = r?.ok ? await r.json() : null;
      if (!vivo || !j) return;
      setSt(j);
      if (j.qr) {
        const QR = (await import("qrcode")).default;
        setImg(await QR.toDataURL(j.qr, { margin: 1, width: 280, color: { dark: "#201D26", light: "#FFFFFF" } }));
      }
      if (j.status === "conectado" && !feito.current) { feito.current = true; onConectado(j.numero, j.nome); }
    };
    void tick();
    const t = setInterval(tick, 2000);
    return () => { vivo = false; clearInterval(t); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const esperando = !st || st.status === "iniciando" || (st.status === "qr" && !img);
  const lento = esperando && Date.now() - desde > 45_000;
  return (
    <Dialog title="Conectar WhatsApp" subtitle="Igual ao WhatsApp Web: escaneie o código com o celular." onClose={onClose}>
      <div className="sheet-grid" style={{ alignItems: "center" }}>
        <div style={{ display: "grid", placeItems: "center", minHeight: 300, background: "#fff", borderRadius: 20, border: "1px solid var(--border)" }}>
          {st?.status === "conectado" ? (
            <div style={{ textAlign: "center", color: "var(--ink)", padding: 20 }}><span className="social" style={{ background: "#25D366", margin: "0 auto" }}><I.tick size={26} /></span><b style={{ display: "block", marginTop: 12 }}>Conectado!</b><span className="small">+{st.numero}</span></div>
          ) : img && st?.status === "qr" ? (
            <img src={img} alt="QR Code para conectar o WhatsApp" width={280} height={280} style={{ borderRadius: 12 }} />
          ) : (
            <div style={{ textAlign: "center", color: "var(--muted)", padding: 20 }}>
              <img src="/brand/simbolo-lima.svg" alt="" style={{ width: 48, animation: "pulse 1.4s infinite" }} />
              <p className="small" style={{ marginTop: 10 }}>{lento ? "O conector está demorando para responder…" : "Gerando o QR Code…"}</p>
            </div>
          )}
        </div>
        <ol className="small" style={{ paddingLeft: 18, margin: 0, display: "grid", gap: 10, lineHeight: 1.5 }}>
          <li>Abra o <b>WhatsApp</b> no celular.</li>
          <li>Toque em <b>Mais opções ⋮</b> (Android) ou <b>Configurações</b> (iPhone) → <b>Dispositivos conectados</b>.</li>
          <li>Toque em <b>Conectar um dispositivo</b> e aponte a câmera para o código.</li>
          <li>Pronto: as conversas novas chegam no CRM e você pode responder por aqui.</li>
        </ol>
      </div>
      {st?.erro && <p className="chip err" role="alert" style={{ height: "auto", padding: 10, borderRadius: 12, marginTop: 14 }}>{st.erro}</p>}
      {lento && !st?.online && <p className="chip warn" style={{ height: "auto", padding: 10, borderRadius: 12, marginTop: 14 }}>O conector do WhatsApp não respondeu. Ele leva até 2 minutos para iniciar depois de uma publicação. Se continuar assim, me avise.</p>}
      <p className="small muted" style={{ marginTop: 14 }}>Conexão pelo protocolo do WhatsApp Web (não oficial da Meta). Use para atender clientes; evite disparos em massa para não arriscar bloqueio do número. O código troca a cada 20 segundos.</p>
    </Dialog>
  );
}

/** Só o administrador da plataforma: liga o Brave CRM ao app da Meta uma única vez (vale para todos os clientes). */
function PlataformaMeta({ cfg, onClose }: { cfg: MetaCfg; onClose(): void }) {
  const s = useStore();
  const [st, setSt] = useState<Record<string, string>>({});
  const [f, setF] = useState({ metaAppId: "", metaAppSecret: "", configIg: "", configPages: "", configWa: "", igAppId: "", igAppSecret: "" });
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");
  useEffect(() => { void fetch("/api/plataforma").then((r) => r.json()).then((j) => { const v = j.status ?? {}; setSt(v); setF((x) => ({ ...x, metaAppId: v.meta_app_id ?? "", configIg: v.meta_config_ig ?? "", configPages: v.meta_config_pages ?? "", configWa: v.meta_config_wa ?? "", igAppId: v.ig_app_id ?? "" })); }).catch(() => null); }, []);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value.trim() });
  async function salvar() {
    setErro("");
    for (const [k, rot] of [["metaAppId", "ID do app"], ["configIg", "ID da configuração do Instagram"], ["configPages", "ID da configuração de Páginas"], ["configWa", "ID da configuração do WhatsApp"], ["igAppId", "ID do app do Instagram"]] as const) {
      if (f[k] && !/^\d{6,25}$/.test(f[k])) return setErro(`${rot}: use só números. (Não é o seu e-mail — é o número que aparece no painel da Meta.)`);
    }
    for (const [k, rot] of [["metaAppSecret", "Chave secreta do app"], ["igAppSecret", "Chave secreta do app do Instagram"]] as const) {
      if (f[k] && !/^[a-f0-9]{24,64}$/i.test(f[k])) return setErro(`${rot}: costuma ter 32 letras e números. Copie pelo botão “Mostrar” no painel da Meta.`);
    }
    setSalvando(true);
    try {
      const r = await fetch("/api/plataforma", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(f) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error ?? "Não foi possível salvar.");
      s.toast("Conexão da plataforma salva. Os clientes já podem clicar em “Entrar com Instagram”.");
      onClose();
    } catch (e) { setErro((e as Error).message); }
    setSalvando(false);
  }
  return (
    <Dialog wide title="Conexão da plataforma com a Meta" subtitle="Só você (administrador) vê isto. Feito uma vez, vale para todos os clientes — eles só clicam em “Entrar com Instagram” e autorizam." onClose={onClose}
      footer={<><button className="btn btn-ghost" onClick={onClose}>Fechar</button><button className="btn btn-primary" disabled={salvando} onClick={salvar}>{salvando ? "Salvando…" : "Salvar"}</button></>}>
      <div className="sheet-grid" style={{ alignItems: "start" }}>
        <div className="stack" style={{ gap: 10 }}>
          <b>Instagram (login da Meta)</b>
          <ol className="small" style={{ paddingLeft: 18, margin: 0, display: "grid", gap: 8, lineHeight: 1.5 }}>
            <li>No painel do app (developers.facebook.com) → <b>Configurações do app → Básico</b>: copie o <b>ID do app</b> e a <b>Chave secreta do app</b> (botão “Mostrar”).</li>
            <li>Em <b>Casos de uso → Instagram → API setup with Unified login</b>: copie a <b>Identificação da configuração</b>. URL de redirecionamento: <code style={{ wordBreak: "break-all" }}>{cfg.igRedirect}</code></li>
            <li>Em <b>Configurar webhooks</b>: URL de retorno <code style={{ wordBreak: "break-all" }}>{cfg.webhookMeta.instagram}</code>, token abaixo, e assine <b>messages</b> e <b>comments</b>.</li>
            <li>Até a Meta aprovar o app, só quem tem função no app (administradores, desenvolvedores, testadores) consegue conectar.</li>
          </ol>
          <Copiar rotulo="Token de verificação do webhook" valor={cfg.verifyTokenApp} />
        </div>
        <div className="stack" style={{ alignContent: "start" }}>
          <Field label="ID do app" hint={st.meta_app_id ? "salvo" : "só números"}><input className="input" value={f.metaAppId} onChange={set("metaAppId")} inputMode="numeric" placeholder="ex.: 2162764627675183" /></Field>
          <Field label="Chave secreta do app" hint={st.meta_app_secret ? "salva — deixe vazio para manter" : "fica cifrada"}><input className="input" type="password" value={f.metaAppSecret} onChange={set("metaAppSecret")} autoComplete="off" /></Field>
          <Field label="ID da configuração do Instagram" hint={st.meta_config_ig ? "salvo" : "login unificado"}><input className="input" value={f.configIg} onChange={set("configIg")} inputMode="numeric" /></Field>
          <details>
            <summary className="small" style={{ cursor: "pointer" }}>Opcional: Facebook (Messenger), WhatsApp oficial e app antigo do Instagram</summary>
            <div className="stack" style={{ marginTop: 10 }}>
              <Field label="ID da configuração de Páginas" hint="Login do Facebook para Empresas"><input className="input" value={f.configPages} onChange={set("configPages")} inputMode="numeric" /></Field>
              <Field label="ID da configuração do WhatsApp" hint="Cadastro incorporado"><input className="input" value={f.configWa} onChange={set("configWa")} inputMode="numeric" /></Field>
              <Field label="ID do app do Instagram" hint={st.ig_app_id ? "salvo (só apps antigos)" : "só apps antigos"}><input className="input" value={f.igAppId} onChange={set("igAppId")} inputMode="numeric" /></Field>
              <Field label="Chave secreta do app do Instagram" hint={st.ig_app_secret ? "salva" : "só apps antigos"}><input className="input" type="password" value={f.igAppSecret} onChange={set("igAppSecret")} autoComplete="off" /></Field>
              <Copiar rotulo="URL do webhook (Página)" valor={cfg.webhookMeta.facebook} />
            </div>
          </details>
          {erro && <p className="field-error" role="alert">{erro}</p>}
        </div>
      </div>
    </Dialog>
  );
}
export { AiProvider as Provedor } from "./ai-provider";
