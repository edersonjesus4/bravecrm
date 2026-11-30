"use client";
import { useEffect, useState } from "react";
import { brl, CARGOS_GESTAO, duracaoTexto, preencherModelo, uid } from "@/lib/domain";
import { etapasOrdenadas, useStore } from "@/lib/store";
import { CANAL_INFO, I } from "@/components/icons";
import { Dialog, Field } from "@/components/ui";
import { Canais, Provedor } from "./integracoes";
import { GoogleConfig } from "@/components/google-avaliacoes";
import { BoasVindasConfig } from "./boas-vindas-config";
import { CertificadosConfig } from "./certificados-config";
import { Award, Building2, Newspaper, Puzzle } from "lucide-react";
import { ResumoDiarioConfig } from "./resumo-config";
import { DadosEmpresa } from "./dados-empresa";
import { RecursosConfig } from "./recursos-config";
import { KnowledgeUpload } from "@/components/knowledge-upload";
import { sb } from "@/lib/supabase-browser";
import type { AiBehavior, Cargo, Canal, KnowledgeItem, StageKind } from "@/lib/types";

const ABAS = [
  ["empresa", "Empresa e equipe", I.people],
  ["dados", "Dados da empresa", Building2],
  ["recursos", "Recursos", Puzzle],
  ["servicos", "Serviços e disponibilidade", I.money],
  ["etapas", "Etapas do Funil", I.funnel],
  ["canais", "Canais", I.plug],
  ["resumo", "Resumo diário", Newspaper],
  ["ia", "Provedor de IA", I.sparkle],
  ["conhecimento", "Base de conhecimento", I.book],
  ["comportamento", "Comportamento da IA", I.chat],
  ["memoria", "Memória da IA", I.brain],
  ["modelos", "Modelos e notificações", I.template],
  ["certificados", "Certificados", Award],
  ["auditoria", "Auditoria e dados", I.audit],
] as const;
type Aba = (typeof ABAS)[number][0];

export default function Configuracoes() {
  const [aba, setAba] = useState<Aba>("empresa");
  useEffect(() => {
    const a = new URLSearchParams(location.search).get("aba") as Aba | null;
    if (a && ABAS.some((x) => x[0] === a)) setAba(a);
  }, []);
  return (
    <>
      <div className="page-head"><div><h1>Configurações</h1><p>Alterações importantes ficam registradas na auditoria.</p></div></div>
      <div className="settings">
        <nav role="tablist" aria-label="Seções de configuração">
          {ABAS.map(([k, l, Ic]) => <button key={k} role="tab" aria-selected={aba === k} onClick={() => setAba(k)}><Ic size={18} /> {l}</button>)}
        </nav>
        <div className="card" role="tabpanel" key={aba}>
          {aba === "empresa" && <Empresa />}
          {aba === "dados" && <DadosEmpresa />}
          {aba === "recursos" && <RecursosConfig />}
          {aba === "servicos" && <Servicos />}
          {aba === "etapas" && <Etapas />}
          {aba === "canais" && <><Canais /><BoasVindasConfig /><GoogleConfig /></>}
          {aba === "resumo" && <ResumoDiarioConfig />}
          {aba === "ia" && <Provedor />}
          {aba === "conhecimento" && <Conhecimento />}
          {aba === "comportamento" && <Comportamento />}
          {aba === "memoria" && <Memoria />}
          {aba === "modelos" && <Modelos />}
          {aba === "certificados" && <CertificadosConfig />}
          {aba === "auditoria" && <Auditoria />}
        </div>
      </div>
    </>
  );
}

function Bloqueio({ perm }: { perm: Parameters<ReturnType<typeof useStore>["can"]>[0] }) {
  const s = useStore();
  if (s.can(perm)) return null;
  return <p className="chip warn" style={{ marginBottom: 16, height: "auto", padding: 10, borderRadius: 12 }}>Seu cargo ({s.me?.cargo}) pode consultar esta seção, mas não alterá-la.</p>;
}

/* 1. Empresa e equipe */
function Empresa() {
  const s = useStore();
  const d = s.data!;
  const [nome, setNome] = useState(d.company.nome);
  const [seg, setSeg] = useState(d.company.segmento);
  const CARGOS: Cargo[] = [...CARGOS_GESTAO, "Atendente", "Somente leitura"];
  const [novo, setNovo] = useState(false);
  return (
    <div className="stack">
      <h2>Empresa e equipe</h2>
      <Bloqueio perm="equipe" />
      <div className="grid g-2">
        <Field label="Nome da empresa"><input className="input" value={nome} onChange={(e) => setNome(e.target.value)} disabled={!s.can("servicos")} /></Field>
        <Field label="Segmento ou serviço principal"><input className="input" value={seg} onChange={(e) => setSeg(e.target.value)} disabled={!s.can("servicos")} /></Field>
      </div>
      {s.can("servicos") && <button className="btn btn-primary" style={{ width: "fit-content" }} onClick={() => s.mutate("servicos", "Perfil da empresa", `${d.company.nome} → ${nome}`, (x) => { x.company.nome = nome.trim(); x.company.segmento = seg.trim(); })}>Salvar empresa</button>}
      <div className="row between wrap" style={{ marginTop: 18 }}>
        <h3>Equipe ({d.members.length})</h3>
        {s.can("equipe") && <button className="btn btn-primary btn-sm" onClick={() => setNovo(true)}><I.plus size={16} /> Adicionar pessoa</button>}
      </div>
      <div style={{ overflowX: "auto" }}>
      <table className="table">
        <thead><tr><th>Pessoa</th><th>E-mail</th><th>Cargo</th><th><span className="sr-only">Ações</span></th></tr></thead>
        <tbody>
          {d.members.map((m) => (
            <tr key={m.id}>
              <td><b>{m.nome}</b>{m.id === s.me!.id && <span className="small muted"> (você)</span>}</td><td className="muted">{m.email}</td>
              <td>
                <select className="input" style={{ minHeight: 36, width: "auto" }} value={m.cargo} disabled={!s.can("equipe") || m.id === s.me!.id}
                  onChange={(e) => void s.setRole(m.id, e.target.value as Cargo)}
                  aria-label={`Cargo de ${m.nome}`}>
                  {CARGOS.map((c) => <option key={c}>{c}</option>)}
                </select>
              </td>
              <td>{s.can("equipe") && (m.id !== s.me!.id
                ? <button className="btn btn-ghost btn-sm" style={{ color: "var(--danger)" }} onClick={() => confirm(`Remover ${m.nome} da equipe de ${d.company.nome}?\n\nA conta continua existindo e o histórico feito por essa pessoa é mantido.`) && void s.removeMember(m.id)}><I.trash size={15} /> Remover da equipe</button>
                : <span className="small muted" title="Você não pode remover a si mesmo">—</span>)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
      {novo && <NovaPessoa onClose={() => setNovo(false)} cargos={CARGOS} />}
      <details className="small muted"><summary style={{ cursor: "pointer" }}>Matriz de permissões</summary>
        <table className="table" style={{ marginTop: 10 }}>
          <thead><tr><th>Cargo</th><th>Operar CRM</th><th>Serviços, etapas, IA, canais</th><th>Equipe e exclusão definitiva</th></tr></thead>
          <tbody>
            <tr><td>Dono, Administrador</td><td>Sim</td><td>Sim</td><td>Sim</td></tr>
            <tr><td>Gerente, Gestor, Supervisor, Diretor, CEO</td><td>Sim</td><td>Sim</td><td>Não</td></tr>
            <tr><td>Atendente</td><td>Sim</td><td>Não</td><td>Não</td></tr>
            <tr><td>Somente leitura</td><td>Consulta</td><td>Não</td><td>Não</td></tr>
          </tbody>
        </table>
        <p style={{ marginTop: 8 }}>Em produção, convites usam o Supabase Auth e as regras são aplicadas no banco (RLS) e no servidor.</p>
      </details>
    </div>
  );
}

function gerarSenha(): string {
  const a = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const r = crypto.getRandomValues(new Uint32Array(12));
  return Array.from(r, (n) => a[n % a.length]).join("") + "7a";
}

function NovaPessoa({ onClose, cargos }: { onClose(): void; cargos: Cargo[] }) {
  const s = useStore();
  const [f, setF] = useState({ nome: "", email: "", cargo: "Atendente" as Cargo, senha: gerarSenha() });
  const [ver, setVer] = useState(true);
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [pronto, setPronto] = useState(false);

  async function salvar() {
    setErro("");
    if (f.nome.trim().split(/\s+/).length < 2) return setErro("Digite nome e sobrenome.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) return setErro("Digite um e-mail no formato nome@dominio.com");
    if (f.senha.length < 8 || !/\d/.test(f.senha) || !/[a-zA-Z]/.test(f.senha)) return setErro("A senha inicial precisa de 8 caracteres, com letras e números.");
    setSalvando(true);
    const ok = await s.addMember({ ...f });
    setSalvando(false);
    if (ok) setPronto(true);
  }

  if (pronto) return (
    <Dialog title="Pessoa adicionada" subtitle={`${f.nome} já pode entrar no Brave CRM.`} onClose={onClose}
      footer={<button className="btn btn-primary" onClick={onClose}>Concluir</button>}>
      <div className="stack">
        <p>Envie para {f.nome.split(" ")[0]}, por um canal privado:</p>
        <div className="suggest" style={{ borderStyle: "solid" }}>
          <p><b>Endereço:</b> {typeof location !== "undefined" ? location.origin : ""}</p>
          <p><b>E-mail:</b> {f.email}</p>
          <p><b>Senha inicial:</b> <code>{f.senha}</code></p>
        </div>
        <p className="small muted">Se o Supabase pedir confirmação de e-mail, a pessoa recebe um link antes do primeiro acesso. Ela pode trocar a senha a qualquer momento em “Esqueci a senha”. Esta senha não é mostrada de novo.</p>
      </div>
    </Dialog>
  );

  return (
    <Dialog title="Adicionar pessoa" subtitle="Cria o acesso e define o cargo nesta empresa." onClose={onClose}
      footer={<><button className="btn btn-ghost" onClick={onClose}>Fechar</button><button className="btn btn-primary" disabled={salvando} onClick={salvar}>{salvando ? "Criando acesso…" : "Criar acesso"}</button></>}>
      <div className="stack">
        <Field label="Nome completo"><input className="input" value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} autoComplete="off" /></Field>
        <Field label="E-mail"><input className="input" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} autoComplete="off" /></Field>
        <Field label="Cargo">
          <select className="input" value={f.cargo} onChange={(e) => setF({ ...f, cargo: e.target.value as Cargo })}>{cargos.map((c) => <option key={c}>{c}</option>)}</select>
        </Field>
        <Field label="Senha inicial" hint="gerada automaticamente; você pode trocar">
          <div className="row" style={{ gap: 6 }}>
            <input className="input" type={ver ? "text" : "password"} value={f.senha} onChange={(e) => setF({ ...f, senha: e.target.value })} autoComplete="new-password" style={{ flex: 1 }} />
            <button type="button" className="icon-btn" onClick={() => setVer(!ver)} aria-label={ver ? "Ocultar senha" : "Mostrar senha"}>{ver ? <I.eyeOff size={18} /> : <I.eye size={18} />}</button>
            <button type="button" className="icon-btn" onClick={() => setF({ ...f, senha: gerarSenha() })} aria-label="Gerar outra senha"><I.refresh size={18} /></button>
          </div>
        </Field>
        {erro && <p className="field-error" role="alert">{erro}</p>}
        <p className="small muted">Cargos de gestão (Dono, Administrador, Gerente, Gestor, Supervisor, Diretor, CEO) alteram serviços, etapas e IA. Atendente opera o CRM. Somente leitura apenas consulta.</p>
      </div>
    </Dialog>
  );
}

/* 2. Serviços e disponibilidade */
function Servicos() {
  const s = useStore();
  const d = s.data!;
  const pode = s.can("servicos");
  const [novo, setNovo] = useState({ nome: "", preco: "", duracao: "60" });
  const dias = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
  return (
    <div className="stack">
      <h2>Serviços e disponibilidade</h2>
      <Bloqueio perm="servicos" />
      <table className="table">
        <thead><tr><th>Serviço</th><th>Preço (R$)</th><th>Duração (min)</th><th>Retorno (dias)</th><th>Ativo</th></tr></thead>
        <tbody>
          {d.services.map((sv) => (
            <tr key={sv.id}>
              <td><input className="input" style={{ minHeight: 38 }} defaultValue={sv.nome} disabled={!pode} onBlur={(e) => e.target.value !== sv.nome && s.mutate("servicos", "Serviço atualizado", `${sv.nome}: nome → ${e.target.value}`, (x) => { x.services.find((y) => y.id === sv.id)!.nome = e.target.value.trim(); })} aria-label="Nome do serviço" /></td>
              <td><input className="input num" style={{ minHeight: 38, width: 110 }} inputMode="decimal" defaultValue={sv.preco} disabled={!pode} onBlur={(e) => { const v = Number(e.target.value.replace(",", ".")); if (v >= 0 && v !== sv.preco) s.mutate("servicos", "Serviço atualizado", `${sv.nome}: preço de ${brl(sv.preco)} para ${brl(v)}`, (x) => { x.services.find((y) => y.id === sv.id)!.preco = v; }); }} aria-label={`Preço de ${sv.nome}`} /></td>
              <td><input className="input num" style={{ minHeight: 38, width: 90 }} inputMode="numeric" defaultValue={sv.duracaoMin} disabled={!pode} onBlur={(e) => { const v = parseInt(e.target.value); if (v > 0 && v !== sv.duracaoMin) s.mutate("servicos", "Serviço atualizado", `${sv.nome}: duração ${duracaoTexto(sv.duracaoMin)} → ${duracaoTexto(v)}`, (x) => { x.services.find((y) => y.id === sv.id)!.duracaoMin = v; }); }} aria-label={`Duração de ${sv.nome}`} /></td>
              <td><input className="input num" style={{ minHeight: 38, width: 80 }} inputMode="numeric" defaultValue={sv.retornoDias ?? ""} disabled={!pode} onBlur={(e) => { const v = parseInt(e.target.value) || undefined; if (v !== sv.retornoDias) s.mutate("servicos", "Serviço atualizado", `${sv.nome}: retorno ${v ?? "padrão"} dias`, (x) => { x.services.find((y) => y.id === sv.id)!.retornoDias = v; }); }} aria-label={`Retorno de ${sv.nome}`} /></td>
              <td><input type="checkbox" checked={sv.ativo} disabled={!pode} onChange={() => s.mutate("servicos", sv.ativo ? "Serviço desativado" : "Serviço ativado", sv.nome, (x) => { const y = x.services.find((z) => z.id === sv.id)!; y.ativo = !y.ativo; })} aria-label={`${sv.nome} ativo`} /></td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="small muted">Agendamentos já criados mantêm o preço e a duração vigentes quando foram marcados.</p>
      {pode && (
        <form className="row wrap" style={{ alignItems: "flex-end" }} onSubmit={(e) => {
          e.preventDefault();
          const preco = Number(novo.preco.replace(",", ".")), dur = parseInt(novo.duracao);
          if (novo.nome.trim().length < 2 || !(preco >= 0) || !(dur > 0)) return s.toast("Preencha nome, preço e duração.", "err");
          s.mutate("servicos", "Serviço criado", `${novo.nome} · ${brl(preco)} · ${dur} min`, (x) => { x.services.push({ id: uid("sv"), companyId: x.company.id, nome: novo.nome.trim(), preco, duracaoMin: dur, ativo: true }); });
          setNovo({ nome: "", preco: "", duracao: "60" });
        }}>
          <Field label="Novo serviço"><input className="input" value={novo.nome} onChange={(e) => setNovo({ ...novo, nome: e.target.value })} /></Field>
          <Field label="Preço (R$)"><input className="input" style={{ width: 120 }} inputMode="decimal" value={novo.preco} onChange={(e) => setNovo({ ...novo, preco: e.target.value })} /></Field>
          <Field label="Duração (min)"><input className="input" style={{ width: 110 }} inputMode="numeric" value={novo.duracao} onChange={(e) => setNovo({ ...novo, duracao: e.target.value })} /></Field>
          <button className="btn btn-primary"><I.plus size={16} /> Adicionar</button>
        </form>
      )}
      <h3 style={{ marginTop: 18 }}>Horários de atendimento · {d.company.fuso}</h3>
      <table className="table">
        <tbody>
          {d.availability.map((a) => (
            <tr key={a.diaSemana}>
              <td style={{ width: 110 }}>{dias[a.diaSemana]}</td>
              <td><label className="check"><input type="checkbox" checked={!a.folga} disabled={!pode} onChange={() => s.mutate("servicos", "Disponibilidade", `${dias[a.diaSemana]}: ${a.folga ? "aberto" : "folga"}`, (x) => { const y = x.availability.find((z) => z.diaSemana === a.diaSemana)!; y.folga = !y.folga; })} /> Aberto</label></td>
              <td><input className="input" type="time" style={{ minHeight: 38, width: 120 }} defaultValue={a.inicio} disabled={!pode || a.folga} onBlur={(e) => s.mutate("servicos", "Disponibilidade", `${dias[a.diaSemana]} início ${e.target.value}`, (x) => { x.availability.find((z) => z.diaSemana === a.diaSemana)!.inicio = e.target.value; })} aria-label={`Início ${dias[a.diaSemana]}`} /></td>
              <td><input className="input" type="time" style={{ minHeight: 38, width: 120 }} defaultValue={a.fim} disabled={!pode || a.folga} onBlur={(e) => s.mutate("servicos", "Disponibilidade", `${dias[a.diaSemana]} fim ${e.target.value}`, (x) => { x.availability.find((z) => z.diaSemana === a.diaSemana)!.fim = e.target.value; })} aria-label={`Fim ${dias[a.diaSemana]}`} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* 3. Etapas do Funil */
function Etapas() {
  const s = useStore();
  const d = s.data!;
  const pode = s.can("etapas");
  const etapas = etapasOrdenadas(d);
  const TIPOS: [StageKind, string][] = [["aberta", "Em andamento"], ["agendamento", "Representa agendamento"], ["concluido", "Atendimento concluído"], ["perda", "Perda"]];
  const trocar = (i: number, j: number) => s.mutate("etapas", "Etapas reordenadas", `${etapas[i]!.nome} ↔ ${etapas[j]!.nome}`, (x) => {
    const a = x.stages.find((y) => y.id === etapas[i]!.id)!, b = x.stages.find((y) => y.id === etapas[j]!.id)!;
    [a.ordem, b.ordem] = [b.ordem, a.ordem];
  });
  return (
    <div className="stack">
      <h2>Etapas do Funil</h2>
      <Bloqueio perm="etapas" />
      <p className="small muted">Empresas novas começam com Novo lead, Contato feito e Orçamento. Empresas migradas mantêm suas etapas.</p>
      {etapas.map((st, i) => {
        const qtd = d.opportunities.filter((o) => o.stageId === st.id && !o.arquivada).length;
        return (
          <div key={st.id} className="row wrap" style={{ padding: 12, borderRadius: 14, background: "var(--hover)" }}>
            <div className="row" style={{ gap: 4 }}>
              <button className="icon-btn sm" disabled={!pode || i === 0} onClick={() => trocar(i, i - 1)} aria-label={`Subir ${st.nome}`}><I.left size={16} style={{ transform: "rotate(90deg)" }} /></button>
              <button className="icon-btn sm" disabled={!pode || i === etapas.length - 1} onClick={() => trocar(i, i + 1)} aria-label={`Descer ${st.nome}`}><I.down size={16} /></button>
            </div>
            <input className="input" style={{ minHeight: 38, width: 200 }} defaultValue={st.nome} disabled={!pode} aria-label="Nome da etapa"
              onBlur={(e) => e.target.value.trim() && e.target.value !== st.nome && s.mutate("etapas", "Etapa renomeada", `${st.nome} → ${e.target.value}`, (x) => { x.stages.find((y) => y.id === st.id)!.nome = e.target.value.trim(); })} />
            <select className="input" style={{ minHeight: 38, width: "auto" }} value={st.tipo} disabled={!pode} aria-label="Classificação"
              onChange={(e) => s.mutate("etapas", "Classificação da etapa", `${st.nome}: ${e.target.value}`, (x) => { const y = x.stages.find((z) => z.id === st.id)!; y.tipo = e.target.value as StageKind; if (y.tipo !== "perda") y.exigeMotivoPerda = false; })}>
              {TIPOS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
            {st.tipo === "perda" && <label className="check small"><input type="checkbox" checked={st.exigeMotivoPerda} disabled={!pode} onChange={() => s.mutate("etapas", "Motivo de perda", st.nome, (x) => { const y = x.stages.find((z) => z.id === st.id)!; y.exigeMotivoPerda = !y.exigeMotivoPerda; })} /> Exigir motivo</label>}
            <span className="small muted" style={{ marginLeft: "auto" }}>{qtd} oportunidades</span>
            {pode && <button className="icon-btn sm" disabled={qtd > 0} title={qtd > 0 ? "Mova as oportunidades antes de remover" : "Remover etapa"} aria-label={`Remover ${st.nome}`} onClick={() => confirm(`Remover a etapa “${st.nome}”?`) && s.mutate("etapas", "Etapa removida", st.nome, (x) => { x.stages = x.stages.filter((y) => y.id !== st.id); })}><I.trash size={16} /></button>}
          </div>
        );
      })}
      {pode && <button className="btn btn-ghost" style={{ width: "fit-content" }} onClick={() => s.mutate("etapas", "Etapa criada", "Nova etapa", (x) => { x.stages.push({ id: uid("st"), companyId: x.company.id, nome: "Nova etapa", ordem: Math.max(0, ...x.stages.map((y) => y.ordem)) + 1, tipo: "aberta", exigeMotivoPerda: false }); })}><I.plus size={16} /> Adicionar etapa</button>}
    </div>
  );
}

/* 4–5. Canais e Provedor de IA: ver ./integracoes.tsx */

/* 6. Base de conhecimento */
function Conhecimento() {
  const s = useStore();
  const d = s.data!;
  const pode = s.can("ia");
  const CATS: KnowledgeItem["categoria"][] = ["Perguntas frequentes", "Serviços", "Valores", "Horários", "Políticas", "Instruções"];
  const [edit, setEdit] = useState<Partial<KnowledgeItem> | null>(null);
  async function closeEdit() {
    const draft = edit;
    setEdit(null);
    if (draft?.arquivo && !draft.id) {
      const { error } = await sb().storage.from("crm-knowledge").remove([draft.arquivo.caminho]);
      if (error) s.toast("O rascunho foi fechado, mas o anexo permanece guardado. Tente novamente mais tarde.", "err");
    }
  }
  return (
    <div className="stack">
      <div className="row between"><h2>Base de conhecimento</h2>{pode && <button className="btn btn-primary btn-sm" onClick={() => setEdit({ categoria: "Perguntas frequentes", aprovado: true })}><I.plus size={16} /> Novo item</button>}</div>
      <Bloqueio perm="ia" />
      <p className="small muted">A IA usa somente itens aprovados. Sem resposta aqui, ela transfere para uma pessoa.</p>
      {pode && <AprenderRedes />}
      {pode && s.remote && <KnowledgeUpload companyId={d.company.id} onImport={setEdit} />}
      {CATS.map((cat) => {
        const itens = d.knowledge.filter((k) => k.categoria === cat);
        if (!itens.length) return null;
        return (
          <div key={cat}>
            <p className="eyebrow muted" style={{ margin: "12px 0 8px" }}>{cat}</p>
            {itens.map((k) => (
              <div key={k.id} className="row between" style={{ padding: 12, borderRadius: 12, background: "var(--hover)", marginBottom: 8, alignItems: "flex-start" }}>
                <div style={{ flex: 1 }}><b>{k.pergunta}</b><p className="small muted" style={{ marginTop: 4, whiteSpace: "pre-wrap" }}>{k.resposta.slice(0, 450)}{k.resposta.length > 450 ? "…" : ""}</p>
                  {k.arquivo && <button className="btn btn-ghost btn-sm" onClick={async () => {
                    const { data, error } = await sb().storage.from("crm-knowledge").download(k.arquivo!.caminho);
                    if (error || !data) { s.toast("Não foi possível baixar o arquivo.", "err"); return; }
                    const url = URL.createObjectURL(data); const link = document.createElement("a"); link.href = url; link.download = k.arquivo!.nome; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
                  }}>Baixar {k.arquivo.nome}</button>}
                </div>
                {k.fonte && <span className="chip iris" title="A IA aprendeu lendo as redes do negócio">{k.fonte.slice(0, 24)}</span>}
                {!k.aprovado && pode && <button className="btn btn-primary btn-sm" onClick={() => s.mutate("ia", "Conhecimento aprovado", k.pergunta, (x) => { const y = x.knowledge.find((z) => z.id === k.id); if (y) y.aprovado = true; }, "Aprovado: a IA já pode usar.")}>Aprovar</button>}
                <span className={`chip ${k.aprovado ? "ok" : "warn"}`}>{k.aprovado ? "Aprovado" : "Rascunho"}</span>
                {pode && <button className="icon-btn sm" onClick={() => setEdit(k)} aria-label={`Editar ${k.pergunta}`}><I.edit size={16} /></button>}
              </div>
            ))}
          </div>
        );
      })}
      {edit && (
        <Dialog title={edit.id ? "Editar item" : "Novo item"} onClose={closeEdit}
          footer={<>
            {edit.id && <button className="btn btn-danger" onClick={() => { s.mutate("ia", "Conhecimento removido", edit.pergunta ?? "", (x) => { x.knowledge = x.knowledge.filter((y) => y.id !== edit.id); }); setEdit(null); }}>Remover</button>}
            <button className="btn btn-ghost" onClick={closeEdit}>Fechar</button>
            <button className="btn btn-primary" disabled={!edit.pergunta?.trim() || !edit.resposta?.trim()} onClick={() => {
              s.mutate("ia", edit.id ? "Conhecimento atualizado" : "Conhecimento criado", edit.pergunta!, (x) => {
                if (edit.id) Object.assign(x.knowledge.find((y) => y.id === edit.id)!, edit);
                else x.knowledge.push({ id: uid("kb"), companyId: x.company.id, categoria: edit.categoria!, pergunta: edit.pergunta!.trim(), resposta: edit.resposta!.trim(), aprovado: !!edit.aprovado, arquivo: edit.arquivo });
              });
              setEdit(null);
            }}>Salvar</button>
          </>}>
          <div className="stack">
            <Field label="Categoria"><select className="input" value={edit.categoria} onChange={(e) => setEdit({ ...edit, categoria: e.target.value as KnowledgeItem["categoria"] })}>{CATS.map((c) => <option key={c}>{c}</option>)}</select></Field>
            <Field label="Pergunta ou tema"><input className="input" value={edit.pergunta ?? ""} onChange={(e) => setEdit({ ...edit, pergunta: e.target.value })} /></Field>
            {edit.arquivo && <p className="small">Material anexado · {edit.arquivo.nome}</p>}
            <Field label="Conteúdo para a IA" hint="Revise textos, preços e condições antes de aprovar."><textarea className="input" style={{ minHeight: 240 }} maxLength={120000} value={edit.resposta ?? ""} onChange={(e) => setEdit({ ...edit, resposta: e.target.value })} /></Field>
            <label className="check"><input type="checkbox" checked={!!edit.aprovado} onChange={(e) => setEdit({ ...edit, aprovado: e.target.checked })} /> Aprovado para uso pela IA</label>
          </div>
        </Dialog>
      )}
    </div>
  );
}

/** A IA lê o site e as redes sociais do negócio e sugere itens (ficam como rascunho até aprovar). */
function AprenderRedes() {
  const s = useStore();
  const d = s.data!;
  const [urls, setUrls] = useState<string[]>(() => { const l = (d.redesNegocio ?? []).map((r) => r.url); return l.length ? l : [""]; });
  const [lendo, setLendo] = useState(false);
  const [msg, setMsg] = useState<{ tipo: "ok" | "err"; texto: string } | null>(null);
  const status = new Map((d.redesNegocio ?? []).map((r) => [r.url, r]));
  async function aprender() {
    const lista = urls.map((u) => u.trim()).filter(Boolean);
    if (!lista.length) { setMsg({ tipo: "err", texto: "Coloque ao menos o site ou uma rede social." }); return; }
    setLendo(true); setMsg(null);
    try {
      const r = await fetch("/api/ia/aprender", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ companyId: d.company.id, urls: lista }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error ?? "Não foi possível ler agora.");
      await s.refresh();
      setMsg({ tipo: "ok", texto: j.novos ? `A IA encontrou ${j.novos} informação(ões) novas. Revise e aprove abaixo (aparecem como Rascunho).` : "Leitura concluída, mas nenhuma informação nova foi encontrada." });
    } catch (e) { setMsg({ tipo: "err", texto: (e as Error).message }); }
    finally { setLendo(false); }
  }
  return (
    <section className="aprender-redes">
      <div className="row between wrap"><b>Aprender com o site e as redes do negócio</b><span className="small muted">Instagram, Facebook, site, Google Maps…</span></div>
      <p className="small muted">Cole os endereços. A IA lê o que estiver público e cria perguntas e respostas para você revisar. O Instagram conectado em Canais é lido pelo acesso oficial da Meta (bio e posts recentes).</p>
      {urls.map((u, i) => {
        const st = status.get(u.trim());
        return (
          <div key={i} className="row" style={{ gap: 6 }}>
            <input className="input" value={u} placeholder={i === 0 ? "https://seusite.com.br" : "https://instagram.com/seuperfil"} onChange={(e) => setUrls(urls.map((x, j) => (j === i ? e.target.value : x)))} aria-label={`Endereço ${i + 1}`} />
            {st?.lidoEm && <span className="chip ok" title={`Lido em ${new Date(st.lidoEm).toLocaleString("pt-BR")}`}>Lido</span>}
            {st?.erro && <span className="chip warn" title={st.erro}>Atenção</span>}
            {urls.length > 1 && <button type="button" className="icon-btn sm" aria-label="Remover endereço" onClick={() => setUrls(urls.filter((_, j) => j !== i))}><I.close size={14} /></button>}
          </div>
        );
      })}
      {[...status.values()].filter((x) => x.erro && urls.includes(x.url)).map((x) => <p key={x.url} className="small" style={{ color: "var(--warn)" }}>{x.url}: {x.erro}</p>)}
      <div className="row wrap" style={{ gap: 8 }}>
        {urls.length < 8 && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setUrls([...urls, ""])}><I.plus size={14} /> Adicionar endereço</button>}
        <button type="button" className="btn btn-primary btn-sm" disabled={lendo || !s.remote} onClick={aprender}><I.sparkle size={15} /> {lendo ? "Lendo e aprendendo…" : "Ler e aprender"}</button>
      </div>
      {msg && <p className={`chip ${msg.tipo === "ok" ? "ok" : "err"}`} role="status" style={{ height: "auto", padding: 10, borderRadius: 12 }}>{msg.texto}</p>}
    </section>
  );
}

/* 7. Comportamento da IA (perguntas guiadas) */
function Comportamento() {
  const s = useStore();
  const d = s.data!;
  const pode = s.can("ia");
  const [b, setB] = useState<AiBehavior>(d.aiBehavior);
  const PERGUNTAS: [keyof AiBehavior, string, string][] = [
    ["apresentacao", "Como a IA deve se apresentar?", "Use {empresa} para o nome da empresa."],
    ["tom", "Qual é o tom das respostas?", "Ex.: acolhedor, direto, formal."],
    ["vocabulario", "Palavras para usar ou evitar?", ""],
    ["horarios", "Quais horários ela informa?", ""],
    ["qualificacao", "O que perguntar para qualificar o lead?", ""],
    ["condicoes", "Condições comerciais permitidas?", "Formas de pagamento, parcelamento."],
    ["revisao", "Quais assuntos sempre exigem revisão humana?", ""],
    ["encaminhamento", "Quando e como encaminhar para uma pessoa?", ""],
    ["nuncaDizer", "O que a IA nunca deve dizer?", "Promessas, prazos, dados de outros clientes."],
  ];
  return (
    <div className="stack">
      <h2>Comportamento da IA</h2>
      <Bloqueio perm="ia" />
      <fieldset className="stack" style={{ border: 0, padding: 0, margin: 0 }}>
        <legend style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>Perfil da IA</legend>
        <div className="grid g-2">
          {([["vendedor", "Vendedora consultiva", "Entende a necessidade, mostra benefícios da base de conhecimento, contorna objeções e conduz para o agendamento."],
             ["informativo", "Atendimento informativo", "Responde dúvidas com cordialidade, sem conduzir para a venda."]] as const).map(([k, t, desc]) => (
            <label key={k} className="card" style={{ animation: "none", padding: 14, cursor: pode ? "pointer" : "default", outline: (b.perfil ?? "vendedor") === k ? "2px solid var(--plum)" : undefined }}>
              <span className="row" style={{ gap: 8 }}><input type="radio" name="perfil" checked={(b.perfil ?? "vendedor") === k} disabled={!pode} onChange={() => setB({ ...b, perfil: k })} /><b>{t}</b></span>
              <span className="small muted" style={{ display: "block", marginTop: 6 }}>{desc}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {PERGUNTAS.map(([k, l, h]) => (
        <Field key={k} label={l} hint={h || undefined}>
          <textarea className="input" style={{ minHeight: 64 }} value={String(b[k])} disabled={!pode} onChange={(e) => setB({ ...b, [k]: e.target.value })} />
        </Field>
      ))}
      <div className="grid g-2">
        <Field label="Esperar antes de responder (s)" hint="Agrupa mensagens curtas. Entre 1 e 5 segundos."><input className="input" type="number" min={1} max={5} value={Math.min(5, Math.max(1, b.esperaAgruparSeg ?? 3))} disabled={!pode} onChange={(e) => setB({ ...b, esperaAgruparSeg: Math.min(5, Math.max(1, Number(e.target.value))) })} /></Field>
        <Field label="Guardar conversas por (dias)" hint="LGPD"><input className="input" type="number" min={30} max={3650} value={b.retencaoDias} disabled={!pode} onChange={(e) => setB({ ...b, retencaoDias: Number(e.target.value) })} /></Field>
      </div>
      {pode && <button className="btn btn-primary" style={{ width: "fit-content" }} onClick={() => s.mutate("ia", "Comportamento da IA", "Respostas guiadas atualizadas", (x) => { x.aiBehavior = b; })}>Salvar comportamento</button>}
    </div>
  );
}

/* 8. Memória da IA */
function Memoria() {
  const s = useStore();
  const d = s.data!;
  const [etapa, setEtapa] = useState<0 | 1 | 2>(0);
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState("");
  const msgsAfetadas = d.messages.filter((m) => !d.aiMemoryResetAt || m.criadoEm > d.aiMemoryResetAt).length;
  return (
    <div className="stack">
      <h2>Memória da IA</h2>
      <Bloqueio perm="ia" />
      <p>Reiniciar a memória faz a IA ignorar o contexto anterior das conversas ao sugerir ou responder.</p>
      <ul className="small muted" style={{ lineHeight: 1.8 }}>
        <li><b>Afetado:</b> contexto consultado pela IA em {d.conversations.length} conversas ({msgsAfetadas} mensagens deixam de ser enviadas ao provedor).</li>
        <li><b>Preservado:</b> histórico das conversas visível para a equipe, fichas dos clientes e base de conhecimento.</li>
        <li><b>Último reinício:</b> {d.aiMemoryResetAt ? new Date(d.aiMemoryResetAt).toLocaleString("pt-BR") : "nunca"}.</li>
      </ul>
      {s.can("ia") && etapa === 0 && <button className="btn btn-danger" style={{ width: "fit-content" }} onClick={() => setEtapa(1)}><I.refresh size={16} /> Reiniciar memória</button>}
      {etapa > 0 && (
        <Dialog title="Reiniciar memória da IA" subtitle="Confirme sua identidade para continuar." onClose={() => { setEtapa(0); setSenha(""); }}
          footer={<>
            <button className="btn btn-ghost" onClick={() => setEtapa(0)}>Fechar</button>
            <button className="btn btn-danger" onClick={async () => {
              // Demonstração: reautenticação com a senha de demonstração. Em produção: supabase.auth.reauthenticate().
              const ok = await s.reauth(senha);
              if (!ok) return setErro("Senha incorreta.");
              s.mutate("ia", "Memória da IA reiniciada", `${d.conversations.length} conversas afetadas; histórico e base preservados`, (x) => { x.aiMemoryResetAt = new Date().toISOString(); }, "Memória da IA reiniciada.");
              setEtapa(0); setSenha("");
            }}>Confirmar reinício</button>
          </>}>
          <Field label="Sua senha" error={erro}><input className="input" type="password" value={senha} onChange={(e) => { setSenha(e.target.value); setErro(""); }} autoComplete="current-password" /></Field>
        </Dialog>
      )}
    </div>
  );
}

/* 9. Modelos e notificações */
function Modelos() {
  const s = useStore();
  const d = s.data!;
  const pode = s.can("ia");
  const [sel, setSel] = useState(d.templates[0]?.id ?? "");
  const t = d.templates.find((x) => x.id === sel);
  const [texto, setTexto] = useState(t?.texto ?? "");
  useEffect(() => setTexto(d.templates.find((x) => x.id === sel)?.texto ?? ""), [sel, d.templates]);
  return (
    <div className="stack">
      <h2>Modelos de mensagens e notificações</h2>
      <Bloqueio perm="ia" />
      <div className="row wrap">
        <select className="input" style={{ width: "auto" }} value={sel} onChange={(e) => setSel(e.target.value)} aria-label="Modelo">{d.templates.map((x) => <option key={x.id} value={x.id}>{x.titulo}</option>)}</select>
        {pode && <button className="btn btn-ghost btn-sm" onClick={() => s.mutate("ia", "Modelo criado", "Novo modelo", (x) => { x.templates.push({ id: uid("tp"), companyId: x.company.id, canal: "whatsapp", titulo: "Novo modelo", texto: "Olá, {nome}! " }); })}><I.plus size={16} /> Novo modelo</button>}
      </div>
      <Field label="Texto" hint="campos: {nome} {empresa} {servico} {data} {hora}"><textarea className="input" value={texto} disabled={!pode} onChange={(e) => setTexto(e.target.value)} /></Field>
      <div className="suggest"><b className="small">Prévia</b><p>{preencherModelo(texto, { nome: "Júlia", empresa: d.company.nome, servico: "Maquiagem", data: "12/12", hora: "10:00" })}</p></div>
      {pode && t && <button className="btn btn-primary" style={{ width: "fit-content" }} onClick={() => s.mutate("ia", "Modelo atualizado", t.titulo, (x) => { x.templates.find((y) => y.id === t.id)!.texto = texto; })}>Salvar modelo</button>}
      <h3 style={{ marginTop: 16 }}>Lembretes</h3>
      <div className="grid g-2">
        <Field label="Lembrete do agendamento (horas antes)"><input className="input" type="number" min={1} max={168} defaultValue={d.lembreteHorasAntes} disabled={!pode} onBlur={(e) => s.mutate("ia", "Lembretes", `${e.target.value} h antes`, (x) => { x.lembreteHorasAntes = Number(e.target.value) || 24; })} /></Field>
        <Field label="Retorno padrão após atendimento (dias)"><input className="input" type="number" min={1} max={365} defaultValue={d.retornoPadraoDias} disabled={!pode} onBlur={(e) => s.mutate("ia", "Retorno padrão", `${e.target.value} dias`, (x) => { x.retornoPadraoDias = Number(e.target.value) || 30; })} /></Field>
      </div>
      <p className="small muted">Promoções só são preparadas para clientes com consentimento de marketing, sempre com revisão antes do envio.</p>
    </div>
  );
}

/* 10. Auditoria e dados */
function Auditoria() {
  const s = useStore();
  const d = s.data!;
  function exportar() {
    if (!s.can("exportar")) return s.toast("Seu cargo não permite exportar dados.", "err");
    const linhas = [["id", "nome", "whatsapp", "nascimento", "origem", "cadastro", "ultimo_atendimento", "arquivado"], ...d.clients.map((c) => [c.id, c.nome, c.whatsapp ?? "", c.nascimento ?? "", c.origem ?? "", c.criadoEm ?? "", c.ultimoAtendimento ?? "", String(c.arquivado)])];
    const csv = linhas.map((l) => l.map((v) => `"${v.replace(/"/g, '""')}"`).join(";")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }));
    a.download = `clientes-${d.company.nome.toLowerCase().replace(/\W+/g, "-")}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    s.mutate("exportar", "Exportação", `${d.clients.length} clientes exportados em CSV`, () => {}, "Exportação concluída.");
  }
  return (
    <div className="stack">
      <div className="row between wrap"><h2>Auditoria e dados</h2>
        <div className="row"><button className="btn btn-ghost btn-sm" onClick={exportar}>Exportar clientes (CSV)</button>
          {!s.remote && <button className="btn btn-ghost btn-sm" onClick={() => confirm("Restaurar os dados fictícios iniciais da demonstração?") && s.resetDemo()}>Restaurar demonstração</button>}</div>
      </div>
      <p className="small muted">Registro somente de acréscimo: entradas não podem ser editadas nem apagadas.</p>
      <table className="table">
        <thead><tr><th>Quando</th><th>Quem</th><th>Ação</th><th>Detalhes</th></tr></thead>
        <tbody>
          {d.audit.slice(0, 100).map((a) => (
            <tr key={a.id}><td className="num small">{new Date(a.quando).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</td><td>{a.autor}</td><td><b>{a.acao}</b></td><td className="small muted">{a.detalhes}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
