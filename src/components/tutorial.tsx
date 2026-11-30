"use client";
// Mini tutorial animado com o mascote: aparece para contas novas e de teste (e pode ser revisto no menu da conta).
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useStore } from "@/lib/store";
import { pastaMascote, useMascote } from "./mascote-pessoa";

interface Passo { pose: string; titulo: string; texto: string; ir?: { href: string; rotulo: string } }

const PASSOS: Passo[] = [
  { pose: "acenando", titulo: "Oi! Eu sou o Brave", texto: "Vou te mostrar em 1 minuto como o Brave CRM ajuda você a atender, agendar e trazer clientes de volta — sem esquecer ninguém." },
  { pose: "apontando", titulo: "Comece pelas Notificações", texto: "Tudo o que precisa da sua atenção aparece no sino lá em cima: pedidos de horário, agenda do dia, tarefas atrasadas, chamadas e alertas da IA.", ir: { href: "/notificacoes", rotulo: "Ver notificações" } },
  { pose: "andando", titulo: "Conversas com IA", texto: "WhatsApp, Instagram e Facebook numa tela só. A IA responde, marca o lead como quente ou frio e, quando o cliente pede um horário, é só clicar em “Agendar este dia e hora”.", ir: { href: "/chat", rotulo: "Abrir conversas" } },
  { pose: "correndo", titulo: "Funil comercial", texto: "Cada contato vira uma oportunidade. Arraste os cartões entre as etapas — a IA também move sozinha conforme a conversa avança.", ir: { href: "/funil", rotulo: "Ver o funil" } },
  { pose: "sentado", titulo: "Agenda organizada", texto: "Veja o dia, a semana ou o mês. Marque férias e folgas em “Indisponibilidade” — a IA não oferece esses horários aos clientes.", ir: { href: "/agenda", rotulo: "Abrir a agenda" } },
  { pose: "bracos-cruzados", titulo: "Ninguém fica esquecido", texto: "Ao concluir um atendimento, o retorno se agenda sozinho em Follow-ups. Na Carteira você vê quem está sumido e dispara campanhas.", ir: { href: "/follow-ups", rotulo: "Ver retornos" } },
  { pose: "em-pe-34", titulo: "Deixe do seu jeito", texto: "Em Configurações, preencha os Dados da empresa (a IA usa no atendimento), conecte seus Canais e ligue os Recursos que quiser, como lembrete com confirmação.", ir: { href: "/configuracoes?aba=dados", rotulo: "Preencher dados" } },
  { pose: "pulando", titulo: "Agora, vamos configurar!", texto: "Em seguida abro uma janela rapidinha para você escolher o tipo do seu negócio, cadastrar seus dados e serviços e conectar o WhatsApp. Para rever este tutorial, clique na sua foto e escolha “Tutorial”." },
];

const chave = (email: string) => `bravecrm-tutorial:${email}`;

export function abrirTutorial() { window.dispatchEvent(new Event("bravecrm-tutorial")); }

export function Tutorial() {
  const s = useStore();
  const router = useRouter();
  const email = s.session?.email ?? "";
  const [aberto, setAberto] = useState(false);
  const [i, setI] = useState(0);
  const tipoMascote = useMascote();
  const pasta = pastaMascote(tipoMascote);

  useEffect(() => {
    if (!email || !s.data) return;
    const ouvir = () => { setI(0); setAberto(true); };
    window.addEventListener("bravecrm-tutorial", ouvir);
    const criada = new Date(s.data.company.criadoEm).getTime();
    const nova = Number.isFinite(criada) && Date.now() - criada < 30 * 86_400_000;
    if (!localStorage.getItem(chave(email)) && (s.conta.testeExpiraEm || nova)) {
      const t = setTimeout(() => setAberto(true), 1200); // depois das novidades
      return () => { clearTimeout(t); window.removeEventListener("bravecrm-tutorial", ouvir); };
    }
    return () => window.removeEventListener("bravecrm-tutorial", ouvir);
  }, [email, s.data, s.conta.testeExpiraEm]);

  useEffect(() => {
    if (!aberto) return;
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") fechar();
      if (e.key === "ArrowRight") setI((x) => Math.min(PASSOS.length - 1, x + 1));
      if (e.key === "ArrowLeft") setI((x) => Math.max(0, x - 1));
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aberto]);

  if (!aberto || typeof document === "undefined") return null;
  function fechar() { localStorage.setItem(chave(email), new Date().toISOString()); setAberto(false); window.dispatchEvent(new Event("bravecrm-tutorial-fim")); }
  const p = PASSOS[i]!;
  const ultimo = i === PASSOS.length - 1;
  return createPortal(
    <div className="tut-fundo" role="dialog" aria-modal="true" aria-label="Tutorial do Brave CRM">
      <div className="tut-card">
        <button className="icon-btn sm tut-fechar" onClick={fechar} aria-label="Fechar tutorial">✕</button>
        <div className="tut-palco" key={`p${i}`}>
          <span className="tut-sombra" aria-hidden="true" />
          <img className="tut-mascote" src={`${pasta}/${p.pose}.png`} alt="" />
        </div>
        <div className="tut-texto" key={`t${i}`} aria-live="polite">
          <span className="eyebrow">Passo {i + 1} de {PASSOS.length}</span>
          <h2>{i === 0 && tipoMascote === "f" ? "Oi! Eu sou a Brave" : p.titulo}</h2>
          <p>{p.texto}</p>
          {p.ir && <button className="link-btn" onClick={() => { fechar(); router.push(p.ir!.href); }}>{p.ir.rotulo} →</button>}
        </div>
        <div className="tut-pontos" role="tablist" aria-label="Passos">
          {PASSOS.map((x, k) => <button key={x.titulo} role="tab" aria-selected={k === i} aria-label={`Passo ${k + 1}`} onClick={() => setI(k)} />)}
        </div>
        <div className="tut-acoes">
          {i > 0 ? <button className="btn btn-ghost" onClick={() => setI(i - 1)}>Voltar</button> : <button className="btn btn-ghost" onClick={fechar}>Pular</button>}
          <button className="btn btn-primary" onClick={() => (ultimo ? fechar() : setI(i + 1))}>{ultimo ? "Começar a usar" : "Próximo"}</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
