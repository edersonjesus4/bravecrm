import "server-only";
import type { CompanyData } from "../types";
import { SECRET } from "./channels";
import { suggestReply, type Suggestion } from "./nvidia";
import { knowledgeContext } from "../knowledge";
import { perfilComoConhecimento } from "../perfil-empresa";

/**
 * Analisa a conversa, confere a agenda e gera a resposta. Horário ocupado → resposta pronta pedindo outro
 * horário (com sugestões livres); horário livre → a IA diz que está disponível e a equipe confirma pelo botão.
 */
export async function respostaInteligente(d: CompanyData, conversationId: string, secrets: Record<string, string>) {
  const { analisarConversa, planejarHorario, respostaHorarioOcupado, conhecimentoHorarioLivre } = await import("./lead-intel");
  const conv = d.conversations.find((c) => c.id === conversationId);
  const intel = conv ? await analisarConversa(d, conv, secrets).catch(() => ({})) : {};
  const plano = planejarHorario(d, intel);
  if (plano && !plano.livre) {
    const s: Suggestion = { resposta: respostaHorarioOcupado(d, plano), transferir: false, simulado: false, modelo: "agenda" };
    return { s, intel, plano };
  }
  const s = await replyFor(d, conversationId, secrets, plano ? [conhecimentoHorarioLivre(d, plano)] : []);
  // A IA não soube responder: registra a dúvida do cliente para a equipe (Notificações e resumo diário).
  if (s.transferir && conv) {
    const pergunta = d.messages.filter((m) => m.conversationId === conv.id && m.autor === "cliente").at(-1)?.texto ?? "";
    (intel as { duvida?: { pergunta: string; motivo: string } }).duvida = { pergunta: pergunta.slice(0, 300), motivo: (s.motivo || "Informação não encontrada na base de conhecimento").slice(0, 200) };
  }
  return { s, intel, plano };
}

/** Monta o contexto da IA a partir dos dados da empresa (base aprovada + comportamento + histórico). */
export async function replyFor(d: CompanyData, conversationId: string, secrets: Record<string, string>, extra: { pergunta: string; resposta: string }[] = []): Promise<Suggestion> {
  const conv = d.conversations.find((c) => c.id === conversationId);
  const msgs = d.messages
    .filter((m) => m.conversationId === conversationId && m.autor !== "sistema" && (!d.aiMemoryResetAt || m.criadoEm > d.aiMemoryResetAt))
    .map((m) => ({ autor: m.autor, texto: `${m.texto}${m.anexo ? `\n[Anexo recebido: ${m.anexo.nome}; tipo ${m.anexo.tipo}. Consulte a equipe quando a dúvida depender do conteúdo do arquivo.]` : ""}`.slice(0, 2000) }))
    .slice(-40);
  // Serviços e preços cadastrados também entram como conhecimento aprovado.
  const servicos = d.services.filter((s) => s.ativo).map((s) => ({
    pergunta: `Serviço: ${s.nome}`,
    resposta: `Valor R$ ${s.preco.toFixed(2).replace(".", ",")}; duração aproximada ${s.duracaoMin} minutos.`,
  }));
  const perfil = perfilComoConhecimento(d.perfilEmpresa);
  const kb = knowledgeContext([...d.knowledge, ...servicos.map((s) => ({ ...s, aprovado: true }))], msgs.slice(-3).map((m) => m.texto).join(" "));
  extra = [...extra, ...perfil];
  return suggestReply(
    {
      empresa: d.company.nome,
      canal: conv?.canal ?? "whatsapp",
      modelo: d.aiModel,
      comportamento: {
        ...d.aiBehavior,
        apresentacao: (d.aiBehavior.apresentacao ?? "").replaceAll("{empresa}", d.company.nome),
        segmento: d.company.segmento ?? "",
        termos: d.termos ? `quem compra = ${d.termos.cliente}; o que vende = ${d.termos.servicos}; encontro = ${d.termos.atendimento}; o que se marca = ${d.termos.agendamento}` : "",
      } as Record<string, string | number>,
      conhecimento: [...extra, ...kb].slice(0, 60),
      mensagens: msgs,
    },
    { apiKey: secrets[d.aiModel.startsWith("gemini:") ? "gemini_api_key" : SECRET.nvidia], provider: d.aiModel.startsWith("gemini:") ? "gemini" : "nvidia" },
  );
}
