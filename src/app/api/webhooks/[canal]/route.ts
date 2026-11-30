// Webhooks oficiais (WhatsApp Cloud API, Instagram, Messenger). URL por empresa: /api/webhooks/<canal>?c=<empresa>
// Verifica assinatura, deduplica, registra a mensagem e, com a IA ligada na conversa, responde sozinho.
import { after, NextResponse } from "next/server";
import { webhookVerifyToken } from "@/lib/server/crypto";
import { findCompany, getSecrets, getWorkspace, ingest } from "@/lib/server/db";
import { nomePerfil, parseComentarios, parseMeta, respostaPrivada, SECRET, sendText } from "@/lib/server/channels";
import { boasVindasAtiva, montarBoasVindas } from "@/lib/boas-vindas";
import { respostaInteligente } from "@/lib/server/ai-reply";
import { aplicarInteligencia, analisarConversa, planejarHorario } from "@/lib/server/lead-intel";
import { serverMutate } from "@/lib/server/db";
import { uid } from "@/lib/domain";
import { plataformaMeta } from "@/lib/server/plataforma";
import { safeEqual, verifyMetaSignature } from "@/lib/server/webhooks";
import type { Canal } from "@/lib/types";
import { claimReply } from "@/lib/server/db";
import { replyDelay } from "@/lib/knowledge";

export const maxDuration = 120;
const CANAIS = new Set(["whatsapp", "instagram", "facebook"]);
const UUID = /^[0-9a-f-]{36}$/i;

/** Verificação do webhook pela Meta (hub.challenge). */
export async function GET(req: Request, ctx: { params: Promise<{ canal: string }> }) {
  const { canal } = await ctx.params;
  const u = new URL(req.url);
  const c = u.searchParams.get("c") ?? "";
  if (!CANAIS.has(canal) || (c && !UUID.test(c))) return new NextResponse("Not found", { status: 404 });
  // Com ?c= é o webhook de uma empresa; sem, é o webhook único do app da plataforma.
  const esperado = c ? webhookVerifyToken(c) : (process.env.META_WEBHOOK_VERIFY_TOKEN ?? "").trim();
  if (esperado && u.searchParams.get("hub.mode") === "subscribe" && safeEqual(u.searchParams.get("hub.verify_token") ?? "", esperado)) {
    return new NextResponse(u.searchParams.get("hub.challenge") ?? "", { status: 200 });
  }
  return new NextResponse("Forbidden", { status: 403 });
}

export async function POST(req: Request, ctx: { params: Promise<{ canal: string }> }) {
  const { canal } = await ctx.params;
  let companyId = new URL(req.url).searchParams.get("c") ?? "";
  if (!CANAIS.has(canal) || (companyId && !UUID.test(companyId))) return new NextResponse("Not found", { status: 404 });
  const raw = await req.text();
  let payload: unknown;
  try { payload = JSON.parse(raw); } catch { return new NextResponse("Bad request", { status: 400 }); }
  if (!companyId) {
    // Webhook único: descobre a empresa pela Página/conta (entry.id) conectada.
    const conta = (payload as { entry?: { id?: string }[] }).entry?.[0]?.id ?? "";
    companyId = (conta && (await findCompany(canal, conta).catch(() => null))) || "";
    if (!companyId) return NextResponse.json({ ignorado: true }); // conta não conectada a nenhuma empresa
  }
  let secrets: Record<string, string>;
  try { secrets = await getSecrets(companyId); } catch { return new NextResponse("Unavailable", { status: 503 }); }
  // Assinatura: chave do app da empresa ou da plataforma (Facebook e, para o login do Instagram, a do app do Instagram).
  const pl = await plataformaMeta();
  const chaves = [secrets[SECRET.appSecret], (process.env.META_APP_SECRET ?? "").trim(), pl.appSecret, pl.igAppSecret].filter((x): x is string => !!x);
  if (!chaves.some((k) => verifyMetaSignature(raw, req.headers.get("x-hub-signature-256"), k))) {
    return new NextResponse("Invalid signature", { status: 401 });
  }

  const recebidas = parseMeta(canal as Canal, payload);
  const paraIa: { conversationId: string; messageId: string }[] = [];
  const paraAnalise: string[] = [];
  const tokenCanal = secrets[SECRET[canal as Canal]] ?? "";
  for (const m of recebidas) {
    // Instagram/Messenger mandam só o id: buscamos o nome pela API de perfil.
    if (!m.daEmpresa && !m.nome && canal !== "whatsapp") m.nome = await nomePerfil(canal as Canal, m.ident, tokenCanal);
    // Mensagem enviada pelo celular (WhatsApp Business, coexistência): registra como da equipe e pausa a IA.
    const r = await ingest(m.daEmpresa
      ? { companyId, canal, ident: m.ident, texto: m.texto, externalId: m.externalId, autor: "humano", convPatch: { iaAutomatica: false, status: "humano" } }
      : { companyId, canal, ident: m.ident, nome: m.nome, texto: m.texto, externalId: m.externalId }).catch(() => null);
    if (!m.daEmpresa && r && !r.duplicate && r.iaAtiva && r.conversationId && r.messageId) paraIa.push({ conversationId: r.conversationId, messageId: r.messageId });
    else if (!m.daEmpresa && r && !r.duplicate && r.conversationId) paraAnalise.push(r.conversationId);
  }

  // Comentários nos posts viram leads no funil (etiqueta de interação), para a equipe chamar.
  const comentarios = parseComentarios(canal as Canal, payload);
  const boasVindasComentario: { commentId: string; ident: string; texto: string }[] = [];
  if (comentarios.length) {
    await serverMutate(companyId, (d) => {
      boasVindasComentario.length = 0;
      let mudou = false;
      const agora = new Date().toISOString();
      const etiqueta = canal === "instagram" ? "Interagiu no Instagram" : "Interagiu no Facebook";
      for (const cm of comentarios) {
        const marca = `tl_cm_${cm.externalId}`;
        if (d.timeline.some((x) => x.id === marca)) continue;
        let c = d.clients.find((x) => x.identidades.some((i) => i.canal === canal && i.identificador === cm.ident));
        if (!c) {
          c = { id: uid("cl"), companyId, nome: cm.nome || `Contato do ${canal === "instagram" ? "Instagram" : "Facebook"}`, origem: canal === "instagram" ? "Comentário no Instagram" : "Comentário no Facebook", etiquetas: [etiqueta], identidades: [{ canal: canal as Canal, identificador: cm.ident }], notas: "", consentimentoMarketing: false, criadoEm: agora, atualizadoEm: agora, arquivado: false, ultimoAtendimento: null };
          d.clients.unshift(c);
        } else if (!c.etiquetas.includes(etiqueta)) c.etiquetas = [...c.etiquetas, etiqueta];
        const cli = c;
        const tipo = (id: string) => d.stages.find((s) => s.id === id)?.tipo;
        if (!d.opportunities.some((o) => o.clientId === cli.id && !o.arquivada && (tipo(o.stageId) === "aberta" || tipo(o.stageId) === "agendamento"))) {
          const first = [...d.stages].sort((a, b) => a.ordem - b.ordem).find((s) => s.tipo === "aberta");
          if (first) d.opportunities.unshift({ id: uid("op"), companyId, clientId: cli.id, stageId: first.id, serviceIds: [], valor: 0, criadoEm: agora, atualizadoEm: agora, versao: 1, arquivada: false });
        }
        d.timeline.unshift({ id: marca, companyId, clientId: cli.id, quando: agora, autor: "Assistente virtual", texto: `Comentou${cm.texto ? `: “${cm.texto.slice(0, 160)}”` : " em um post"}` });
        // Boas-vindas por resposta privada: uma vez por pessoa, só para quem ainda não conversou.
        const jaConversou = d.conversations.some((x) => x.canal === canal && x.identificador === cm.ident);
        if (boasVindasAtiva(d, canal, "comentario") && !cli.boasVindasEm && !jaConversou) {
          cli.boasVindasEm = agora;
          boasVindasComentario.push({ commentId: cm.externalId, ident: cm.ident, texto: montarBoasVindas(d, cli.nome) });
        }
        mudou = true;
      }
      return mudou;
    }).catch((e) => console.error("crm_comentarios_falhou", (e as Error).message.slice(0, 160)));
  }
  if (boasVindasComentario.length && tokenCanal) {
    after(async () => {
      for (const b of boasVindasComentario) {
        try {
          const externalId = await respostaPrivada(tokenCanal, b.commentId, b.texto);
          await ingest({ companyId, canal, ident: b.ident, texto: b.texto, externalId, autor: "ia" });
        } catch (e) { console.error("crm_boas_vindas_falhou", (e as Error).message.slice(0, 160)); }
      }
    });
  }

  /** Primeira conversa da pessoa no Instagram/Facebook: devolve o texto de boas-vindas (e marca para não repetir). */
  async function reservarBoasVindas(conversationId: string): Promise<string | null> {
    let texto: string | null = null;
    await serverMutate(companyId, (d) => {
      texto = null;
      const conv = d.conversations.find((c) => c.id === conversationId);
      if (!conv || !boasVindasAtiva(d, conv.canal, "primeiraMensagem")) return false;
      if (d.messages.some((m) => m.conversationId === conv.id && (m.autor === "ia" || m.autor === "humano"))) return false;
      const cli = d.clients.find((c) => c.id === conv.clientId) ?? d.clients.find((c) => c.identidades.some((i) => i.canal === conv.canal && i.identificador === conv.identificador));
      if (cli?.boasVindasEm) return false;
      if (cli) cli.boasVindasEm = new Date().toISOString();
      texto = montarBoasVindas(d, cli?.nome ?? conv.nomeExibicao);
    }).catch(() => null);
    return texto;
  }

  // IA desligada na conversa: mesmo assim etiqueta o lead, registra interesse e move no funil.
  if (paraAnalise.length) {
    after(async () => {
      for (const id of [...new Set(paraAnalise)]) {
        const ws = await getWorkspace(companyId).catch(() => null);
        const conv = ws?.data.conversations.find((c) => c.id === id);
        if (!ws || !conv) continue;
        // IA desligada nesta conversa: ainda assim manda as boas-vindas na primeira mensagem, se configurado.
        const cfgCanal = ws.data.channels.find((c) => c.canal === conv.canal);
        const tk = secrets[SECRET[conv.canal]];
        if (cfgCanal?.contaId && tk) {
          const bv = await reservarBoasVindas(conv.id);
          if (bv) await sendText(conv.canal, cfgCanal.contaId, tk, conv.identificador, bv).then((externalId) => ingest({ companyId, canal: conv.canal, ident: conv.identificador, texto: bv, externalId, autor: "ia" })).catch(() => null);
        }
        const intel = await analisarConversa(ws.data, conv, secrets).catch(() => ({}));
        await aplicarInteligencia(companyId, id, intel, planejarHorario(ws.data, intel)).catch(() => null);
      }
    });
  }

  // Resposta automática depois de devolver 200 à Meta (evita reenvio do webhook).
  if (paraIa.length) {
    after(async () => {
      const ws0 = await getWorkspace(companyId);
      const espera = replyDelay(ws0?.data.aiBehavior?.esperaAgruparSeg);
      await new Promise((r) => setTimeout(r, espera * 1000)); // junta mensagens “picadas”
      for (const alvo of paraIa) {
        const ws = await getWorkspace(companyId);
        if (!ws) continue;
        const d = ws.data;
        const conv = d.conversations.find((c) => c.id === alvo.conversationId);
        const ultima = d.messages.filter((m) => m.conversationId === alvo.conversationId && m.autor !== "sistema").at(-1);
        // Só responde se a IA continua ligada e se esta ainda é a última mensagem do cliente.
        if (!conv?.iaAutomatica || ultima?.id !== alvo.messageId) continue;
        const cfg = d.channels.find((c) => c.canal === conv.canal);
        const token = secrets[SECRET[conv.canal]];
        if (!cfg?.contaId || !token) continue;
        try {
          if (!(await claimReply(companyId, conv.id, alvo.messageId))) continue;
          const { s, intel, plano } = await respostaInteligente(d, conv.id, secrets);
          if (s.simulado) throw new Error("Chave da IA indisponível.");
          const fresh = await getWorkspace(companyId);
          const current = fresh?.data.conversations.find((c) => c.id === conv.id);
          const latest = fresh?.data.messages.filter((m) => m.conversationId === conv.id && m.autor !== "sistema").at(-1);
          if (!current?.iaAutomatica || latest?.id !== alvo.messageId) continue;
          const bv = await reservarBoasVindas(conv.id);
          const texto = bv ? `${bv}\n\n${s.resposta}` : s.resposta;
          const externalId = await sendText(conv.canal, cfg.contaId, token, conv.identificador, texto);
          await ingest({
            companyId, canal: conv.canal, ident: conv.identificador, texto, externalId, autor: "ia",
            convPatch: s.transferir ? { iaAutomatica: false, status: "aguardando" } : {},
          });
          if (s.transferir) await ingest({ companyId, canal: conv.canal, ident: conv.identificador, autor: "sistema", texto: `Encaminhado à equipe: ${s.motivo || "Informação exige confirmação."}` });
          await aplicarInteligencia(companyId, conv.id, intel, plano).catch(() => null);
        } catch (e) {
          await ingest({ companyId, canal: conv.canal, ident: conv.identificador, autor: "sistema", texto: "A IA não conseguiu responder. Atendimento encaminhado à equipe para resposta manual.", convPatch: { iaAutomatica: false, status: "aguardando" } }).catch(() => null);
        }
      }
    });
  }
  return NextResponse.json({ recebidas: recebidas.length });
}
