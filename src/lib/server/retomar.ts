import "server-only";
// A equipe assumiu a conversa, o cliente escreveu e ficou mais de 30 minutos sem resposta:
// a IA volta a atender (uma vez por mensagem do cliente). WhatsApp por QR: o worker responde ao ver a IA ligada;
// Instagram, Messenger e WhatsApp oficial: respondemos aqui mesmo.
import type { CompanyData } from "../types";
import { claimReply, getSecrets, ingest, serverMutate } from "./db";
import { SECRET, sendText } from "./channels";
import { respostaInteligente } from "./ai-reply";
import { aplicarInteligencia } from "./lead-intel";
import { uid } from "../domain";

const ESPERA_MS = 30 * 60_000;
const JANELA_MS = 24 * 3_600_000; // além disso a Meta não permite resposta comum
export const AVISO_RETOMADA = "Sem resposta da equipe há mais de 30 minutos: a IA retomou o atendimento.";

export async function retomarConversas(companyId: string, d: CompanyData): Promise<number> {
  const agora = Date.now();
  const alvos = d.conversations.filter((c) => {
    if (c.iaAutomatica || c.status === "encerrada") return false;
    const msgs = d.messages.filter((m) => m.conversationId === c.id);
    const ultima = [...msgs].reverse().find((m) => m.autor !== "sistema");
    if (!ultima || ultima.autor !== "cliente") return false;
    const idade = agora - new Date(ultima.criadoEm).getTime();
    if (idade < ESPERA_MS || idade > JANELA_MS) return false;
    // Só quando a equipe tinha assumido (respondeu ou pausou a IA) — e uma vez por mensagem do cliente.
    const assumiu = c.status === "humano" || msgs.some((m) => m.autor === "humano");
    const jaRetomou = msgs.some((m) => m.autor === "sistema" && m.texto === AVISO_RETOMADA && m.criadoEm >= ultima.criadoEm);
    return assumiu && !jaRetomou;
  });
  let feitas = 0;
  for (const alvo of alvos) {
    const ultimaId = [...d.messages].reverse().find((m) => m.conversationId === alvo.id && m.autor !== "sistema")!.id;
    const ok = await serverMutate(companyId, (dd) => {
      const c = dd.conversations.find((x) => x.id === alvo.id);
      const ult = [...dd.messages].reverse().find((m) => m.conversationId === alvo.id && m.autor !== "sistema");
      if (!c || c.iaAutomatica || ult?.id !== ultimaId) return false;
      c.iaAutomatica = true; c.status = "ia";
      dd.messages.push({ id: uid("ms"), companyId, conversationId: c.id, autor: "sistema", texto: AVISO_RETOMADA, criadoEm: new Date().toISOString() });
    }).catch(() => false);
    if (!ok) continue;
    feitas++;
    const canal = d.channels.find((x) => x.canal === alvo.canal);
    if (alvo.canal === "whatsapp" && canal?.contaId === "qr") continue; // o worker responde em segundos
    if (canal?.estado !== "conectado" || !canal.contaId) continue;
    try {
      if (!(await claimReply(companyId, alvo.id, ultimaId))) continue;
      const secrets = await getSecrets(companyId);
      const token = secrets[SECRET[alvo.canal]];
      if (!token) continue;
      const { s, intel, plano } = await respostaInteligente(d, alvo.id, secrets);
      if (s.simulado) continue;
      const externalId = await sendText(alvo.canal, canal.contaId, token, alvo.identificador, s.resposta);
      await ingest({ companyId, canal: alvo.canal, ident: alvo.identificador, texto: s.resposta, externalId, autor: "ia", convPatch: s.transferir ? { iaAutomatica: false, status: "aguardando" } : {} });
      await aplicarInteligencia(companyId, alvo.id, intel, plano).catch(() => null);
    } catch (e) { console.error("crm_retomada_falhou", (e as Error).message.slice(0, 160)); }
  }
  return feitas;
}
