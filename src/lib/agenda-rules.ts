// Regras de disponibilidade da agenda usadas no navegador e no servidor (a IA consulta antes de responder).
// Todas as contas de dia/hora usam o fuso da empresa — o servidor roda em UTC.
import type { Availability, CompanyData, Unavailability } from "./types";

export const FUSO_PADRAO = "America/Sao_Paulo";

export interface PartesLocais { ano: number; mes: number; dia: number; hora: number; min: number; diaSemana: number }

/** Data/hora de um instante no fuso indicado. */
export function partesNoFuso(data: Date, fuso = FUSO_PADRAO): PartesLocais {
  const f = new Intl.DateTimeFormat("en-US", { timeZone: fuso, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", weekday: "short", hourCycle: "h23" });
  const p: Record<string, string> = {};
  for (const x of f.formatToParts(data)) p[x.type] = x.value;
  const dias = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  return { ano: Number(p.year), mes: Number(p.month), dia: Number(p.day), hora: Number(p.hour) % 24, min: Number(p.minute), diaSemana: dias.indexOf(p.weekday ?? "Sun") };
}

/** Instante (ISO) correspondente a uma data/hora local do fuso. */
export function instanteLocal(ano: number, mes: number, dia: number, hora: number, min: number, fuso = FUSO_PADRAO): string {
  const palpite = Date.UTC(ano, mes - 1, dia, hora, min);
  // Ajusta pela diferença do fuso naquele instante (duas passagens cobrem horário de verão).
  let t = palpite;
  for (let i = 0; i < 2; i++) {
    const p = partesNoFuso(new Date(t), fuso);
    const visto = Date.UTC(p.ano, p.mes - 1, p.dia, p.hora, p.min);
    t += palpite - visto;
  }
  return new Date(t).toISOString();
}

const toMin = (h: string) => { const [hh, mm] = h.split(":").map(Number); return (hh ?? 0) * 60 + (mm ?? 0); };
const pad = (n: number) => String(n).padStart(2, "0");
export const diaIso = (p: Pick<PartesLocais, "ano" | "mes" | "dia">) => `${p.ano}-${pad(p.mes)}-${pad(p.dia)}`;

/** Bloqueio de indisponibilidade que cobre o intervalo (ou undefined). */
export function bloqueioNoHorario(lista: Unavailability[] | undefined, inicioIso: string, duracaoMin: number, fuso = FUSO_PADRAO): Unavailability | undefined {
  if (!lista?.length) return undefined;
  const p = partesNoFuso(new Date(inicioIso), fuso);
  const dia = diaIso(p);
  const ini = p.hora * 60 + p.min, fim = ini + duracaoMin;
  return lista.find((u) => {
    if (dia < u.inicio || dia > u.fim) return false;
    if (!u.horaInicio || !u.horaFim) return true;
    return ini < toMin(u.horaFim) && toMin(u.horaInicio) < fim;
  });
}

function noExpediente(disp: Availability[], p: PartesLocais, duracaoMin: number) {
  const d = disp.find((x) => x.diaSemana === p.diaSemana);
  if (!d || d.folga) return false;
  const ini = p.hora * 60 + p.min;
  return ini >= toMin(d.inicio) && ini + duracaoMin <= toMin(d.fim);
}

export type MotivoOcupado = "ocupado" | "indisponivel" | "fora_expediente" | "passado";

/** Verifica se um horário pode ser oferecido ao cliente. */
export function verificarHorario(d: CompanyData, inicioIso: string, duracaoMin: number, agora = new Date()): { livre: true } | { livre: false; motivo: MotivoOcupado; detalhe?: string } {
  const fuso = d.company.fuso || FUSO_PADRAO;
  const ini = new Date(inicioIso).getTime();
  if (Number.isNaN(ini) || ini < agora.getTime() + 30 * 60_000) return { livre: false, motivo: "passado" };
  const fim = ini + duracaoMin * 60_000;
  const bloq = bloqueioNoHorario(d.indisponibilidades, inicioIso, duracaoMin, fuso);
  if (bloq) return { livre: false, motivo: "indisponivel", detalhe: bloq.motivo };
  if (d.availability?.length && !noExpediente(d.availability, partesNoFuso(new Date(inicioIso), fuso), duracaoMin)) return { livre: false, motivo: "fora_expediente" };
  const choque = d.appointments.find((a) => {
    if (a.status === "cancelado" || a.status === "concluido") return false;
    const ai = new Date(a.inicio).getTime();
    const af = ai + a.itens.reduce((s, i) => s + i.duracaoMin, 0) * 60_000;
    return ai < fim && ini < af;
  });
  if (choque) return { livre: false, motivo: "ocupado" };
  return { livre: true };
}

/** Próximos horários livres a partir de um instante (passo de 30 min, até 14 dias). */
export function horariosLivres(d: CompanyData, aPartir: Date, duracaoMin: number, quantidade = 3, agora = new Date()): string[] {
  const fuso = d.company.fuso || FUSO_PADRAO;
  const out: string[] = [];
  const base = partesNoFuso(new Date(Math.max(aPartir.getTime(), agora.getTime())), fuso);
  for (let dd = 0; dd < 14 && out.length < quantidade; dd++) {
    const diaRef = new Date(Date.UTC(base.ano, base.mes - 1, base.dia + dd, 12));
    const disp = d.availability?.find((x) => x.diaSemana === diaRef.getUTCDay());
    const de = disp && !disp.folga ? toMin(disp.inicio) : 9 * 60;
    const ate = disp && !disp.folga ? toMin(disp.fim) : 18 * 60;
    if (disp?.folga) continue;
    let doDia = 0;
    for (let m = de; m + duracaoMin <= ate && out.length < quantidade && doDia < 2; m += 30) {
      const iso = instanteLocal(diaRef.getUTCFullYear(), diaRef.getUTCMonth() + 1, diaRef.getUTCDate(), Math.floor(m / 60), m % 60, fuso);
      if (verificarHorario(d, iso, duracaoMin, agora).livre) { out.push(iso); doDia++; m += 90; }
    }
  }
  return out;
}

/** Todos os horários livres de um dia (passo de 30 min), respeitando expediente, agenda e indisponibilidade. */
export function horariosDoDia(d: CompanyData, ano: number, mes: number, dia: number, duracaoMin: number, antecedenciaMin = 120, agora = new Date()): string[] {
  const fuso = d.company.fuso || FUSO_PADRAO;
  const ref = new Date(Date.UTC(ano, mes - 1, dia, 12));
  const disp = d.availability?.find((x) => x.diaSemana === ref.getUTCDay());
  if (disp?.folga) return [];
  const de = disp ? toMin(disp.inicio) : 9 * 60;
  const ate = disp ? toMin(disp.fim) : 18 * 60;
  const out: string[] = [];
  for (let m = de; m + duracaoMin <= ate; m += 30) {
    const iso = instanteLocal(ano, mes, dia, Math.floor(m / 60), m % 60, fuso);
    if (new Date(iso).getTime() < agora.getTime() + antecedenciaMin * 60_000) continue;
    if (verificarHorario(d, iso, duracaoMin, agora).livre) out.push(iso);
  }
  return out;
}

/** “sex., 28/11 às 10h” no fuso da empresa. */
export function horarioTexto(iso: string, fuso = FUSO_PADRAO): string {
  const p = partesNoFuso(new Date(iso), fuso);
  const sem = ["dom.", "seg.", "ter.", "qua.", "qui.", "sex.", "sáb."][p.diaSemana];
  return `${sem}, ${pad(p.dia)}/${pad(p.mes)} às ${p.hora}h${p.min ? pad(p.min) : ""}`;
}

/** Mensagem que a assistente envia ao cliente quando a equipe confirma o horário pedido na conversa. */
export function textoConfirmacaoAgendamento(d: CompanyData, nomeCliente: string, inicio: string, serviceIds: string[]): string {
  const primeiro = nomeCliente.trim().split(/\s+/)[0] ?? "";
  const servicos = serviceIds.map((id) => d.services.find((s) => s.id === id)?.nome).filter(Boolean).join(", ");
  return `${primeiro ? `Prontinho, ${primeiro}!` : "Prontinho!"} Seu horário está confirmado para ${horarioTexto(inicio, d.company.fuso || FUSO_PADRAO)}${servicos ? ` (${servicos})` : ""}. Te esperamos na ${d.company.nome}! Se precisar remarcar, é só chamar por aqui. 😊`;
}
