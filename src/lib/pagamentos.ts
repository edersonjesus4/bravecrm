// Contas do agendamento: total combinado, sinal, recebido e saldo.
import type { Appointment, CompanyData } from "./types";

export const totalAgendamento = (a: Appointment) => a.itens.reduce((t, i) => t + i.preco, 0);
export const recebido = (a: Appointment) => (a.pagamento?.recebimentos ?? []).reduce((t, r) => t + r.valor, 0);
export const saldo = (a: Appointment) => Math.max(0, Math.round((totalAgendamento(a) - recebido(a)) * 100) / 100);

/** Sinal sugerido: percentual configurado sobre o total (arredondado em reais). */
export function sinalSugerido(d: CompanyData, a: Appointment): number {
  const pct = d.recursos?.pix?.sinalPercentual ?? 0;
  return pct > 0 ? Math.max(1, Math.round((totalAgendamento(a) * pct) / 100)) : 0;
}

export type SituacaoPagamento = "sem_valor" | "pago" | "sinal_pago" | "aguardando_sinal" | "pendente";

export function situacaoPagamento(a: Appointment): SituacaoPagamento {
  const total = totalAgendamento(a), pago = recebido(a);
  if (total <= 0 && !a.pagamento?.sinal) return "sem_valor";
  if (pago >= total && total > 0) return "pago";
  if (a.pagamento?.sinal && pago >= a.pagamento.sinal) return "sinal_pago";
  if (a.pagamento?.sinal && pago < a.pagamento.sinal) return "aguardando_sinal";
  return "pendente";
}

export const ROTULO_SITUACAO: Record<SituacaoPagamento, [string, string]> = {
  sem_valor: ["Sem valor", ""], pago: ["Pago", "ok"], sinal_pago: ["Sinal pago", "lime"], aguardando_sinal: ["Aguardando sinal", "warn"], pendente: ["A receber", "warn"],
};
