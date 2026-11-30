"use client";
// Configurações › Recursos: liga/desliga os recursos extras (nada vem ligado para os clientes).
import Link from "next/link";
import { useState } from "react";
import { Banknote, BarChart3, BellRing, CalendarPlus, Copy, DatabaseBackup, MessageSquareQuote, Smartphone, Star, Timer } from "lucide-react";
import { useStore } from "@/lib/store";
import { uid } from "@/lib/domain";
import { chaveValida } from "@/lib/pix";
import { sb } from "@/lib/supabase-browser";
import type { Recursos } from "@/lib/types";

const TEXTO_LEMBRETE_PADRAO = "Olá, {nome}! Passando para lembrar do seu horário de {servico} {quando} no {empresa}. Responda 1 para CONFIRMAR ou 2 para REMARCAR.";

function Cartao({ icone: Icone, titulo, texto, children }: { icone: typeof Star; titulo: string; texto: string; children?: React.ReactNode }) {
  return (
    <section className="card recurso" style={{ animation: "none" }}>
      <div className="recurso-cabeca"><span className="recurso-ico"><Icone size={20} /></span><div><b>{titulo}</b><p className="small muted">{texto}</p></div></div>
      {children && <div className="recurso-corpo">{children}</div>}
    </section>
  );
}

export function RecursosConfig() {
  const s = useStore();
  const d = s.data!;
  const pode = s.can("canais");
  const r: Recursos = d.recursos ?? {};
  const lc = r.lembreteConfirmacao ?? { ativo: false };
  const ps = r.pesquisaSatisfacao ?? { ativo: false };
  const [texto, setTexto] = useState(lc.texto ?? TEXTO_LEMBRETE_PADRAO);
  const wa = d.channels.find((c) => c.canal === "whatsapp");
  const waQr = wa?.estado === "conectado" && wa.contaId === "qr";
  const salvar = (patch: Recursos, desc: string) => s.mutate("canais", "Recursos", desc, (x) => { x.recursos = { ...x.recursos, ...patch }; }, "Recurso atualizado.");

  const [atalho, setAtalho] = useState("");
  const [resposta, setResposta] = useState("");
  const rapidas = d.respostasRapidas ?? [];

  function exportar() {
    const blob = new Blob([JSON.stringify({ exportadoEm: new Date().toISOString(), empresa: d.company.nome, dados: d }, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `brave-crm-${d.company.nome.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  return (
    <div className="stack">
      <div><h2>Recursos</h2><p className="muted small" style={{ marginTop: 6 }}>Recursos extras do Brave CRM. Todos começam desligados — ligue só o que fizer sentido para o seu negócio.</p></div>
      {!waQr && <p className="chip warn" style={{ height: "auto", padding: 12, borderRadius: 12 }}>Lembrete e pesquisa saem pelo WhatsApp conectado por QR Code. Conecte em <Link href="/configuracoes?aba=canais">Canais</Link>.</p>}

      <Cartao icone={BellRing} titulo="Lembrete com confirmação no WhatsApp" texto="Antes do horário, o cliente recebe um lembrete. Respondendo 1, o agendamento fica Confirmado na Agenda; respondendo 2, a equipe recebe um alerta para remarcar.">
        <label className="check"><input type="checkbox" checked={lc.ativo} disabled={!pode} onChange={() => salvar({ lembreteConfirmacao: { ...lc, ativo: !lc.ativo } }, `Lembrete ${lc.ativo ? "desligado" : "ligado"}`)} /> Ligado</label>
        <label className="field" style={{ maxWidth: 260 }}><span>Enviar quantas horas antes</span>
          <select className="input" value={lc.horasAntes ?? 24} disabled={!pode} onChange={(e) => salvar({ lembreteConfirmacao: { ...lc, horasAntes: Number(e.target.value) } }, `Lembrete ${e.target.value}h antes`)}>
            {[2, 3, 6, 12, 24, 48].map((h) => <option key={h} value={h}>{h} horas antes</option>)}
          </select>
        </label>
        <label className="field"><span>Mensagem (use {"{nome}"}, {"{servico}"}, {"{quando}"} e {"{empresa}"})</span><textarea className="input" rows={3} value={texto} disabled={!pode} onChange={(e) => setTexto(e.target.value)} /></label>
        {pode && texto !== (lc.texto ?? TEXTO_LEMBRETE_PADRAO) && <button className="btn btn-ghost btn-sm" style={{ width: "fit-content" }} onClick={() => salvar({ lembreteConfirmacao: { ...lc, texto: texto.trim() } }, "Texto do lembrete")}>Salvar mensagem</button>}
        <p className="small muted">Vale para agendamentos “A confirmar” de clientes com WhatsApp na ficha.</p>
      </Cartao>

      <Cartao icone={Star} titulo="Pesquisa de satisfação" texto="Depois do atendimento concluído, o cliente recebe “De 0 a 10, o quanto você recomendaria…”. Nota baixa vira alerta para a equipe; nota 9 ou 10 recebe o link para avaliar no Google.">
        <label className="check"><input type="checkbox" checked={ps.ativo} disabled={!pode} onChange={() => salvar({ pesquisaSatisfacao: { ...ps, ativo: !ps.ativo } }, `Pesquisa ${ps.ativo ? "desligada" : "ligada"}`)} /> Ligada</label>
        <label className="field" style={{ maxWidth: 260 }}><span>Enviar quanto tempo depois</span>
          <select className="input" value={ps.horasDepois ?? 3} disabled={!pode} onChange={(e) => salvar({ pesquisaSatisfacao: { ...ps, horasDepois: Number(e.target.value) } }, `Pesquisa ${e.target.value}h depois`)}>
            {[1, 2, 3, 6, 12, 24].map((h) => <option key={h} value={h}>{h} hora{h > 1 ? "s" : ""} depois</option>)}
          </select>
        </label>
        <label className="check"><input type="checkbox" checked={ps.pedirAvaliacao !== false} disabled={!pode} onChange={() => salvar({ pesquisaSatisfacao: { ...ps, pedirAvaliacao: ps.pedirAvaliacao === false } }, "Pedido de avaliação")} /> Pedir avaliação no Google para notas 9 e 10</label>
        {!d.perfilEmpresa?.linkAvaliacao && <p className="small" style={{ color: "var(--warn)" }}>Cadastre o link de avaliação do Google em <Link href="/configuracoes?aba=dados">Dados da empresa</Link>.</p>}
        <p className="small muted">As notas aparecem em <Link href="/relatorios">Relatórios</Link>.</p>
      </Cartao>

      <PixConfig />
      <AgendamentoOnlineConfig />

      <Cartao icone={MessageSquareQuote} titulo="Respostas rápidas no chat" texto="Textos prontos para a equipe. Na conversa, digite / para escolher uma resposta.">
        <div className="list">
          {rapidas.map((q) => (
            <div key={q.id} className="list-row" style={{ gridTemplateColumns: "auto 1fr auto" }}>
              <code>/{q.atalho}</code><span className="small">{q.texto}</span>
              {pode && <button className="link-btn small" onClick={() => s.mutate("editar", "Resposta rápida removida", q.atalho, (x) => { x.respostasRapidas = (x.respostasRapidas ?? []).filter((y) => y.id !== q.id); })}>Remover</button>}
            </div>
          ))}
          {!rapidas.length && <p className="small muted">Nenhuma ainda. Ex.: /endereco, /pix, /cuidados.</p>}
        </div>
        {s.can("editar") && (
          <div className="row wrap" style={{ gap: 8, alignItems: "end" }}>
            <label className="field" style={{ width: 160 }}><span>Atalho</span><input className="input" value={atalho} placeholder="pix" onChange={(e) => setAtalho(e.target.value.replace(/[^a-z0-9-]/gi, "").toLowerCase().slice(0, 20))} /></label>
            <label className="field" style={{ flex: 1, minWidth: 220 }}><span>Texto</span><input className="input" value={resposta} placeholder="Nossa chave Pix é…" onChange={(e) => setResposta(e.target.value)} /></label>
            <button className="btn btn-ghost btn-sm" disabled={!atalho || resposta.trim().length < 2 || rapidas.some((q) => q.atalho === atalho)} onClick={() => { s.mutate("editar", "Resposta rápida", atalho, (x) => { x.respostasRapidas = [...(x.respostasRapidas ?? []), { id: uid("rr"), atalho, texto: resposta.trim().slice(0, 1000) }]; }, "Resposta rápida criada."); setAtalho(""); setResposta(""); }}>Adicionar</button>
          </div>
        )}
      </Cartao>

      <Cartao icone={BarChart3} titulo="Relatórios avançados" texto="Origem dos clientes, conversão por canal, ticket médio, taxa de retorno, ranking de serviços e de atendentes e notas da pesquisa de satisfação.">
        <Link className="btn btn-ghost btn-sm" style={{ width: "fit-content" }} href="/relatorios">Abrir relatórios</Link>
      </Cartao>

      <Cartao icone={Smartphone} titulo="App no celular" texto="O Brave pode ser instalado como aplicativo: no celular, abra o Brave no navegador e toque em “Adicionar à tela inicial” (no iPhone, pelo botão Compartilhar). Ele abre em tela cheia, como um app." />

      <Cartao icone={DatabaseBackup} titulo="Backup dos dados" texto="Baixe uma cópia completa dos dados da empresa (clientes, agenda, conversas, funil) num arquivo. Guarde em local seguro: contém dados pessoais dos clientes.">
        {s.can("exportar") ? <button className="btn btn-ghost btn-sm" style={{ width: "fit-content" }} onClick={exportar}>Baixar backup agora</button> : <p className="small muted">Só a gestão pode baixar o backup.</p>}
      </Cartao>

      <Cartao icone={Timer} titulo="Em desenvolvimento" texto="Próximos recursos que vão aparecer aqui para você ligar quando estiverem prontos: WhatsApp oficial da Meta, fluxos automáticos, ficha de anamnese com fotos e assinatura, comissões e agenda por profissional, pacotes de sessões e etiquetas/transferência no chat." />
    </div>
  );
}

function PixConfig() {
  const s = useStore();
  const d = s.data!;
  const pode = s.can("canais");
  const atual = d.recursos?.pix;
  const [f, setF] = useState({ chave: atual?.chave ?? "", nome: atual?.nome ?? d.company.nome, cidade: atual?.cidade ?? (d.perfilEmpresa?.cidade?.split("/")[0]?.trim() ?? ""), sinal: String(atual?.sinalPercentual ?? 0) });
  const valida = chaveValida(f.chave) && f.nome.trim().length >= 2 && f.cidade.trim().length >= 2;
  const salvar = (ativo: boolean) => s.mutate("canais", "Cobrança por Pix", ativo ? "ligada" : "desligada", (x) => {
    x.recursos = { ...x.recursos, pix: { ativo, chave: f.chave.trim(), nome: f.nome.trim(), cidade: f.cidade.trim(), sinalPercentual: Math.min(100, Math.max(0, Number(f.sinal) || 0)) } };
  }, ativo ? "Cobrança por Pix ligada." : "Cobrança por Pix desligada.");
  return (
    <section className="card recurso" style={{ animation: "none" }}>
      <div className="recurso-cabeca"><span className="recurso-ico"><Banknote size={20} /></span><div><b>Cobrança por Pix e sinal</b><p className="small muted">O Brave gera o Pix copia e cola (com QR Code) com o valor certo para cada agendamento. Você pode pedir um sinal para garantir o horário e controlar o que foi pago e o que falta. O Pix cai direto na sua conta; a equipe confirma o recebimento no agendamento.</p></div></div>
      <div className="recurso-corpo">
        <div className="grid g-2">
          <label className="field"><span>Chave Pix</span><input className="input" value={f.chave} disabled={!pode} onChange={(e) => setF({ ...f, chave: e.target.value })} placeholder="CPF, CNPJ, e-mail, celular ou aleatória" /></label>
          <label className="field"><span>Nome do recebedor</span><input className="input" value={f.nome} disabled={!pode} onChange={(e) => setF({ ...f, nome: e.target.value })} /></label>
          <label className="field"><span>Cidade</span><input className="input" value={f.cidade} disabled={!pode} onChange={(e) => setF({ ...f, cidade: e.target.value })} /></label>
          <label className="field"><span>Sinal para garantir o horário</span>
            <select className="input" value={f.sinal} disabled={!pode} onChange={(e) => setF({ ...f, sinal: e.target.value })}>
              {[0, 10, 20, 30, 50, 100].map((p) => <option key={p} value={p}>{p === 0 ? "Sem sinal" : p === 100 ? "Valor total antecipado" : `${p}% do valor`}</option>)}
            </select>
          </label>
        </div>
        {f.chave && !chaveValida(f.chave) && <p className="small" style={{ color: "var(--danger)" }}>Chave Pix inválida. Confira CPF/CNPJ, e-mail, celular com DDD ou chave aleatória.</p>}
        {pode && (
          <div className="row wrap" style={{ gap: 8 }}>
            <button className="btn btn-primary btn-sm" disabled={!valida} onClick={() => salvar(true)}>{atual?.ativo ? "Salvar alterações" : "Ligar cobrança por Pix"}</button>
            {atual?.ativo && <button className="btn btn-ghost btn-sm" onClick={() => salvar(false)}>Desligar</button>}
          </div>
        )}
        {atual?.ativo && <p className="small muted">Ligado. Abra um agendamento na Agenda para ver o Pix e registrar pagamentos.</p>}
      </div>
    </section>
  );
}

function AgendamentoOnlineConfig() {
  const s = useStore();
  const d = s.data!;
  const pode = s.can("canais");
  const atual = d.recursos?.agendamentoOnline;
  const sugestao = d.company.nome.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "minha-empresa";
  const [slug, setSlug] = useState(atual?.slug ?? sugestao);
  const [msg, setMsg] = useState(atual?.mensagem ?? "");
  const [erro, setErro] = useState("");
  const ativos = d.services.filter((x) => x.ativo);
  const escolhidos = atual?.servicos?.length ? atual.servicos : ativos.map((x) => x.id);
  const link = typeof window !== "undefined" ? `${location.origin}/agendar/${atual?.slug ?? slug}` : `/agendar/${slug}`;
  const pixAtivo = !!d.recursos?.pix?.ativo && (d.recursos?.pix?.sinalPercentual ?? 0) > 0;

  const gravar = (patch: Partial<NonNullable<typeof atual>>, desc: string) => s.mutate("canais", "Agendamento online", desc, (x) => {
    const base = x.recursos?.agendamentoOnline ?? { ativo: false, slug };
    x.recursos = { ...x.recursos, agendamentoOnline: { ...base, ...patch } };
  }, "Agendamento online atualizado.");

  async function ligar() {
    setErro("");
    const sl = slug.toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 40);
    if (sl.length < 3) return setErro("O endereço precisa de pelo menos 3 letras ou números.");
    if (s.remote) {
      const { data, error } = await sb().rpc("crm_slug_disponivel", { p_company: d.company.id, p_slug: sl });
      if (error) return setErro("Não foi possível conferir o endereço. Tente de novo.");
      if (data === false) return setErro("Esse endereço já está em uso por outra empresa. Escolha outro.");
    }
    gravar({ ativo: true, slug: sl, mensagem: msg.trim() || undefined, servicos: atual?.servicos ?? [], antecedenciaHoras: atual?.antecedenciaHoras ?? 2, diasAFrente: atual?.diasAFrente ?? 30 }, "ligado");
  }

  return (
    <section className="card recurso" style={{ animation: "none" }}>
      <div className="recurso-cabeca"><span className="recurso-ico"><CalendarPlus size={20} /></span><div><b>Link de agendamento online</b><p className="small muted">Uma página sua onde o cliente escolhe o serviço, o dia e um horário livre — sem falar com ninguém. O horário entra direto na Agenda e no Funil, você recebe uma notificação e o cliente recebe a confirmação no WhatsApp. Coloque o link na bio do Instagram!</p></div></div>
      <div className="recurso-corpo">
        <label className="field"><span>Endereço do link</span>
          <div className="row" style={{ gap: 6, alignItems: "center" }}><span className="small muted">/agendar/</span><input className="input" value={slug} disabled={!pode} onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 40))} /></div>
        </label>
        <label className="field"><span>Mensagem de boas-vindas (opcional)</span><input className="input" value={msg} disabled={!pode} maxLength={160} onChange={(e) => setMsg(e.target.value)} placeholder="Escolha o serviço, o dia e o horário. É rapidinho!" /></label>
        <div className="grid g-2">
          <label className="field"><span>Antecedência mínima</span>
            <select className="input" value={atual?.antecedenciaHoras ?? 2} disabled={!pode || !atual} onChange={(e) => gravar({ antecedenciaHoras: Number(e.target.value) }, "antecedência")}>
              {[1, 2, 4, 12, 24, 48].map((h) => <option key={h} value={h}>{h} hora{h > 1 ? "s" : ""}</option>)}
            </select>
          </label>
          <label className="field"><span>Até quantos dias à frente</span>
            <select className="input" value={atual?.diasAFrente ?? 30} disabled={!pode || !atual} onChange={(e) => gravar({ diasAFrente: Number(e.target.value) }, "dias à frente")}>
              {[7, 14, 30, 45, 60].map((n) => <option key={n} value={n}>{n} dias</option>)}
            </select>
          </label>
        </div>
        <fieldset style={{ border: 0, padding: 0, margin: 0 }}><legend className="small" style={{ fontWeight: 600, marginBottom: 6 }}>Serviços que aparecem no link</legend>
          <div className="row wrap" style={{ gap: 6 }}>
            {ativos.map((sv) => (
              <label key={sv.id} className="check small" style={{ padding: "6px 10px", borderRadius: 999, background: escolhidos.includes(sv.id) ? "color-mix(in srgb, var(--lime) 40%, transparent)" : "var(--hover)" }}>
                <input type="checkbox" checked={escolhidos.includes(sv.id)} disabled={!pode || !atual} onChange={() => gravar({ servicos: escolhidos.includes(sv.id) ? escolhidos.filter((x) => x !== sv.id) : [...escolhidos, sv.id] }, "serviços")} /> {sv.nome}
              </label>
            ))}
            {!ativos.length && <p className="small muted">Cadastre serviços em Configurações › Serviços e disponibilidade.</p>}
          </div>
        </fieldset>
        <label className="check"><input type="checkbox" checked={!!atual?.exigirSinal} disabled={!pode || !atual || !pixAtivo} onChange={() => gravar({ exigirSinal: !atual?.exigirSinal }, "sinal")} /> Pedir sinal pelo Pix ao agendar {!pixAtivo && <span className="small muted">(ligue a cobrança por Pix com sinal acima)</span>}</label>
        {erro && <p className="small" style={{ color: "var(--danger)" }}>{erro}</p>}
        {pode && (
          <div className="row wrap" style={{ gap: 8 }}>
            <button className="btn btn-primary btn-sm" onClick={() => void ligar()}>{atual?.ativo ? "Salvar endereço e mensagem" : "Ligar agendamento online"}</button>
            {atual?.ativo && <button className="btn btn-ghost btn-sm" onClick={() => gravar({ ativo: false }, "desligado")}>Desligar</button>}
          </div>
        )}
        {atual?.ativo && (
          <div className="row wrap" style={{ gap: 8, alignItems: "center" }}>
            <code className="pag-codigo" style={{ flex: 1 }}>{link}</code>
            <button className="btn btn-ghost btn-sm" onClick={() => { void navigator.clipboard.writeText(link); s.toast("Link copiado."); }}><Copy size={14} /> Copiar link</button>
            <a className="btn btn-ghost btn-sm" href={link} target="_blank" rel="noreferrer">Abrir</a>
          </div>
        )}
      </div>
    </section>
  );
}