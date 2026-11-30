// Dados da empresa → conhecimento aprovado para a IA (usado no servidor e na tela).
import type { PerfilEmpresa } from "./types";

const MAPA: [keyof PerfilEmpresa, string][] = [
  ["descricao", "Sobre a empresa"], ["endereco", "Qual o endereço?"], ["referencia", "Qual o ponto de referência?"], ["cidade", "Em qual cidade fica?"],
  ["horarios", "Qual o horário de funcionamento?"], ["telefone", "Qual o telefone de contato?"], ["email", "Qual o e-mail?"], ["instagram", "Qual o Instagram?"],
  ["site", "Qual o site?"], ["formasPagamento", "Quais as formas de pagamento?"], ["estacionamento", "Tem estacionamento?"], ["acessibilidade", "O local tem acessibilidade?"],
  ["publico", "Quem pode ser atendido?"], ["diferenciais", "Quais os diferenciais?"], ["politicaCancelamento", "Qual a política de remarcação e cancelamento?"], ["observacoes", "Outras informações"],
];

export function perfilComoConhecimento(p?: PerfilEmpresa): { pergunta: string; resposta: string }[] {
  if (!p) return [];
  return MAPA.filter(([k]) => p[k]?.trim()).map(([k, pergunta]) => ({ pergunta, resposta: p[k]!.trim() }));
}
