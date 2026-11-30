"use client";
// Conta válida sem negócio: cria o primeiro negócio (a pessoa vira Dona) sem precisar de outro cadastro.
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { I } from "@/components/icons";
import { useStore } from "@/lib/store";
import { CADASTRO_ABERTO } from "@/lib/cadastro";

const SEGMENTOS = ["Estética", "Salão de beleza", "Barbearia", "Clínica", "Odontologia", "Estúdio de tatuagem e piercing", "Academia", "Consultoria", "Loja", "Outro"];

export default function Comecar() {
  const s = useStore();
  const router = useRouter();
  const [nome, setNome] = useState("");
  const [empresa, setEmpresa] = useState("");
  const [segmento, setSegmento] = useState("Estética");
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(false);

  useEffect(() => {
    if (!s.ready) return;
    if (s.session) router.replace("/painel");
    else if (!s.semEmpresa) router.replace("/entrar");
    else if (!nome) setNome(s.semEmpresa.nome);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.ready, s.session, s.semEmpresa, router]);

  async function criar(e: React.FormEvent) {
    e.preventDefault();
    setErro("");
    if (nome.trim().split(/\s+/).length < 2) return setErro("Digite seu nome e sobrenome.");
    if (empresa.trim().length < 2) return setErro("Digite o nome do seu negócio.");
    setCarregando(true);
    try { await s.createCompany(empresa, segmento, nome); router.replace("/painel"); }
    catch (err) { setErro((err as Error).message); setCarregando(false); }
  }

  if (!CADASTRO_ABERTO) {
    return (
      <div className="login" style={{ gridTemplateColumns: "1fr" }}>
        <section className="login-form">
          <div className="stack" style={{ width: "min(420px, 100%)" }}>
            <img src="/brand/assinatura-clara.svg" alt="Brave CRM" style={{ height: 34, marginBottom: 12 }} />
            <h1>Acesso por convite.</h1>
            <p className="muted">Você entrou como <b style={{ color: "inherit" }}>{s.semEmpresa?.email}</b>, mas esta conta não faz parte de nenhuma empresa no Brave CRM. Novos cadastros estão temporariamente fechados.</p>
            <p className="small muted">Se você trabalha numa empresa que já usa o Brave, peça ao responsável para adicionar este e-mail em Configurações → Empresa e equipe, e depois entre de novo.</p>
            <button className="btn btn-primary" onClick={() => { s.logout(); router.replace("/entrar"); }}>Voltar para o login</button>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="login" style={{ gridTemplateColumns: "1fr" }}>
      <section className="login-form">
        <form onSubmit={criar} noValidate style={{ width: "min(420px, 100%)" }}>
          <img src="/brand/assinatura-clara.svg" alt="Brave CRM" style={{ height: 34, marginBottom: 12 }} />
          <div>
            <p className="eyebrow" style={{ color: "var(--iris)" }}>Quase lá</p>
            <h1 style={{ marginTop: 10 }}>Crie seu negócio.</h1>
            <p className="muted" style={{ marginTop: 10 }}>Você entrou como <b style={{ color: "inherit" }}>{s.semEmpresa?.email}</b>, mas esta conta ainda não tem um negócio. Crie o seu agora — você será Dono(a) e só verá os seus dados.</p>
          </div>
          <label className="field"><span>Seu nome completo</span><input className="input" value={nome} onChange={(e) => setNome(e.target.value)} autoComplete="name" /></label>
          <label className="field"><span>Nome do negócio</span><input className="input" value={empresa} onChange={(e) => setEmpresa(e.target.value)} placeholder="Ex.: Studio Aurora" autoFocus /></label>
          <label className="field"><span>Segmento</span><select className="input" value={segmento} onChange={(e) => setSegmento(e.target.value)}>{SEGMENTOS.map((x) => <option key={x}>{x}</option>)}</select></label>
          {erro && <p className="field-error" role="alert">{erro}</p>}
          <button className="btn btn-primary" style={{ justifyContent: "space-between" }} disabled={carregando}>{carregando ? "Criando seu espaço…" : "Criar meu negócio"} <I.arrow size={18} /></button>
          <p className="small muted" style={{ textAlign: "center" }}>Foi convidado para a equipe de alguém? Peça ao Dono para adicionar este e-mail em Configurações → Empresa e equipe, e depois <button type="button" className="link-btn" onClick={() => { s.logout(); router.replace("/entrar"); }}>entre de novo</button>.</p>
        </form>
      </section>
    </div>
  );
}
