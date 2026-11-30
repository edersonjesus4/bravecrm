"use client";
// Configuração inicial guiada (primeiro acesso): segmento, dados do negócio, serviços, horários, funil e canais.
import Link from "next/link";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useStore } from "@/lib/store";
import { uid } from "@/lib/domain";
import { SEGMENTOS, cap, modeloPorSegmento, termos as termosDe, type ModeloSegmento, type Termos } from "@/lib/segmentos";
import type { Availability, PerfilEmpresa } from "@/lib/types";
import { Camera, MessageCircle, Puzzle, Smartphone } from "lucide-react";
import { SegmentoIcone } from "./segmento-icone";
import { EscolherMascote, pastaMascote, useMascote, useSalvarMascote, type TipoMascote } from "./mascote-pessoa";

const DIAS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
const PASSOS = ["Seu negócio", "Dados", "Serviços", "Horários", "Funil", "Canais"];

export function abrirConfiguracaoInicial() { window.dispatchEvent(new Event("bravecrm-config-inicial")); }

export function ConfiguracaoInicial() {
  const s = useStore();
  const d = s.data;
  const [aberto, setAberto] = useState(false);
  const [i, setI] = useState(0);
  const podeConfigurar = s.can("servicos");

  useEffect(() => {
    if (!d || !podeConfigurar) return;
    const abrir = () => { setI(0); setAberto(true); };
    window.addEventListener("bravecrm-config-inicial", abrir);
    const fimTutorial = () => { if (!d.configuracaoInicial?.concluidaEm) { setI(0); setAberto(true); } };
    window.addEventListener("bravecrm-tutorial-fim", fimTutorial);
    // Já viu o tutorial antes, mas nunca configurou nem adiou (empresa nova): abre sozinho uma vez.
    const criada = new Date(d.company.criadoEm).getTime();
    const viuTutorial = s.session?.email && localStorage.getItem(`bravecrm-tutorial:${s.session.email}`);
    if (viuTutorial && !d.configuracaoInicial && (s.conta.testeExpiraEm || (Number.isFinite(criada) && Date.now() - criada < 30 * 86_400_000)) && !sessionStorage.getItem("bravecrm-cfg-vista")) {
      sessionStorage.setItem("bravecrm-cfg-vista", "1");
      setTimeout(abrir, 1500);
    }
    return () => { window.removeEventListener("bravecrm-config-inicial", abrir); window.removeEventListener("bravecrm-tutorial-fim", fimTutorial); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d?.company.id, d?.configuracaoInicial?.concluidaEm, podeConfigurar]);

  if (!aberto || !d || typeof document === "undefined") return null;
  return createPortal(<Assistente i={i} setI={setI} fechar={() => setAberto(false)} />, document.body);
}

function Assistente({ i, setI, fechar }: { i: number; setI(n: number): void; fechar(): void }) {
  const s = useStore();
  const d = s.data!;
  const [modelo, setModelo] = useState<ModeloSegmento>(() => modeloPorSegmento(d.segmentoModelo) ?? SEGMENTOS[0]!);
  const [nome, setNome] = useState(d.company.nome);
  const [t, setT] = useState<Termos>(() => termosDe(d));
  const [perfil, setPerfil] = useState<PerfilEmpresa>(() => ({ ...(d.perfilEmpresa ?? {}) }));
  const [servs, setServs] = useState(() => d.services.length
    ? d.services.map((x) => ({ id: x.id, nome: x.nome, preco: String(x.preco), duracaoMin: x.duracaoMin, retornoDias: x.retornoDias, usar: x.ativo, existente: true }))
    : modelo.exemplos.map((x) => ({ id: uid("sv"), nome: x.nome, preco: String(x.preco), duracaoMin: x.duracaoMin, retornoDias: x.retornoDias, usar: true, existente: false })));
  const [novoServ, setNovoServ] = useState("");
  const [horarios, setHorarios] = useState<Availability[]>(() => d.availability?.length ? d.availability.map((x) => ({ ...x })) : DIAS.map((_, k) => ({ diaSemana: k, inicio: "09:00", fim: "18:00", folga: k === 0 || k === 6 })));
  const temOportunidades = d.opportunities.some((o) => !o.arquivada);
  const [usarEtapas, setUsarEtapas] = useState(!temOportunidades);
  const [salvo, setSalvo] = useState(false);
  const mascoteAtual = useMascote();
  const [mascoteEscolhido, setMascoteEscolhido] = useState<TipoMascote | undefined>(() => (s.me && d.preferencias?.[s.me.id]?.mascote) || undefined);
  const salvarMascote = useSalvarMascote();

  function escolherModelo(m: ModeloSegmento) {
    setModelo(m);
    setT(m.termos);
    if (!servs.some((x) => x.existente)) setServs(m.exemplos.map((x) => ({ id: uid("sv"), nome: x.nome, preco: String(x.preco), duracaoMin: x.duracaoMin, retornoDias: x.retornoDias, usar: true, existente: false })));
  }

  function salvarTudo() {
    s.mutate("servicos", "Configuração inicial", `${modelo.nome} · ${nome}`, (x) => {
      x.company.nome = nome.trim() || x.company.nome;
      x.company.segmento = modelo.id === "outro" ? (x.company.segmento || "Negócio") : modelo.nome;
      x.segmentoModelo = modelo.id;
      x.termos = { ...t };
      const limpo: PerfilEmpresa = { ...(x.perfilEmpresa ?? {}) };
      for (const [k, v] of Object.entries(perfil)) { const val = String(v ?? "").trim(); if (val) (limpo as Record<string, string>)[k] = val.slice(0, 1500); }
      x.perfilEmpresa = limpo;
      // Serviços / produtos: atualiza os existentes e cria os novos marcados.
      for (const sv of servs) {
        const preco = Math.max(0, Number(String(sv.preco).replace(",", ".")) || 0);
        const atual = x.services.find((y) => y.id === sv.id);
        if (atual) Object.assign(atual, { nome: sv.nome.trim() || atual.nome, preco, ativo: sv.usar });
        else if (sv.usar && sv.nome.trim()) x.services.push({ id: sv.id, companyId: x.company.id, nome: sv.nome.trim().slice(0, 80), preco, duracaoMin: sv.duracaoMin || 60, ativo: true, retornoDias: sv.retornoDias });
      }
      x.availability = horarios.map((h) => ({ ...h }));
      x.retornoPadraoDias = modelo.retornoDias;
      // IA no jeito do segmento (sem apagar o que a pessoa já escreveu).
      x.aiBehavior = { ...x.aiBehavior, tom: x.aiBehavior.tom?.trim() && x.configuracaoInicial?.concluidaEm ? x.aiBehavior.tom : modelo.ia.tom, qualificacao: x.aiBehavior.qualificacao?.trim() && x.configuracaoInicial?.concluidaEm ? x.aiBehavior.qualificacao : modelo.ia.qualificacao };
      // Etapas do funil: só troca se não houver oportunidades em andamento.
      if (usarEtapas && !x.opportunities.some((o) => !o.arquivada)) {
        x.stages = modelo.etapas.map((e, k) => ({ id: uid("st"), companyId: x.company.id, nome: e.nome, ordem: k + 1, tipo: e.tipo, exigeMotivoPerda: e.tipo === "perda" }));
      }
      x.configuracaoInicial = { concluidaEm: new Date().toISOString() };
    }, "Tudo configurado! O Brave já está no jeito do seu negócio.");
    setSalvo(true);
    setI(5);
  }

  function adiar() {
    s.mutate("servicos", "Configuração inicial", "adiada", (x) => { x.configuracaoInicial = { ...x.configuracaoInicial, adiadaEm: new Date().toISOString() }; });
    fechar();
  }

  const set = (k: keyof PerfilEmpresa) => (e: React.ChangeEvent<HTMLInputElement>) => setPerfil({ ...perfil, [k]: e.target.value });

  return (
    <div className="tut-fundo" role="dialog" aria-modal="true" aria-label="Configuração inicial">
      <div className="tut-card cfg-card">
        <button className="icon-btn sm tut-fechar" onClick={adiar} aria-label="Fazer depois">✕</button>
        <div className="cfg-topo">
          <img src={`${pastaMascote(mascoteEscolhido ?? mascoteAtual)}/${["acenando", "em-pe-34", "apontando", "sentado", "correndo", "pulando"][i]}.png`} alt="" className="cfg-mascote" key={i} />
          <div><span className="eyebrow">Configuração inicial · {i + 1} de {PASSOS.length}</span><h2>{PASSOS[i]}</h2></div>
        </div>
        <div className="cfg-trilha" aria-hidden="true">{PASSOS.map((p, k) => <span key={p} className={k <= i ? "on" : ""} />)}</div>

        <div className="cfg-corpo" key={`c${i}`}>
          {i === 0 && (
            <>
              <div className="cfg-mascote-pergunta">
                <b>Quem vai te acompanhar no Brave?</b>
                <p className="muted small">Escolha o mascote que combina com você. Dá para trocar depois em Meu perfil.</p>
                <EscolherMascote valor={mascoteEscolhido ?? mascoteAtual} onChange={(t) => { setMascoteEscolhido(t); salvarMascote(t); }} />
              </div>
              <p className="muted small">Qual é o tipo do seu negócio? O Brave ajusta os nomes, o funil e o jeito da IA — e você pode personalizar tudo.</p>
              <label className="field"><span>Nome do negócio</span><input className="input" value={nome} onChange={(e) => setNome(e.target.value)} /></label>
              <div className="cfg-segmentos">
                {SEGMENTOS.map((m) => (
                  <button key={m.id} type="button" className={`cfg-seg${modelo.id === m.id ? " sel" : ""}`} onClick={() => escolherModelo(m)}>
                    <SegmentoIcone id={m.id} /><b>{m.nome}</b><small className="muted">{m.descricao}</small>
                  </button>
                ))}
              </div>
              <details className="cfg-termos"><summary>Como você chama… (opcional)</summary>
                <div className="grid g-2">
                  <label className="field"><span>Quem compra (singular / plural)</span><div className="row" style={{ gap: 6 }}><input className="input" value={t.cliente} onChange={(e) => setT({ ...t, cliente: e.target.value })} /><input className="input" value={t.clientes} onChange={(e) => setT({ ...t, clientes: e.target.value })} /></div></label>
                  <label className="field"><span>O que você vende (singular / plural)</span><div className="row" style={{ gap: 6 }}><input className="input" value={t.servico} onChange={(e) => setT({ ...t, servico: e.target.value })} /><input className="input" value={t.servicos} onChange={(e) => setT({ ...t, servicos: e.target.value })} /></div></label>
                  <label className="field"><span>O encontro com o cliente</span><input className="input" value={t.atendimento} onChange={(e) => setT({ ...t, atendimento: e.target.value })} /></label>
                  <label className="field"><span>O que se marca na agenda</span><input className="input" value={t.agendamento} onChange={(e) => setT({ ...t, agendamento: e.target.value })} /></label>
                </div>
              </details>
            </>
          )}
          {i === 1 && (
            <>
              <p className="muted small">A IA usa estes dados para responder seus {t.clientes}. Preencha o que souber — dá para completar depois em Configurações › Dados da empresa.</p>
              <div className="grid g-2">
                <label className="field"><span>WhatsApp / telefone de atendimento</span><input className="input" value={perfil.telefone ?? ""} onChange={set("telefone")} inputMode="tel" /></label>
                <label className="field"><span>Instagram</span><input className="input" value={perfil.instagram ?? ""} onChange={set("instagram")} placeholder="@seuperfil" /></label>
                <label className="field"><span>Endereço</span><input className="input" value={perfil.endereco ?? ""} onChange={set("endereco")} placeholder="Ou “atendimento online”" /></label>
                <label className="field"><span>Cidade / UF</span><input className="input" value={perfil.cidade ?? ""} onChange={set("cidade")} /></label>
                <label className="field"><span>Formas de pagamento</span><input className="input" value={perfil.formasPagamento ?? ""} onChange={set("formasPagamento")} placeholder="Pix, cartão, boleto…" /></label>
                <label className="field"><span>Site</span><input className="input" value={perfil.site ?? ""} onChange={set("site")} /></label>
              </div>
              <label className="field"><span>Conte em uma frase o que o seu negócio faz</span><input className="input" value={perfil.descricao ?? ""} onChange={set("descricao")} /></label>
            </>
          )}
          {i === 2 && (
            <>
              <p className="muted small">Seus {t.servicos} com preço e duração. Deixamos alguns exemplos do seu segmento — edite, desmarque ou adicione.</p>
              <div className="cfg-servs">
                {servs.map((sv, k) => (
                  <div key={sv.id} className="cfg-serv">
                    <input type="checkbox" checked={sv.usar} onChange={() => setServs(servs.map((y, j) => (j === k ? { ...y, usar: !y.usar } : y)))} aria-label={`Usar ${sv.nome}`} />
                    <input className="input" value={sv.nome} onChange={(e) => setServs(servs.map((y, j) => (j === k ? { ...y, nome: e.target.value } : y)))} />
                    <input className="input" style={{ width: 100 }} value={sv.preco} inputMode="decimal" onChange={(e) => setServs(servs.map((y, j) => (j === k ? { ...y, preco: e.target.value.replace(/[^\d,.]/g, "") } : y)))} aria-label="Preço" />
                    <select className="input" style={{ width: 110 }} value={sv.duracaoMin} onChange={(e) => setServs(servs.map((y, j) => (j === k ? { ...y, duracaoMin: Number(e.target.value) } : y)))} aria-label="Duração">
                      {[15, 30, 45, 60, 90, 120, 180, 240].map((m) => <option key={m} value={m}>{m >= 60 ? `${m / 60}h` : `${m} min`}</option>)}
                    </select>
                  </div>
                ))}
              </div>
              <div className="row" style={{ gap: 8 }}>
                <input className="input" value={novoServ} onChange={(e) => setNovoServ(e.target.value)} placeholder={`Novo ${t.servico}`} />
                <button className="btn btn-ghost btn-sm" disabled={novoServ.trim().length < 2} onClick={() => { setServs([...servs, { id: uid("sv"), nome: novoServ.trim(), preco: "0", duracaoMin: 60, retornoDias: undefined, usar: true, existente: false }]); setNovoServ(""); }}>Adicionar</button>
              </div>
            </>
          )}
          {i === 3 && (
            <>
              <p className="muted small">Quando você atende? A IA e o link de agendamento só oferecem horários dentro desse período.</p>
              <div className="cfg-horarios">
                {horarios.map((h, k) => (
                  <div key={h.diaSemana} className="cfg-dia">
                    <label className="check"><input type="checkbox" checked={!h.folga} onChange={() => setHorarios(horarios.map((y, j) => (j === k ? { ...y, folga: !y.folga } : y)))} /> {DIAS[h.diaSemana]}</label>
                    {!h.folga ? <span className="row" style={{ gap: 6 }}><input className="input" type="time" value={h.inicio} onChange={(e) => setHorarios(horarios.map((y, j) => (j === k ? { ...y, inicio: e.target.value } : y)))} /> às <input className="input" type="time" value={h.fim} onChange={(e) => setHorarios(horarios.map((y, j) => (j === k ? { ...y, fim: e.target.value } : y)))} /></span> : <span className="small muted">Fechado</span>}
                  </div>
                ))}
              </div>
            </>
          )}
          {i === 4 && (
            <>
              <p className="muted small">As etapas do seu funil de vendas, sugeridas para {modelo.nome.toLowerCase()}. Você pode renomear depois em Configurações › Etapas do Funil.</p>
              <ol className="cfg-etapas">{modelo.etapas.map((e) => <li key={e.nome} className={`et-${e.tipo}`}>{e.nome}</li>)}</ol>
              {temOportunidades
                ? <p className="small" style={{ color: "var(--warn)" }}>Você já tem oportunidades no funil, então mantivemos as etapas atuais para não bagunçar nada.</p>
                : <label className="check"><input type="checkbox" checked={usarEtapas} onChange={() => setUsarEtapas(!usarEtapas)} /> Usar estas etapas</label>}
            </>
          )}
          {i === 5 && (
            <>
              {salvo && <p className="chip ok" style={{ height: "auto", padding: 10, borderRadius: 12 }}>Configuração salva! {cap(t.servicos)}, horários e dados já estão no Brave.</p>}
              <p className="muted small">Último passo: conecte onde seus {t.clientes} falam com você. A IA começa a atender assim que o canal estiver conectado.</p>
              <div className="cfg-canais">
                <Link className="cfg-canal" href="/configuracoes?aba=canais" onClick={fechar}><span className="seg-icone"><MessageCircle size={22} strokeWidth={1.9} /></span><b>WhatsApp</b><small className="muted">Escaneie o QR Code, como no WhatsApp Web</small></Link>
                <Link className="cfg-canal" href="/configuracoes?aba=canais" onClick={fechar}><span className="seg-icone"><Camera size={22} strokeWidth={1.9} /></span><b>Instagram e Facebook</b><small className="muted">Entre com a sua conta e autorize</small></Link>
                <Link className="cfg-canal" href="/configuracoes?aba=recursos" onClick={fechar}><span className="seg-icone"><Puzzle size={22} strokeWidth={1.9} /></span><b>Recursos extras</b><small className="muted">Link de agendamento, Pix, lembretes…</small></Link>
                <Link className="cfg-canal" href="/usuario" onClick={fechar}><span className="seg-icone"><Smartphone size={22} strokeWidth={1.9} /></span><b>Seu WhatsApp no perfil</b><small className="muted">Para receber o resumo diário</small></Link>
              </div>
            </>
          )}
        </div>

        <div className="tut-acoes cfg-acoes">
          {i > 0 && i < 5 ? <button className="btn btn-ghost" onClick={() => setI(i - 1)}>Voltar</button> : <span />}
          <div className="row" style={{ gap: 8, marginLeft: "auto" }}>
            {i < 5 && <button className="btn btn-ghost cfg-pular" onClick={adiar} title="Você pode abrir de novo em sua foto › Configuração guiada">Pular e configurar depois</button>}
            {i < 4 && <button className="btn btn-primary" onClick={() => setI(i + 1)}>Próximo</button>}
            {i === 4 && <button className="btn btn-primary" onClick={salvarTudo}>Salvar configuração</button>}
            {i === 5 && <button className="btn btn-primary" onClick={fechar}>Concluir</button>}
          </div>
        </div>
      </div>
    </div>
  );
}
