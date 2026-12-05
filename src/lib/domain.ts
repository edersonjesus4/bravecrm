// Regras de negócio puras (sem React, sem banco). Testadas em tests/domain.test.ts.
import type {
  Appointment,
  AppointmentItem,
  Availability,
  Cargo,
  Client,
  CompanyData,
  Opportunity,
  Service,
  Stage,
} from "./types";

export const DAY_MS = 86_400_000;

/* ---------------- Datas e formatação ---------------- */

export function idade(nascimento?: string, hoje = new Date()): number | null {
  if (!nascimento) return null;
  const [a, m, d] = nascimento.split("-").map(Number);
  if (!a || !m || !d) return null;
  let anos = hoje.getFullYear() - a;
  const antesDoAniversario =
    hoje.getMonth() + 1 < m || (hoje.getMonth() + 1 === m && hoje.getDate() < d);
  if (antesDoAniversario) anos -= 1;
  return anos >= 0 && anos < 130 ? anos : null;
}

export function brl(valor: number): string {
  return valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export function duracaoTexto(min: number): string {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const r = min % 60;
  return r ? `${h} h ${r} min` : `${h} h`;
}

export function dataCurta(iso: string | null | undefined): string {
  if (!iso) return "Data não registrada";
  return new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
}

export function dataLonga(iso: string | null | undefined): string {
  if (!iso) return "Data não registrada";
  return new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
}

export function hora(iso: string): string {
  return new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

export function mesmoDia(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

export function inicioDoDia(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export function inicioDaSemana(d: Date): Date {
  const s = inicioDoDia(d);
  s.setDate(s.getDate() - s.getDay());
  return s;
}

/* ---------------- Telefones e identidade ---------------- */

/** Normaliza para dígitos com DDI 55. Aceita "(11) 98888-7777" e "+55 11 ...". */
export function normalizarTelefone(entrada: string): string {
  const d = entrada.replace(/\D/g, "");
  if (!d) return "";
  if (d.startsWith("55") && d.length >= 12) return d;
  if (d.length === 10 || d.length === 11) return "55" + d;
  return d;
}

export function telefoneValido(entrada: string): boolean {
  const n = normalizarTelefone(entrada);
  return /^55\d{10,11}$/.test(n);
}

export function telefoneTexto(n?: string): string {
  if (!n) return "Sem WhatsApp";
  const d = n.startsWith("55") ? n.slice(2) : n;
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return n;
}

export function iniciais(nome: string): string {
  const p = nome.trim().split(/\s+/).filter(Boolean);
  if (!p.length) return "?";
  return ((p[0]?.[0] ?? "") + (p.length > 1 ? p[p.length - 1]?.[0] ?? "" : "")).toUpperCase();
}

/** Procura fichas que provavelmente são a mesma pessoa (telefone ou identificador do canal). */
export function possiveisDuplicados(
  clients: Client[],
  alvo: { whatsapp?: string; identificador?: string; ignorarId?: string },
): Client[] {
  const tel = alvo.whatsapp ? normalizarTelefone(alvo.whatsapp) : "";
  const ident = alvo.identificador?.trim().toLowerCase();
  return clients.filter((c) => {
    if (c.id === alvo.ignorarId) return false;
    if (tel && c.whatsapp && normalizarTelefone(c.whatsapp) === tel) return true;
    if (ident && c.identidades.some((i) => i.identificador.toLowerCase() === ident)) return true;
    return false;
  });
}

/* ---------------- Modelos de mensagem ---------------- */

export function preencherModelo(texto: string, campos: Record<string, string | undefined>): string {
  return texto.replace(/\{(\w+)\}/g, (_, k: string) => campos[k] ?? "");
}

export function linkWhatsApp(telefone: string, mensagem: string): string {
  return `https://wa.me/${normalizarTelefone(telefone)}?text=${encodeURIComponent(mensagem)}`;
}

/* ---------------- Agenda ---------------- */

export function duracaoTotal(itens: AppointmentItem[]): number {
  return itens.reduce((s, i) => s + i.duracaoMin, 0);
}

export function valorTotal(itens: AppointmentItem[]): number {
  return itens.reduce((s, i) => s + i.preco, 0);
}

/** Congela preço e duração vigentes no momento do agendamento. */
export function congelarItens(services: Service[], ids: string[]): AppointmentItem[] {
  return ids
    .map((id) => services.find((s) => s.id === id))
    .filter((s): s is Service => Boolean(s))
    .map((s) => ({ serviceId: s.id, nome: s.nome, preco: s.preco, duracaoMin: s.duracaoMin }));
}

export function fimDoAgendamento(a: Pick<Appointment, "inicio" | "itens">): Date {
  return new Date(new Date(a.inicio).getTime() + duracaoTotal(a.itens) * 60_000);
}

/** Agendamentos ativos que se sobrepõem ao intervalo proposto. */
export function conflitos(
  agenda: Appointment[],
  proposta: { id?: string; inicio: string; itens: AppointmentItem[]; responsavelId?: string },
): Appointment[] {
  const ini = new Date(proposta.inicio).getTime();
  const fim = fimDoAgendamento(proposta).getTime();
  return agenda.filter((a) => {
    if (a.id === proposta.id) return false;
    if (a.status === "cancelado" || a.status === "concluido") return false;
    if (proposta.responsavelId && a.responsavelId && a.responsavelId !== proposta.responsavelId) return false;
    const ai = new Date(a.inicio).getTime();
    const af = fimDoAgendamento(a).getTime();
    return ai < fim && ini < af;
  });
}

/** Verifica se o intervalo cabe no expediente do dia. */
export function dentroDoExpediente(
  disponibilidade: Availability[],
  proposta: { inicio: string; itens: AppointmentItem[] },
): boolean {
  const ini = new Date(proposta.inicio);
  const dia = disponibilidade.find((d) => d.diaSemana === ini.getDay());
  if (!dia || dia.folga) return false;
  const toMin = (h: string) => {
    const [hh, mm] = h.split(":").map(Number);
    return (hh ?? 0) * 60 + (mm ?? 0);
  };
  const inicioMin = ini.getHours() * 60 + ini.getMinutes();
  const fimMin = inicioMin + duracaoTotal(proposta.itens);
  return inicioMin >= toMin(dia.inicio) && fimMin <= toMin(dia.fim);
}

/** Move para outro dia preservando o horário. */
export function moverParaDia(inicioIso: string, novoDia: Date): string {
  const o = new Date(inicioIso);
  const n = new Date(novoDia.getFullYear(), novoDia.getMonth(), novoDia.getDate(), o.getHours(), o.getMinutes());
  return n.toISOString();
}

/* ---------------- Carteira ---------------- */

/** Data mais recente entre os atendimentos registrados e a informada à mão (clientes antigos). */
export function ultimoAtendimentoDe(c: Client): string | null {
  const datas = [c.ultimoAtendimento, c.ultimoAtendimentoManual].filter(Boolean) as string[];
  if (!datas.length) return null;
  return datas.map((x) => (x.length === 10 ? `${x}T12:00:00` : x)).sort().at(-1)!;
}

export function diasSemAtendimento(c: Client, hoje = new Date()): number | null {
  const ult = ultimoAtendimentoDe(c);
  if (!ult) return null;
  return Math.max(0, Math.floor((inicioDoDia(hoje).getTime() - inicioDoDia(new Date(ult)).getTime()) / DAY_MS));
}

/* ---------------- Funil: etapa de agendados ---------------- */

/** Etapa de “agendados”: a marcada como agendamento ou, se não houver, a que tem “agend”/“marcad” no nome. */
export function etapaAgendados(d: CompanyData) {
  return d.stages.find((s) => s.tipo === "agendamento") ?? d.stages.find((s) => s.tipo === "aberta" && /agend|marcad/i.test(s.nome));
}

/**
 * Cliente entrou na agenda ou ganhou um follow-up: vai para a etapa de agendados do funil
 * (cria a oportunidade se ainda não houver uma em aberto). Não mexe em quem já foi atendido/perdido.
 * Devolve o texto para a linha do tempo (ou null se nada mudou).
 */
export function moverParaAgendados(d: CompanyData, clientId: string, serviceIds: string[] = [], valor?: number): string | null {
  const alvo = etapaAgendados(d);
  if (!alvo) return null;
  const tipo = (id: string) => d.stages.find((s) => s.id === id)?.tipo;
  const agora = new Date().toISOString();
  let op = d.opportunities.filter((o) => o.clientId === clientId && !o.arquivada && (tipo(o.stageId) === "aberta" || tipo(o.stageId) === "agendamento")).sort((a, b) => b.atualizadoEm.localeCompare(a.atualizadoEm))[0];
  if (!op) {
    op = { id: uid("op"), companyId: d.company.id, clientId, stageId: alvo.id, serviceIds, valor: valor ?? 0, criadoEm: agora, atualizadoEm: agora, versao: 1, arquivada: false };
    d.opportunities.unshift(op);
    return `Entrou no funil em ${alvo.nome}`;
  }
  if (op.stageId === alvo.id) return null;
  const de = d.stages.find((s) => s.id === op!.stageId)?.nome ?? "—";
  op.stageId = alvo.id; op.atualizadoEm = agora; op.versao++;
  if (serviceIds.length) op.serviceIds = serviceIds;
  if (valor != null && valor > 0) op.valor = valor;
  return `Passou de ${de} para ${alvo.nome}`;
}

/* ---------------- Retornos automáticos ---------------- */

/**
 * Atendimento concluído (agenda, registro manual ou funil “Atendido”): cria um follow-up de retorno
 * para cada serviço, no prazo de retorno do serviço (ou o padrão da empresa). Não duplica retornos pendentes.
 */
export function agendarRetornos(d: CompanyData, clientId: string, servicos: { serviceId?: string; nome: string }[], baseISO: string | null, responsavelId?: string): number {
  const base = baseISO ? new Date(baseISO) : new Date();
  const ref = base.getTime() > Date.now() ? new Date() : base;
  let criados = 0;
  const vistos = new Set<string>();
  for (const s of servicos) {
    const nome = s.nome?.trim();
    if (!nome || vistos.has(nome.toLowerCase())) continue;
    vistos.add(nome.toLowerCase());
    const svc = d.services.find((x) => x.id === s.serviceId) ?? d.services.find((x) => x.nome.toLowerCase() === nome.toLowerCase());
    const dias = svc?.retornoDias ?? d.retornoPadraoDias ?? 30;
    if (!dias || dias <= 0) continue;
    const ja = d.followUps.some((f) => f.clientId === clientId && f.status === "pendente" && f.titulo.startsWith("Retorno") && f.titulo.toLowerCase().includes(nome.toLowerCase()));
    if (ja) continue;
    const prazo = new Date(ref.getTime() + dias * 86_400_000);
    prazo.setHours(10, 0, 0, 0);
    d.followUps.push({ id: uid("fu"), companyId: d.company.id, clientId, titulo: `Retorno de ${dias} dias após ${nome}`, prazo: prazo.toISOString(), responsavelId, status: "pendente", criadoEm: new Date().toISOString() });
    criados++;
  }
  return criados;
}

/* ---------------- Permissões ---------------- */

export const CARGOS_GESTAO: Cargo[] = ["Dono", "Administrador", "Gerente", "Gestor", "Supervisor", "Diretor", "CEO"];

export type Permissao =
  | "editar"
  | "servicos"
  | "etapas"
  | "equipe"
  | "canais"
  | "ia"
  | "auditoria"
  | "excluir_definitivo"
  | "exportar"
  | "perfil";

export function pode(cargo: Cargo | undefined, p: Permissao): boolean {
  if (p === "perfil") return Boolean(cargo); // todos editam os próprios dados
  if (!cargo || cargo === "Somente leitura") return false;
  if (p === "editar") return true;
  if (p === "excluir_definitivo" || p === "equipe") return cargo === "Dono" || cargo === "Administrador";
  return CARGOS_GESTAO.includes(cargo);
}

/* ---------------- Indicadores do Dashboard ---------------- */

export interface Indicadores {
  funil: {
    novosLeads: number; // oportunidades criadas no período
    abertas: number;
    porEtapa: { etapa: Stage; quantidade: number }[];
    ganhos: number;
    perdas: number;
    /** ganhos / (ganhos + perdas) das oportunidades encerradas no período. null = sem dados. */
    conversao: number | null;
    valorAberto: number;
  };
  agenda: {
    hoje: Appointment[];
    semana: number;
    concluidos: number;
    cancelados: number;
    minutosAgendados: number;
  };
  carteira: { total: number; atendidos: number; maisTempoSem: { client: Client; dias: number }[] };
  chat: {
    abertas: number;
    aguardando: number;
    humano: number;
    porCanal: Record<string, number>;
    naoLidas: number;
  };
  followUps: { pendentes: number; vencidas: number; concluidas: number };
  receitaPeriodo: number;
  serieReceita: { rotulo: string; valor: number }[];
}

export function periodoInicio(periodo: "7d" | "30d" | "90d", hoje = new Date()): Date {
  const dias = periodo === "7d" ? 7 : periodo === "30d" ? 30 : 90;
  return new Date(inicioDoDia(hoje).getTime() - (dias - 1) * DAY_MS);
}

export function calcularIndicadores(
  d: CompanyData,
  periodo: "7d" | "30d" | "90d",
  hoje = new Date(),
): Indicadores {
  const desde = periodoInicio(periodo, hoje).getTime();
  const noPeriodo = (iso?: string | null) => !!iso && new Date(iso).getTime() >= desde;
  const ativos = new Set(d.clients.filter((c) => !c.arquivado).map((c) => c.id));
  const opps = d.opportunities.filter((o) => !o.arquivada && ativos.has(o.clientId));
  const stageById = new Map(d.stages.map((s) => [s.id, s]));
  const tipo = (o: Opportunity) => stageById.get(o.stageId)?.tipo ?? "aberta";

  const abertasLista = opps.filter((o) => tipo(o) === "aberta" || tipo(o) === "agendamento");
  const encerradas = opps.filter((o) => (tipo(o) === "concluido" || tipo(o) === "perda") && noPeriodo(o.atualizadoEm));
  const ganhos = encerradas.filter((o) => tipo(o) === "concluido").length;
  const perdas = encerradas.filter((o) => tipo(o) === "perda").length;

  const ordenadas = [...d.stages].sort((a, b) => a.ordem - b.ordem);
  const porEtapa = ordenadas.map((etapa) => ({
    etapa,
    quantidade: opps.filter((o) => o.stageId === etapa.id).length,
  }));

  const hojeIni = inicioDoDia(hoje);
  const semanaIni = inicioDaSemana(hoje).getTime();
  const semanaFim = semanaIni + 7 * DAY_MS;
  const ag = d.appointments.filter((a) => ativos.has(a.clientId));
  const agHoje = ag
    .filter((a) => mesmoDia(new Date(a.inicio), hojeIni) && a.status !== "cancelado")
    .sort((a, b) => a.inicio.localeCompare(b.inicio));
  const agSemana = ag.filter((a) => {
    const t = new Date(a.inicio).getTime();
    return t >= semanaIni && t < semanaFim && a.status !== "cancelado";
  });

  const clientes = d.clients.filter((c) => !c.arquivado);
  const atendidos = clientes.filter((c) => ultimoAtendimentoDe(c));
  const maisTempoSem = atendidos
    .map((client) => ({ client, dias: diasSemAtendimento(client, hoje) ?? 0 }))
    .sort((a, b) => b.dias - a.dias)
    .slice(0, 4);

  const conv = d.conversations.filter((c) => c.status !== "encerrada");
  const porCanal: Record<string, number> = { whatsapp: 0, instagram: 0, facebook: 0, tiktok: 0 };
  for (const c of conv) porCanal[c.canal] = (porCanal[c.canal] ?? 0) + 1;

  const hojeStr = hojeIni.getTime();
  const fu = d.followUps.filter((f) => ativos.has(f.clientId));
  const pend = fu.filter((f) => f.status === "pendente");

  const recsPeriodo = d.records.filter((r) => noPeriodo(r.data));
  const dias = periodo === "7d" ? 7 : periodo === "30d" ? 30 : 90;
  const balde = dias <= 7 ? 1 : dias <= 30 ? 5 : 15;
  const serie: { rotulo: string; valor: number }[] = [];
  for (let i = 0; i < dias; i += balde) {
    const ini = desde + i * DAY_MS;
    const fim = ini + balde * DAY_MS;
    const valor = recsPeriodo
      .filter((r) => {
        const t = new Date(r.data as string).getTime();
        return t >= ini && t < fim;
      })
      .reduce((s, r) => s + r.valor, 0);
    serie.push({
      rotulo: new Date(ini).toLocaleDateString("pt-BR", balde === 1 ? { weekday: "short" } : { day: "2-digit", month: "2-digit" }),
      valor,
    });
  }

  return {
    funil: {
      novosLeads: opps.filter((o) => noPeriodo(o.criadoEm)).length,
      abertas: abertasLista.length,
      porEtapa,
      ganhos,
      perdas,
      conversao: ganhos + perdas > 0 ? ganhos / (ganhos + perdas) : null,
      valorAberto: abertasLista.reduce((s, o) => s + o.valor, 0),
    },
    agenda: {
      hoje: agHoje,
      semana: agSemana.length,
      concluidos: ag.filter((a) => a.status === "concluido" && noPeriodo(a.inicio)).length,
      cancelados: ag.filter((a) => a.status === "cancelado" && noPeriodo(a.inicio)).length,
      minutosAgendados: agSemana.reduce((s, a) => s + duracaoTotal(a.itens), 0),
    },
    carteira: { total: clientes.length, atendidos: atendidos.length, maisTempoSem },
    chat: {
      abertas: conv.length,
      aguardando: conv.filter((c) => c.status === "aguardando").length,
      humano: conv.filter((c) => c.status === "humano").length,
      porCanal,
      naoLidas: conv.reduce((s, c) => s + c.naoLidas, 0),
    },
    followUps: {
      pendentes: pend.length,
      vencidas: pend.filter((f) => new Date(f.prazo).getTime() < hojeStr).length,
      concluidas: fu.filter((f) => f.status === "concluida").length,
    },
    receitaPeriodo: recsPeriodo.reduce((s, r) => s + r.valor, 0),
    serieReceita: serie,
  };
}

/* ---------------- Perdidos e novos ---------------- */

/** Oportunidade perdida que define o cliente como “perdido” (a mais recente, sem outra em aberto). */
export function perdaDoCliente(d: CompanyData, clientId: string): Opportunity | undefined {
  const tipo = (id: string) => d.stages.find((s) => s.id === id)?.tipo;
  const ops = d.opportunities.filter((o) => o.clientId === clientId && !o.arquivada);
  if (ops.some((o) => tipo(o.stageId) === "aberta" || tipo(o.stageId) === "agendamento")) return undefined;
  return ops.filter((o) => tipo(o.stageId) === "perda").sort((a, b) => b.atualizadoEm.localeCompare(a.atualizadoEm))[0];
}

/** Contato que chegou hoje (cadastro ou primeira mensagem do dia) — recebe a etiqueta “Novo”. */
export function contatoNovo(d: CompanyData, opts: { client?: Client; conversationId?: string }, hoje = new Date()): boolean {
  if (opts.client?.criadoEm && mesmoDia(new Date(opts.client.criadoEm), hoje)) return true;
  const convIds = opts.conversationId ? [opts.conversationId] : opts.client ? d.conversations.filter((c) => c.clientId === opts.client!.id).map((c) => c.id) : [];
  return convIds.some((id) => {
    const primeira = d.messages.find((m) => m.conversationId === id && m.autor !== "sistema");
    return !!primeira && mesmoDia(new Date(primeira.criadoEm), hoje);
  });
}

/** Ordem alfabética em português (acentos e maiúsculas não atrapalham). */
export const porNome = <T extends { nome: string }>(a: T, b: T) => a.nome.localeCompare(b.nome, "pt-BR", { sensitivity: "base" });

/** Produção em reais: atendimentos realizados por semana ou mês (mais antigo → mais recente). */
export function producaoPorPeriodo(d: CompanyData, modo: "semana" | "mes", quantidade: number, hoje = new Date()) {
  const baldes: { rotulo: string; ini: number; fim: number; realizado: number; atendimentos: number; agendado: number }[] = [];
  for (let i = quantidade - 1; i >= 0; i--) {
    let ini: Date, fim: Date, rotulo: string;
    if (modo === "mes") {
      ini = new Date(hoje.getFullYear(), hoje.getMonth() - i, 1);
      fim = new Date(hoje.getFullYear(), hoje.getMonth() - i + 1, 1);
      rotulo = ini.toLocaleDateString("pt-BR", { month: "short" }).replace(".", "") + (ini.getMonth() === 0 || i === quantidade - 1 ? `/${String(ini.getFullYear()).slice(2)}` : "");
    } else {
      ini = new Date(inicioDaSemana(hoje).getTime() - i * 7 * DAY_MS);
      fim = new Date(ini.getTime() + 7 * DAY_MS);
      rotulo = ini.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
    }
    baldes.push({ rotulo, ini: ini.getTime(), fim: fim.getTime(), realizado: 0, atendimentos: 0, agendado: 0 });
  }
  for (const r of d.records) {
    if (!r.data) continue;
    const t = new Date(r.data).getTime();
    const b = baldes.find((x) => t >= x.ini && t < x.fim);
    if (b) { b.realizado += r.valor; b.atendimentos++; }
  }
  for (const a of d.appointments) {
    if (a.status === "cancelado" || a.status === "concluido") continue;
    const t = new Date(a.inicio).getTime();
    const b = baldes.find((x) => t >= x.ini && t < x.fim);
    if (b) b.agendado += valorTotal(a.itens);
  }
  return baldes;
}

export function uid(prefixo: string): string {
  const r =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID().replace(/-/g, "").slice(0, 12)
      : Math.random().toString(36).slice(2, 14);
  return `${prefixo}_${r}`;
}

/* ---------------- Funil: leads parados ---------------- */

/** Marcos (em dias sem movimentação) que disparam alerta de lead parado. */
export const MARCOS_PARADO = [5, 10, 15, 30] as const;
export type MarcoParado = (typeof MARCOS_PARADO)[number];

/** Dias inteiros desde a última atualização da oportunidade. */
export function diasParadoNoFunil(op: Pick<Opportunity, "atualizadoEm">, hoje = new Date()): number {
  return Math.max(0, Math.floor((hoje.getTime() - new Date(op.atualizadoEm).getTime()) / DAY_MS));
}

/** Maior marco atingido, ou null se ainda não chegou a 5 dias. */
export function marcoParado(dias: number): MarcoParado | null {
  let marco: MarcoParado | null = null;
  for (const m of MARCOS_PARADO) if (dias >= m) marco = m;
  return marco;
}

/** Oportunidades abertas paradas (fora de concluído/perda), dos mais parados para os menos. */
export function leadsParados(d: CompanyData, hoje = new Date()): { op: Opportunity; dias: number; marco: MarcoParado }[] {
  const tipo = (id: string) => d.stages.find((s) => s.id === id)?.tipo;
  const ativos = new Set(d.clients.filter((c) => !c.arquivado).map((c) => c.id));
  const out: { op: Opportunity; dias: number; marco: MarcoParado }[] = [];
  for (const op of d.opportunities) {
    if (op.arquivada || !ativos.has(op.clientId)) continue;
    const t = tipo(op.stageId);
    if (t === "concluido" || t === "perda") continue;
    const dias = diasParadoNoFunil(op, hoje);
    const marco = marcoParado(dias);
    if (marco) out.push({ op, dias, marco });
  }
  return out.sort((a, b) => b.dias - a.dias);
}
