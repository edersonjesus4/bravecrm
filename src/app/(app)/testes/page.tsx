"use client";
// Contas de teste (só o administrador da plataforma vê). Cada conta ganha um negócio fictício próprio,
// isolado dos clientes reais, e perde o acesso no fim do prazo.
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useStore } from "@/lib/store";
import { I } from "@/components/icons";
import { Empty } from "@/components/ui";
import { Copy, RefreshCw } from "lucide-react";

interface Conta { userId: string; nome: string; email: string; expiresAt: string; createdAt: string; ativo: boolean; ultimoAcesso: string | null }

const NOMES = ["Ana Teste", "Bruno Demo", "Carla Avaliação", "Diego Visitante", "Elisa Teste", "Fábio Demo"];
function sugestao() {
  const n = Math.floor(Math.random() * 9000 + 1000);
  const letras = "abcdefghjkmnpqrstuvwxyz";
  const senha = Array.from({ length: 6 }, () => letras[Math.floor(Math.random() * letras.length)]).join("") + Math.floor(Math.random() * 90 + 10);
  return { nome: NOMES[Math.floor(Math.random() * NOMES.length)]!, email: `teste${n}@bravecrm.test`, senha };
}

export default function ContasTeste() {
  const s = useStore();
  const router = useRouter();
  const [contas, setContas] = useState<Conta[] | null>(null);
  const [form, setForm] = useState(() => ({ ...sugestao(), minutos: 60, negocio: "" }));
  const [erro, setErro] = useState("");
  const [criando, setCriando] = useState(false);
  const [criada, setCriada] = useState<{ email: string; senha: string; minutos: number } | null>(null);
  const [agora, setAgora] = useState(() => Date.now());

  useEffect(() => { if (s.ready && !s.conta.admin) router.replace("/painel"); }, [s.ready, s.conta.admin, router]);
  useEffect(() => { const t = setInterval(() => setAgora(Date.now()), 30_000); return () => clearInterval(t); }, []);

  const carregar = useCallback(async () => {
    const r = await fetch("/api/teste");
    const j = await r.json().catch(() => ({}));
    if (r.ok) setContas(j.contas ?? []); else setErro(j.error ?? "Não foi possível carregar.");
  }, []);
  useEffect(() => { if (s.conta.admin) void carregar(); }, [s.conta.admin, carregar]);

  async function criar(e: React.FormEvent) {
    e.preventDefault();
    setErro(""); setCriando(true);
    try {
      const r = await fetch("/api/teste", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...form, negocio: form.negocio || undefined }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error ?? "Não foi possível criar.");
      setCriada({ email: form.email, senha: form.senha, minutos: form.minutos });
      setForm({ ...sugestao(), minutos: form.minutos, negocio: "" });
      await carregar();
    } catch (err) { setErro((err as Error).message); }
    finally { setCriando(false); }
  }

  async function gerir(c: Conta, acao: "encerrar" | "prorrogar" | "excluir") {
    if (acao === "excluir" && !confirm(`Excluir a conta de teste ${c.email}? O negócio fictício dela também será apagado.`)) return;
    const r = await fetch("/api/teste", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: c.userId, acao, minutos: 60 }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) s.toast(j.error ?? "Não foi possível concluir.", "err");
    else s.toast(acao === "encerrar" ? "Teste encerrado." : acao === "prorrogar" ? "Mais 1 hora adicionada." : "Conta de teste excluída.");
    await carregar();
  }

  const copiar = (texto: string) => { void navigator.clipboard?.writeText(texto); s.toast("Copiado."); };
  const restante = (iso: string) => { const m = Math.ceil((new Date(iso).getTime() - agora) / 60_000); return m <= 0 ? "Encerrado" : m > 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`; };

  if (!s.conta.admin) return null;
  return (
    <>
      <div className="page-head">
        <div><h1>Contas de teste</h1><p>Crie acessos temporários com dados fictícios para quem quer conhecer o Brave CRM. Os dados dos seus clientes reais nunca aparecem para essas contas.</p></div>
      </div>

      <div className="grid testes-grid">
        <form className="card stack" onSubmit={criar} aria-label="Nova conta de teste">
          <div className="card-head"><h2>Nova conta de teste</h2><button type="button" className="icon-btn sm" title="Gerar outros dados" aria-label="Gerar outros dados fictícios" onClick={() => setForm({ ...form, ...sugestao() })}><RefreshCw size={16} /></button></div>
          <label className="field"><span>Nome (fictício)</span><input className="input" value={form.nome} maxLength={80} onChange={(e) => setForm({ ...form, nome: e.target.value })} required /></label>
          <label className="field"><span>E-mail de acesso (pode ser inventado)</span><input className="input" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required /></label>
          <label className="field"><span>Senha</span><input className="input" value={form.senha} minLength={8} onChange={(e) => setForm({ ...form, senha: e.target.value })} required /></label>
          <div className="grid g-2" style={{ gap: 10 }}>
            <label className="field"><span>Duração</span><select className="input" value={form.minutos} onChange={(e) => setForm({ ...form, minutos: Number(e.target.value) })}>{[30, 60, 120, 240, 1440].map((m) => <option key={m} value={m}>{m < 60 ? `${m} min` : m === 1440 ? "24 horas" : `${m / 60} hora${m > 60 ? "s" : ""}`}</option>)}</select></label>
            <label className="field"><span>Nome do negócio (opcional)</span><input className="input" value={form.negocio} maxLength={80} placeholder="Espaço Aurora (teste)" onChange={(e) => setForm({ ...form, negocio: e.target.value })} /></label>
          </div>
          <p className="small muted">A conta já vem com clientes, funil, agenda, lembretes, conversas, campanha e produção fictícios. Ela não conecta WhatsApp, não grava chaves de IA e não adiciona pessoas.</p>
          {erro && <p className="chip err" role="alert" style={{ height: "auto", padding: 10 }}>{erro}</p>}
          <button className="btn btn-primary" disabled={criando}><I.plus size={16} /> {criando ? "Criando…" : "Criar conta de teste"}</button>
          {criada && (
            <div className="teste-criada" role="status">
              <b>Conta criada! Envie estes dados para quem vai testar:</b>
              <code>Site: {typeof location !== "undefined" ? location.origin : ""}/entrar{"\n"}E-mail: {criada.email}{"\n"}Senha: {criada.senha}{"\n"}Válido por: {criada.minutos} min a partir de agora</code>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => copiar(`Brave CRM — acesso de teste\nSite: ${location.origin}/entrar\nE-mail: ${criada.email}\nSenha: ${criada.senha}\nVálido por ${criada.minutos} minutos.`)}><Copy size={15} /> Copiar dados de acesso</button>
            </div>
          )}
        </form>

        <section className="card">
          <div className="card-head"><h2>Contas criadas</h2><button className="icon-btn sm" onClick={() => void carregar()} aria-label="Atualizar lista"><RefreshCw size={16} /></button></div>
          <div className="list">
            {(contas ?? []).map((c) => {
              const ativo = new Date(c.expiresAt).getTime() > agora;
              return (
                <div key={c.userId} className="list-row teste-row">
                  <div style={{ minWidth: 0 }}>
                    <b>{c.nome}</b> <span className={`chip ${ativo ? "ok" : ""}`} style={{ height: 22 }}>{ativo ? `Ativa · ${restante(c.expiresAt)}` : "Encerrada"}</span>
                    <span className="small muted" style={{ display: "block", overflow: "hidden", textOverflow: "ellipsis" }}>{c.email} · criada {new Date(c.createdAt).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}{c.ultimoAcesso ? ` · último acesso ${new Date(c.ultimoAcesso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}` : " · ainda não entrou"}</span>
                  </div>
                  <div className="row wrap" style={{ gap: 6, justifyContent: "flex-end" }}>
                    <button className="btn btn-ghost btn-sm" onClick={() => gerir(c, "prorrogar")}>+1 hora</button>
                    {ativo && <button className="btn btn-ghost btn-sm" onClick={() => gerir(c, "encerrar")}>Encerrar agora</button>}
                    <button className="icon-btn sm" onClick={() => gerir(c, "excluir")} aria-label={`Excluir ${c.email}`}><I.trash size={16} /></button>
                  </div>
                </div>
              );
            })}
            {contas && !contas.length && <Empty titulo="Nenhuma conta de teste ainda" texto="Crie a primeira ao lado." />}
            {!contas && <p className="small muted">Carregando…</p>}
          </div>
        </section>
      </div>
    </>
  );
}
