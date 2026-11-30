import type { KnowledgeItem } from "./types";

const words = (text: string) => text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").match(/[a-z0-9]{3,}/g) ?? [];

/** Seleciona trechos por relevância, incluindo documentos longos e cadastros antigos. */
export function knowledgeContext(items: Pick<KnowledgeItem, "pergunta" | "resposta" | "aprovado">[], query: string) {
  const terms = new Set(words(query));
  const chunks = items.filter((item) => item.aprovado).flatMap((item) => {
    const result: { pergunta: string; resposta: string; score: number }[] = [];
    for (let start = 0; start < item.resposta.length; start += 1500) {
      const resposta = item.resposta.slice(start, start + 1800);
      const tokens = new Set(words(`${item.pergunta} ${resposta}`));
      const score = [...terms].filter((term) => tokens.has(term)).length;
      result.push({ pergunta: item.pergunta.slice(0, 500), resposta, score });
    }
    return result;
  });
  return chunks.sort((a, b) => b.score - a.score).slice(0, 18).map(({ pergunta, resposta }) => ({ pergunta, resposta }));
}

export function replyDelay(seconds?: number) {
  return Math.min(Math.max(Number.isFinite(seconds) ? seconds! : 3, 1), 5);
}
