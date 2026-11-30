// Boas-vindas automáticas no Instagram e Facebook (dentro das regras da Meta):
// resposta privada a quem comenta num post e saudação na primeira mensagem.
import type { CompanyData } from "./types";

export const TEXTO_BOAS_VINDAS_PADRAO = "Oi, {nome}! Que bom ter você por aqui na {empresa}. Posso te ajudar com {servicos}. Quer saber valores ou ver horários disponíveis?";

export function boasVindasAtiva(d: CompanyData, canal: string, tipo: "comentario" | "primeiraMensagem"): boolean {
  const b = d.boasVindas;
  return Boolean(b && b[tipo] && (canal === "instagram" || canal === "facebook") && b.canais.includes(canal));
}

export function montarBoasVindas(d: CompanyData, nome?: string): string {
  const b = d.boasVindas;
  const ids = b?.servicoIds?.length ? b.servicoIds : d.services.filter((s) => s.ativo).slice(0, 3).map((s) => s.id);
  const nomes = ids.map((id) => d.services.find((s) => s.id === id)?.nome).filter(Boolean) as string[];
  const servicos = nomes.length > 1 ? `${nomes.slice(0, -1).join(", ")} e ${nomes.at(-1)}` : nomes[0] ?? "nossos serviços";
  const primeiro = (nome ?? "").replace(/^@/, "").split(/\s+/)[0] || "tudo bem";
  return (b?.texto?.trim() || TEXTO_BOAS_VINDAS_PADRAO).replaceAll("{nome}", primeiro).replaceAll("{empresa}", d.company.nome).replaceAll("{servicos}", servicos).slice(0, 900);
}
