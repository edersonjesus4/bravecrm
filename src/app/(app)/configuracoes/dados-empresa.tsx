"use client";
// Dados da empresa: informações básicas que a IA usa para responder os clientes (endereço, pagamento, horários…).
import { useState } from "react";
import { useStore } from "@/lib/store";
import { Field } from "@/components/ui";
import type { PerfilEmpresa } from "@/lib/types";
import { SEGMENTOS, termos, type Termos } from "@/lib/segmentos";

const CAMPOS: { k: keyof PerfilEmpresa; rotulo: string; dica?: string; longo?: boolean; ph?: string }[] = [
  { k: "descricao", rotulo: "Sobre o negócio", longo: true, ph: "Ex.: Estúdio especializado em furo humanizado, piercing e maquiagem, atendendo há 8 anos." },
  { k: "endereco", rotulo: "Endereço", ph: "Rua, número, sala — bairro" },
  { k: "referencia", rotulo: "Ponto de referência", ph: "Ex.: ao lado da farmácia, 2º andar" },
  { k: "cidade", rotulo: "Cidade / UF", ph: "Ex.: Porto Alegre / RS" },
  { k: "horarios", rotulo: "Horário de funcionamento", ph: "Ex.: seg a sex 9h–19h; sáb 9h–14h" },
  { k: "telefone", rotulo: "Telefone / WhatsApp de atendimento" },
  { k: "email", rotulo: "E-mail de contato" },
  { k: "instagram", rotulo: "Instagram", ph: "@seuperfil" },
  { k: "site", rotulo: "Site", ph: "https://" },
  { k: "formasPagamento", rotulo: "Formas de pagamento", ph: "Ex.: Pix, cartão em até 3x sem juros, dinheiro" },
  { k: "estacionamento", rotulo: "Estacionamento", ph: "Ex.: vaga gratuita na frente / estacionamento conveniado" },
  { k: "acessibilidade", rotulo: "Acessibilidade", ph: "Ex.: térreo, com rampa" },
  { k: "publico", rotulo: "Público atendido", ph: "Ex.: bebês a partir de 2 meses, adultos" },
  { k: "diferenciais", rotulo: "Diferenciais", longo: true, ph: "Ex.: materiais esterilizados, joias antialérgicas, atendimento humanizado" },
  { k: "politicaCancelamento", rotulo: "Política de remarcação e cancelamento", longo: true, ph: "Ex.: remarcação gratuita com 24h de antecedência" },
  { k: "observacoes", rotulo: "Outras informações importantes", longo: true },
  { k: "linkAvaliacao", rotulo: "Link para avaliar no Google", dica: "Usado na pesquisa de satisfação para pedir avaliação a quem deu nota alta.", ph: "https://g.page/r/…" },
];

export function DadosEmpresa() {
  const s = useStore();
  const d = s.data!;
  const pode = s.can("ia");
  const [f, setF] = useState<PerfilEmpresa>(() => ({ ...(d.perfilEmpresa ?? {}) }));
  const preenchidos = CAMPOS.filter((c) => (f[c.k] ?? "").toString().trim()).length;
  return (
    <div className="stack">
      <div>
        <h2>Dados da empresa</h2>
        <p className="muted small" style={{ marginTop: 6 }}>A IA usa estas informações para responder os clientes com segurança (endereço, horários, pagamento, estacionamento…). Preencha só o que for verdade — o que ficar em branco, a IA não inventa: ela diz que vai confirmar com a equipe.</p>
        <div className="progresso" style={{ marginTop: 12 }} aria-label={`${preenchidos} de ${CAMPOS.length} preenchidos`}><span style={{ width: `${(preenchidos / CAMPOS.length) * 100}%` }} /></div>
        <p className="small muted" style={{ marginTop: 6 }}>{preenchidos} de {CAMPOS.length} informações preenchidas</p>
      </div>
      <div className="grid g-2">
        {CAMPOS.map((c) => (
          <div key={c.k} style={c.longo ? { gridColumn: "1 / -1" } : undefined}>
            <Field label={c.rotulo} hint={c.dica}>
              {c.longo
                ? <textarea className="input" rows={3} value={f[c.k] ?? ""} placeholder={c.ph} disabled={!pode} onChange={(e) => setF({ ...f, [c.k]: e.target.value })} />
                : <input className="input" value={f[c.k] ?? ""} placeholder={c.ph} disabled={!pode} onChange={(e) => setF({ ...f, [c.k]: e.target.value })} />}
            </Field>
          </div>
        ))}
      </div>
      {pode && <button className="btn btn-primary" style={{ width: "fit-content" }} onClick={() => s.mutate("ia", "Dados da empresa", "Informações para a IA", (x) => {
        const limpo: PerfilEmpresa = {};
        for (const c of CAMPOS) { const v = (f[c.k] ?? "").toString().trim().slice(0, 1500); if (v) limpo[c.k] = v; }
        x.perfilEmpresa = limpo;
      }, "Dados da empresa salvos. A IA já usa nas próximas respostas.")}>Salvar dados da empresa</button>}
      <SegmentoTermos />
    </div>
  );
}

/** Tipo de negócio e vocabulário (cliente/aluno/paciente, serviço/produto/curso…). */
function SegmentoTermos() {
  const s = useStore();
  const d = s.data!;
  const pode = s.can("servicos");
  const [modelo, setModelo] = useState(d.segmentoModelo ?? "");
  const [t, setT] = useState<Termos>(() => termos(d));
  const campos: [keyof Termos, string][] = [["cliente", "Quem compra (singular)"], ["clientes", "Quem compra (plural)"], ["servico", "O que vende (singular)"], ["servicos", "O que vende (plural)"], ["atendimento", "O encontro com o cliente"], ["agendamento", "O que se marca na agenda"]];
  return (
    <section className="card" style={{ animation: "none", marginTop: 12 }}>
      <h3>Tipo de negócio e vocabulário</h3>
      <p className="small muted" style={{ marginTop: 4 }}>O Brave serve para qualquer negócio. Escolha o tipo e ajuste os nomes: a IA e as telas passam a falar do seu jeito (ex.: “alunos” e “cursos”, “pacientes” e “consultas”). Para trocar também o funil e os exemplos, use a Configuração guiada (clique na sua foto).</p>
      <div className="grid g-2" style={{ marginTop: 10 }}>
        <label className="field"><span>Tipo de negócio</span>
          <select className="input" value={modelo} disabled={!pode} onChange={(e) => { setModelo(e.target.value); const m = SEGMENTOS.find((x) => x.id === e.target.value); if (m) setT(m.termos); }}>
            <option value="">Escolha…</option>
            {SEGMENTOS.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
          </select>
        </label>
        {campos.map(([k, rot]) => <label key={k} className="field"><span>{rot}</span><input className="input" value={t[k]} disabled={!pode} onChange={(e) => setT({ ...t, [k]: e.target.value.slice(0, 30) })} /></label>)}
      </div>
      {pode && <button className="btn btn-ghost btn-sm" style={{ marginTop: 10 }} onClick={() => s.mutate("servicos", "Tipo de negócio", modelo || "personalizado", (x) => {
        x.segmentoModelo = modelo || undefined;
        const m = SEGMENTOS.find((y) => y.id === modelo);
        if (m && m.id !== "outro") x.company.segmento = m.nome;
        x.termos = Object.fromEntries(Object.entries(t).map(([k, v]) => [k, v.trim() || termos(null)[k as keyof Termos]])) as Termos;
      }, "Tipo de negócio e vocabulário salvos.")}>Salvar tipo e vocabulário</button>}
    </section>
  );
}
