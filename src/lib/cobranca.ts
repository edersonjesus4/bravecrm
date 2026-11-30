// Cobrança: junta pagamentos da agenda e cobranças avulsas, monta a mensagem com Pix/cartão/boleto.
import { brl } from "./domain";
import { pixCopiaECola } from "./pix";
import { recebido, saldo, totalAgendamento } from "./pagamentos";
import type { Cobranca, CompanyData } from "./types";

export interface ItemReceber {
  chave: string;
  origem: "agenda" | "avulsa";
  id: string;
  clientId?: string;
  nome: string;
  descricao: string;
  valor: number; // quanto falta receber
  total: number;
  pago: number;
  vencimento: string; // ISO ou AAAA-MM-DD
  vencido: boolean;
  sinalPendente?: boolean;
}

const hojeIso = () => new Date().toLocaleDateString("sv-SE");

export function aReceber(d: CompanyData): ItemReceber[] {
  const hoje = hojeIso();
  const nome = (id?: string) => d.clients.find((c) => c.id === id)?.nome ?? "Cliente";
  const out: ItemReceber[] = [];
  for (const a of d.appointments) {
    if (a.status === "cancelado" || a.cobrancaDispensada) continue;
    const total = totalAgendamento(a), falta = saldo(a);
    if (total <= 0 || falta <= 0) continue;
    const dia = new Date(a.inicio).toLocaleDateString("sv-SE");
    const sinal = a.pagamento?.sinal ?? 0;
    out.push({
      chave: `ag:${a.id}`, origem: "agenda", id: a.id, clientId: a.clientId, nome: nome(a.clientId),
      descricao: a.itens.map((i) => i.nome).join(" + "), valor: falta, total, pago: recebido(a), vencimento: dia,
      vencido: a.status === "concluido" || dia < hoje, sinalPendente: sinal > 0 && recebido(a) < sinal,
    });
  }
  for (const c of d.cobrancas ?? []) {
    if (c.status !== "pendente") continue;
    out.push({ chave: `cb:${c.id}`, origem: "avulsa", id: c.id, clientId: c.clientId, nome: c.clientId ? nome(c.clientId) : c.nome, descricao: c.descricao, valor: c.valor, total: c.valor, pago: 0, vencimento: c.vencimento, vencido: c.vencimento < hoje });
  }
  return out.sort((x, y) => Number(y.vencido) - Number(x.vencido) || x.vencimento.localeCompare(y.vencimento));
}

export interface Recebimento { chave: string; nome: string; descricao: string; valor: number; quando: string; forma: string }

export function recebidos(d: CompanyData): Recebimento[] {
  const nome = (id?: string) => d.clients.find((c) => c.id === id)?.nome ?? "Cliente";
  const out: Recebimento[] = [];
  for (const a of d.appointments) for (const r of a.pagamento?.recebimentos ?? []) out.push({ chave: `ag:${r.id}`, nome: nome(a.clientId), descricao: a.itens.map((i) => i.nome).join(" + "), valor: r.valor, quando: r.quando, forma: r.forma });
  for (const c of d.cobrancas ?? []) if (c.status === "pago" && c.pagaEm) out.push({ chave: `cb:${c.id}`, nome: c.clientId ? nome(c.clientId) : c.nome, descricao: c.descricao, valor: c.valor, quando: c.pagaEm, forma: c.forma ?? "outro" });
  return out.sort((x, y) => y.quando.localeCompare(x.quando));
}

/** Apaga um recebimento (ex.: teste). Com `comAtendimento`, tira também o atendimento dos números do painel. */
export function excluirRecebimento(d: CompanyData, chave: string, comAtendimento = false) {
  const [tipo, id] = [chave.slice(0, 3), chave.slice(3)];
  if (tipo === "cb:") { d.cobrancas = (d.cobrancas ?? []).filter((c) => c.id !== id); return; }
  const a = d.appointments.find((x) => x.pagamento?.recebimentos?.some((r) => r.id === id));
  if (!a?.pagamento) return;
  a.pagamento.recebimentos = (a.pagamento.recebimentos ?? []).filter((r) => r.id !== id);
  if (comAtendimento) {
    d.records = d.records.filter((r) => r.appointmentId !== a.id);
    d.appointments = d.appointments.filter((x) => x.id !== a.id);
  }
}

/** Tira um item de “A receber”: cobrança avulsa é apagada; do agendamento, a cobrança é dispensada. */
export function excluirAReceber(d: CompanyData, item: Pick<ItemReceber, "origem" | "id">) {
  if (item.origem === "avulsa") d.cobrancas = (d.cobrancas ?? []).filter((c) => c.id !== item.id);
  else { const a = d.appointments.find((x) => x.id === item.id); if (a) a.cobrancaDispensada = true; }
}

export const ROTULO_FORMA: Record<string, string> = { pix: "Pix", dinheiro: "Dinheiro", cartao: "Cartão", boleto: "Boleto", link: "Link de pagamento", outro: "Outro" };

/** Mensagem de cobrança para o WhatsApp com todas as formas configuradas. */
export function mensagemCobranca(d: CompanyData, nome: string, descricao: string, valor: number, vencimento?: string, identificador?: string): string {
  const fp = d.formasPagamento ?? {};
  const pix = d.recursos?.pix;
  const primeiro = nome.trim().split(/\s+/)[0] ?? "";
  const venc = vencimento && /^\d{4}-\d{2}-\d{2}$/.test(vencimento) ? ` com vencimento em ${vencimento.split("-").reverse().join("/")}` : "";
  const partes = [`Olá${primeiro ? `, ${primeiro}` : ""}! Segue a cobrança de ${descricao}: ${brl(valor)}${venc}.`];
  const formas: string[] = [];
  if (pix?.ativo && pix.chave) formas.push(`Pix (copia e cola):\n${pixCopiaECola(pix, valor, identificador, d.company.nome)}`);
  if (fp.linkCartao) formas.push(`Cartão${fp.parcelamento ? ` (${fp.parcelamento})` : ""}: ${fp.linkCartao}`);
  if (fp.linkBoleto) formas.push(`Boleto: ${fp.linkBoleto}`);
  if (formas.length) partes.push(`Formas de pagamento:\n\n${formas.join("\n\n")}`);
  partes.push(fp.instrucoes?.trim() || "Depois do pagamento, é só mandar o comprovante por aqui. Obrigado!");
  return partes.join("\n\n");
}

export function cobrancaVencida(c: Cobranca) { return c.status === "pendente" && c.vencimento < hojeIso(); }
