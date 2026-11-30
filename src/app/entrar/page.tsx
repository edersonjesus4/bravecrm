"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { I, InstagramLogo, WhatsAppLogo } from "@/components/icons";
import { useStore } from "@/lib/store";
import { Mascote, type EstadoExterno } from "@/components/mascote";
import { CADASTRO_ABERTO } from "@/lib/cadastro";
import { MascoteDaPessoa, mascotePorEmail, type TipoMascote } from "@/components/mascote-pessoa";
import { Flame } from "lucide-react";

type Etapa = "email" | "recuperar" | "enviado" | "cadastro" | "confirmar";

const SEGMENTOS = ["Estética", "Salão de beleza", "Barbearia", "Clínica", "Odontologia", "Estúdio de tatuagem e piercing", "Academia", "Consultoria", "Loja", "Outro"];

function Cadastro({ onVoltar, onConfirmar }: { onVoltar(): void; onConfirmar(email: string): void }) {
  const s = useStore();
  const router = useRouter();
  const [f, setF] = useState({ nome: "", empresa: "", segmento: "Estética", email: "", senha: "", conf: "" });
  const [ver, setVer] = useState(false);
  const [aceite, setAceite] = useState(false);
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  async function criar(e: React.FormEvent) {
    e.preventDefault();
    setErro("");
    if (f.nome.trim().split(/\s+/).length < 2) return setErro("Digite seu nome e sobrenome.");
    if (f.empresa.trim().length < 2) return setErro("Digite o nome do seu negócio.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) return setErro("Digite um e-mail no formato nome@dominio.com");
    if (f.senha.length < 8 || !/\d/.test(f.senha) || !/[a-zA-Z]/.test(f.senha)) return setErro("A senha precisa de 8 caracteres, com letras e números.");
    if (f.senha !== f.conf) return setErro("As senhas não conferem.");
    if (!aceite) return setErro("Confirme que você é responsável pelos dados que vai cadastrar.");
    setCarregando(true);
    try {
      const r = await s.signUp({ nome: f.nome, empresa: f.empresa, segmento: f.segmento, email: f.email, senha: f.senha });
      if (r === "logado") router.replace("/painel");
      else onConfirmar(f.email.trim());
    } catch (err) { setErro((err as Error).message); }
    setCarregando(false);
  }

  return (
    <form onSubmit={criar} noValidate>
      <div>
        <p className="eyebrow" style={{ color: "var(--iris)" }}>Novo negócio</p>
        <h1 style={{ marginTop: 10 }}>Crie sua conta.</h1>
        <p className="muted" style={{ marginTop: 10 }}>Você será dono(a) de um espaço só seu. Ninguém mais vê seus dados, a não ser quem você cadastrar na equipe.</p>
      </div>
      <label className="field"><span>Seu nome completo</span><input className="input" value={f.nome} onChange={set("nome")} autoComplete="name" autoFocus /></label>
      <label className="field"><span>Nome do negócio</span><input className="input" value={f.empresa} onChange={set("empresa")} autoComplete="organization" placeholder="Ex.: Studio Aurora" /></label>
      <label className="field"><span>Segmento</span>
        <select className="input" value={f.segmento} onChange={set("segmento")}>{SEGMENTOS.map((x) => <option key={x}>{x}</option>)}</select>
      </label>
      <label className="field"><span>E-mail</span><input className="input" type="email" value={f.email} onChange={set("email")} autoComplete="email" /></label>
      <label className="field"><span>Senha</span>
        <div className="pw-wrap">
          <input className="input" type={ver ? "text" : "password"} value={f.senha} onChange={set("senha")} autoComplete="new-password" />
          <button type="button" onClick={() => setVer(!ver)} aria-label={ver ? "Ocultar senha" : "Mostrar senha"} aria-pressed={ver}>{ver ? <I.eyeOff size={20} /> : <I.eye size={20} />}</button>
        </div>
      </label>
      <label className="field"><span>Repita a senha</span><input className="input" type={ver ? "text" : "password"} value={f.conf} onChange={set("conf")} autoComplete="new-password" /></label>
      <label className="check small"><input type="checkbox" checked={aceite} onChange={(e) => setAceite(e.target.checked)} /> Sou responsável pelos dados dos meus clientes e vou cadastrá-los conforme a LGPD.</label>
      {erro && <p className="field-error" role="alert">{erro}</p>}
      <button className="btn btn-primary" style={{ justifyContent: "space-between" }} disabled={carregando}>{carregando ? "Criando seu espaço…" : "Criar conta e negócio"} <I.arrow size={18} /></button>
      <p className="small muted" style={{ textAlign: "center" }}>Já tem conta? <button type="button" className="link-btn" onClick={onVoltar}>Entrar</button></p>
    </form>
  );
}

function GoogleLogo({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

function BotaoGoogle({ texto, onErro }: { texto: string; onErro(m: string): void }) {
  const s = useStore();
  const [abrindo, setAbrindo] = useState(false);
  return (
    <button type="button" className="btn btn-google" disabled={abrindo} onClick={async () => { setAbrindo(true); const e = await s.signInWithGoogle(); if (e) { onErro(e); setAbrindo(false); } }}>
      <GoogleLogo /> {abrindo ? "Abrindo o Google…" : texto}
    </button>
  );
}

// Diferenciais do Brave CRM: a ordem muda a cada visita e os destaques giram sozinhos.
// Ao lançar algo muito bom, acrescente aqui também (vitrine para clientes novos).
const SLIDES = [
  { titulo: "Suas redes e avaliações num painel", texto: "Alcance, interações e postagens do Instagram e Facebook, e as avaliações do Google para responder sem sair do CRM." },
  { titulo: "Atendimento que não para", texto: "A IA responde no WhatsApp, marca o lead como quente ou frio e você confirma o horário com um clique." },
  { titulo: "WhatsApp, Instagram e Facebook juntos", texto: "Todas as conversas numa tela só. Conecte o Instagram com um clique e responda o Direct por aqui." },
  { titulo: "Agendou? O cliente já sabe", texto: "Um clique em “Agendar este dia e hora” e a assistente envia a confirmação com dia, hora e serviço." },
  { titulo: "Retornos que se agendam sozinhos", texto: "Concluiu o atendimento? O Brave já cria o retorno de cada serviço no prazo certo. Nenhum cliente esquecido." },
  { titulo: "A IA avisa quando algo não vai bem", texto: "Cliente reclamando ou relatando um problema vira alerta na hora, para sua equipe agir rápido." },
  { titulo: "Seu cliente agenda sozinho", texto: "Link de agendamento online com horários livres de verdade — coloque na bio do Instagram e receba agendamentos 24h." },
  { titulo: "Poste e agende nas redes", texto: "Feed, Reels e Stories no Instagram, Facebook e status do WhatsApp, com calendário, prévia e legenda feita pela IA." },
  { titulo: "Cobrança em um clique", texto: "Pix, cartão e boleto na mesma mensagem, mensalidades automáticas e o controle do que falta receber." },
  { titulo: "Pix com sinal, sem complicação", texto: "Código Pix copia e cola com QR Code no valor certo, sinal para garantir o horário e controle do que falta receber." },
  { titulo: "Feito para qualquer negócio", texto: "Estética, clínica, agência, loja, cursos ou serviços: o Brave se adapta ao seu jeito de vender e atender." },
  { titulo: "Menos faltas na agenda", texto: "Lembrete automático no WhatsApp: o cliente responde 1 e o horário já fica confirmado na agenda." },
  { titulo: "Clientes satisfeitos viram avaliações", texto: "Pesquisa de satisfação depois do atendimento e convite para avaliar no Google para quem amou." },
  { titulo: "Números que ajudam a decidir", texto: "Relatórios de origem dos clientes, conversão por canal, ticket médio, retorno e satisfação." },
  { titulo: "Seu dia resumido no WhatsApp", texto: "Todo dia cedo: agenda, alertas, clientes novos, desistências e as dúvidas que a IA não respondeu." },
  { titulo: "Tudo o que importa, num só lugar", texto: "Notificações com pedidos de horário, agenda do dia, tarefas atrasadas, chamadas perdidas e clientes sumidos." },
  { titulo: "Ligou no WhatsApp? Aparece na tela", texto: "Chamadas de voz e vídeo aparecem no Brave com o nome do cliente. Recuse ou atenda no celular." },
  { titulo: "Clientes de volta", texto: "Veja há quantos dias cada cliente está sem atendimento e dispare campanhas no horário certo, um contato por vez." },
  { titulo: "Agenda e funil conectados", texto: "Pediu horário na conversa? Vai para a agenda e para o funil, sem digitar nada de novo." },
  { titulo: "Certificados em segundos", texto: "Modelos prontos para cursos e procedimentos, com o nome do cliente, em PDF A4 para imprimir ou enviar." },
  { titulo: "Funciona até em aparelho antigo", texto: "Versão leve para tablets e celulares antigos, como o iPad mini 1, com os mesmos dados da versão completa." },
];

/** Painel ilustrado do login: mascote interativo, cartões flutuantes e frases da marca. */
function PainelArte({ humor, tipo }: { humor: EstadoExterno; tipo: TipoMascote }) {
  const [slide, setSlide] = useState(0);
  // Começa num destaque diferente a cada visita.
  useEffect(() => { setSlide(Math.floor(Math.random() * SLIDES.length)); }, []);
  useEffect(() => { const t = setInterval(() => setSlide((x) => (x + 1) % SLIDES.length), 6000); return () => clearInterval(t); }, []);
  return (
    <section className="login-art">
      <div className="login-palco">
        <svg className="login-rabisco" viewBox="0 0 420 260" aria-hidden="true"><path d="M30 210 C 10 120, 90 40, 150 80 S 210 10, 260 60 S 360 30, 380 110 S 330 230, 300 200" fill="none" strokeWidth="3" strokeLinecap="round" strokeDasharray="2 10" /></svg>
        <div className="login-bolha b1" aria-hidden="true"><WhatsAppLogo size={22} /></div>
        <div className="login-bolha b2" aria-hidden="true"><InstagramLogo size={22} /></div>
        <div className="login-cartao" aria-hidden="true">
          <span className="small muted">Agenda de hoje</span>
          <b>6 atendimentos</b>
          <span className="row" style={{ gap: 8, marginTop: 6 }}><span className="chip lime" style={{ height: 22, gap: 4 }}><Flame size={13} strokeWidth={2.2} aria-hidden="true" /> 3 leads quentes</span></span>
          <svg className="login-anel" viewBox="0 0 44 44"><circle cx="22" cy="22" r="18" /><circle className="v" cx="22" cy="22" r="18" strokeDasharray="95 113" /><text x="22" y="26" textAnchor="middle">84%</text></svg>
        </div>
        <div className="login-mascote" key={tipo}><MascoteDaPessoa estado={humor} tamanho={360} tipo={tipo} /></div>
      </div>
      <div className="login-legenda" aria-live="polite">
        <div className="login-dots" role="tablist" aria-label="Destaques">
          {SLIDES.map((x, i) => <button key={x.titulo} role="tab" aria-selected={slide === i} aria-label={x.titulo} onClick={() => setSlide(i)} />)}
        </div>
        <h2 key={slide}>{SLIDES[slide]!.titulo}</h2>
        <p key={`t${slide}`}>{SLIDES[slide]!.texto}</p>
      </div>
    </section>
  );
}

export default function Entrar() {
  const s = useStore();
  const router = useRouter();
  const [etapa, setEtapa] = useState<Etapa>("email");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [ver, setVer] = useState(false);
  const [manter, setManter] = useState(true);
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(false);
  const [senhaFoco, setSenhaFoco] = useState(false);
  const [reacao, setReacao] = useState<"erro" | "sucesso" | null>(null);
  // Expressão do mascote: reage ao formulário (tapa os olhos na senha, espia ao mostrar, etc.).
  const humor: EstadoExterno = reacao ?? (carregando ? "pensando" : senhaFoco ? (ver ? "espiando" : "senha") : "normal");
  const [aviso, setAviso] = useState("");
  // Mascote muda conforme o e-mail digitado (masculino ou feminino).
  const [tipoMascote, setTipoMascote] = useState<TipoMascote>("m");
  useEffect(() => {
    const e = email.trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(e)) return;
    const local = mascotePorEmail(e);
    if (local) { setTipoMascote(local); return; }
    if (!s.remote) return;
    const t = setTimeout(() => { void fetch(`/api/mascote?email=${encodeURIComponent(e)}`).then((r) => r.json()).then((j) => setTipoMascote(j.mascote === "f" ? "f" : "m")).catch(() => null); }, 600);
    return () => clearTimeout(t);
  }, [email, s.remote]);
  useEffect(() => { if (location.search.includes("teste=fim")) setAviso("Seu período de teste terminou. Obrigado por conhecer o Brave CRM!"); }, []);
  useEffect(() => { if (erro) { setReacao("erro"); const t = setTimeout(() => setReacao(null), 2600); return () => clearTimeout(t); } }, [erro]);

  useEffect(() => {
    if (s.ready && s.session) router.replace("/painel");
    else if (s.ready && s.semEmpresa) router.replace("/comecar");
  }, [s.ready, s.session, s.semEmpresa, router]);

  async function entrar(e: React.FormEvent) {
    e.preventDefault();
    setErro("");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setErro("Digite um e-mail no formato nome@dominio.com");
    if (!senha) return setErro("Digite sua senha.");
    setCarregando(true);
    let ok = false;
    try { ok = await s.login(email, senha, manter); }
    catch (err) { setCarregando(false); return setErro((err as Error).message); }
    setCarregando(false);
    // Mensagem única: não revela se o e-mail está cadastrado.
    if (!ok) return setErro("E-mail ou senha incorretos. Confira e tente novamente.");
    setReacao("sucesso");
    setTimeout(() => router.replace("/painel"), 700);
  }

  async function recuperar(e: React.FormEvent) {
    e.preventDefault();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setErro("Digite um e-mail no formato nome@dominio.com");
    setCarregando(true);
    await s.requestPasswordReset(email);
    setCarregando(false);
    setEtapa("enviado");
  }

  return (
    <div className="login" style={{ position: "relative" }}>
      <button type="button" className="icon-btn login-tema" onClick={() => s.setTheme(s.theme === "dark" ? "light" : "dark")} aria-label={s.theme === "dark" ? "Usar tema claro" : "Usar tema escuro"}>
        {s.theme === "dark" ? <I.sun size={18} /> : <I.moon size={18} />}
      </button>

      <section className="login-form">
        <div className="login-marca">
          <img className="marca-clara" src="/brand/assinatura-clara.svg" alt="Brave CRM" />
          <img className="marca-escura" src="/brand/assinatura-escura.svg" alt="Brave CRM" />
        </div>
        <div className="login-caixa">
          <div className="mascote-mobile" key={tipoMascote}><div style={{ width: 170 }}><MascoteDaPessoa estado={humor} tamanho={170} tipo={tipoMascote} /></div></div>
          {etapa === "email" && (
            <form onSubmit={entrar} noValidate>
              <div style={{ textAlign: "center" }}>
                <h1>Boas-vindas de volta!</h1>
                <p className="muted" style={{ marginTop: 10 }}>{s.remote ? "Organize conversas, agenda e clientes em um só lugar." : "Brave CRM · demonstração"}</p>
              </div>
              {aviso && <p className="chip iris" role="status" style={{ height: "auto", padding: 12, borderRadius: 12, justifyContent: "center", textAlign: "center" }}>{aviso}</p>}
              <label className="field"><span className="sr-only">E-mail</span>
                <input className="input input-pill" type="email" placeholder="E-mail" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={!!erro} aria-describedby="erro" autoFocus />
              </label>
              <label className="field"><span className="sr-only">Senha</span>
                <div className="pw-wrap">
                  <input className="input input-pill" type={ver ? "text" : "password"} placeholder="Senha" autoComplete="current-password" value={senha} onChange={(e) => setSenha(e.target.value)} aria-invalid={!!erro} aria-describedby="erro"
                    onFocus={() => setSenhaFoco(true)} onBlur={(e) => { if (!e.currentTarget.parentElement?.contains(e.relatedTarget as Node)) setSenhaFoco(false); }} />
                  <button type="button" onClick={() => setVer((v) => !v)} aria-label={ver ? "Ocultar senha" : "Mostrar senha"} aria-pressed={ver}>{ver ? <I.eyeOff size={20} /> : <I.eye size={20} />}</button>
                </div>
              </label>
              <div className="row between">
                <label className="check small"><input type="checkbox" checked={manter} onChange={(e) => setManter(e.target.checked)} /> Manter conectado</label>
                <button type="button" className="link-btn small" onClick={() => { setEtapa("recuperar"); setErro(""); }}>Esqueci a senha</button>
              </div>
              {erro && <p id="erro" className="field-error" role="alert">{erro}</p>}
              <button className="btn btn-entrar" disabled={carregando}>{carregando ? "Entrando…" : "Entrar"}</button>
              {!s.remote && <p className="small muted" style={{ textAlign: "center" }}>Demonstração: ana@aurora.example · senha demo1234</p>}
              <div className="login-ou"><span>ou continue com</span></div>
              <BotaoGoogle texto="Continuar com Google" onErro={setErro} />
              {CADASTRO_ABERTO && <p className="small muted" style={{ textAlign: "center" }}>Ainda não usa o Brave CRM? <button type="button" className="link-btn" onClick={() => { setErro(""); setEtapa("cadastro"); }}>Criar conta grátis</button></p>}
              <p className="small muted" style={{ textAlign: "center" }}>Aparelho antigo (ex.: iPad mini 1)? <a className="link-btn" href="/leve/entrar">Use a versão leve</a></p>
            </form>
          )}

          {etapa === "recuperar" && (
            <form onSubmit={recuperar} noValidate>
              <div><h1>Recuperar senha</h1><p className="muted" style={{ marginTop: 10 }}>Enviaremos um link para criar uma nova senha.</p></div>
              <label className="field"><span>E-mail</span><input className="input input-pill" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" /></label>
              {erro && <p className="field-error" role="alert">{erro}</p>}
              <button className="btn btn-entrar" disabled={carregando}>{carregando ? "Enviando…" : "Enviar link"}</button>
              <button type="button" className="link-btn" onClick={() => setEtapa("email")}>Voltar</button>
            </form>
          )}

          {etapa === "cadastro" && CADASTRO_ABERTO && (
            <>
              <Cadastro onVoltar={() => setEtapa("email")} onConfirmar={(em) => { setEmail(em); setEtapa("confirmar"); }} />
              <div className="login-ou" style={{ marginTop: 16 }}><span>ou</span></div>
              <BotaoGoogle texto="Criar conta com Google" onErro={setErro} />
              {erro && <p className="field-error" role="alert" style={{ marginTop: 8 }}>{erro}</p>}
            </>
          )}

          {etapa === "confirmar" && (
            <div className="stack" role="status" style={{ animation: "rise .6s var(--ease) both" }}>
              <h1>Confirme seu e-mail.</h1>
              <p className="muted">Enviamos um link para <b style={{ color: "inherit" }}>{email}</b>. Abra o e-mail, clique no link e depois entre com sua senha: seu negócio será criado no primeiro acesso.</p>
              <p className="small muted">Não chegou? Confira o spam.</p>
              <p className="small" style={{ color: "inherit", background: "rgba(127,127,127,.08)", padding: 12, borderRadius: 12 }}>
                <b>Já tinha conta com este e-mail?</b> Nesse caso nenhuma conta nova é criada e a senha que você acabou de digitar <b>não</b> vale. Entre com a sua senha de antes ou use “Esqueci a senha”. Ao entrar, você poderá criar o seu negócio.
              </p>
              <button className="btn btn-entrar" onClick={() => setEtapa("email")}>Ir para o login</button>
            </div>
          )}

          {etapa === "enviado" && (
            <div className="stack" role="status" style={{ animation: "rise .6s var(--ease) both" }}>
              <h1>Confira seu e-mail.</h1>
              <p className="muted">Se houver uma conta com esse endereço, você receberá um link em alguns minutos. Verifique também o spam.</p>
              <button className="btn btn-ghost" style={{ color: "inherit" }} onClick={() => setEtapa("email")}>Voltar ao início</button>
            </div>
          )}
        </div>
      </section>

      <PainelArte humor={humor} tipo={tipoMascote} />
    </div>
  );
}