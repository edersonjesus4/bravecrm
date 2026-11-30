import "server-only";
// Recursos opcionais (Configurações › Recursos), executados no ciclo do WhatsApp por QR Code:
// • Lembrete antes do horário com confirmação por resposta (1 = confirmo, 2 = remarcar).
// • Pesquisa de satisfação (0 a 10) depois do atendimento, com pedido de avaliação no Google para notas altas.
import { horarioTexto, FUSO_PADRAO } from "../agenda-rules";
import { normalizarTelefone, uid } from "../domain";
import { conversationClient } from "../chat";
import { mensagemCobranca } from "../cobranca";
import type { Appointment, CompanyData } from "../types";
import { ingest, serverMutate, waEnqueue } from "./db";

const H = 3600_000;

export const TEXTO_LEMBRETE_PADRAO = "Olá, {nome}! Passando para lembrar do seu horário de {servico} {quando} no {empresa}. Responda 1 para CONFIRMAR ou 2 para REMARCAR.";

function telCliente(d: CompanyData, clientId: string) {
  const c = d.clients.find((x) => x.id === clientId);
  const tel = c?.whatsapp ? normalizarTelefone(c.whatsapp) : "";
  return { c, tel: /^55\d{10,11}$/.test(tel) ? tel : "" };
}

/** Mensagens do cliente (WhatsApp) depois de um instante. */
const convsDoCliente = (d: CompanyData, clientId: string) =>
  d.conversations.filter((c) => c.canal === "whatsapp" && conversationClient(d.clients, c)?.id === clientId);

function respostasDesde(d: CompanyData, clientId: string, desde: string): string[] {
  const convs = convsDoCliente(d, clientId).map((c) => c.id);
  return d.messages.filter((m) => convs.includes(m.conversationId) && m.autor === "cliente" && m.criadoEm > desde).map((m) => m.texto.trim());
}

/** Envia e registra na conversa que já existe com o cliente (evita conversa duplicada por causa do 9º dígito). */
async function enviar(companyId: string, d: CompanyData, clientId: string, tel: string, nome: string, texto: string, chave: string) {
  const conv = convsDoCliente(d, clientId).sort((a, b) => b.atualizadoEm.localeCompare(a.atualizadoEm))[0];
  const ident = conv?.identificador ?? tel;
  await waEnqueue(companyId, ident.startsWith("lid:") ? tel : ident, texto);
  await ingest({ companyId, canal: "whatsapp", ident, nome, texto, externalId: chave, autor: "ia" }).catch(() => null);
}

export async function executarRecursos(companyId: string, d: CompanyData): Promise<number> {
  let feitos = 0;
  const fuso = d.company.fuso || FUSO_PADRAO;
  const agora = Date.now();
  const nomeServ = (a: Appointment) => a.itens.map((i) => i.nome).join(" + ") || "atendimento";

  /* ---------- lembrete e confirmação ---------- */
  const lc = d.recursos?.lembreteConfirmacao;
  if (lc?.ativo) {
    const horas = Math.min(72, Math.max(2, lc.horasAntes ?? 24));
    for (const a of d.appointments) {
      if (a.status !== "agendado" || a.lembrete) continue;
      const ini = new Date(a.inicio).getTime();
      if (ini - agora > horas * H || ini - agora < H) continue;
      const { c, tel } = telCliente(d, a.clientId);
      if (!c || !tel) continue;
      let reservado = false;
      const quando = new Date().toISOString();
      await serverMutate(companyId, (dd) => { const x = dd.appointments.find((y) => y.id === a.id); if (!x || x.lembrete) return false; x.lembrete = { enviadoEm: quando }; reservado = true; });
      if (!reservado) continue;
      const texto = (lc.texto?.trim() || TEXTO_LEMBRETE_PADRAO).replaceAll("{nome}", c.nome.split(" ")[0] ?? "").replaceAll("{servico}", nomeServ(a)).replaceAll("{quando}", horarioTexto(a.inicio, fuso)).replaceAll("{empresa}", d.company.nome);
      await enviar(companyId, d, a.clientId, tel, c.nome, texto, `lembrete:${a.id}`);
      feitos++;
    }
    // Respostas ao lembrete.
    for (const a of d.appointments) {
      if (!a.lembrete || a.lembrete.resposta || a.status === "cancelado" || a.status === "concluido") continue;
      if (agora - new Date(a.lembrete.enviadoEm).getTime() > 72 * H) continue;
      const resp = respostasDesde(d, a.clientId, a.lembrete.enviadoEm);
      const r = resp.map((t) => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, ""));
      const confirmou = r.some((t) => /^(1|sim|confirm|ok|pode confirmar|confirmado)\b/.test(t));
      const remarcar = r.some((t) => /^(2|remarc|nao (vou|posso)|preciso (remarcar|desmarcar)|desmarc|cancel)/.test(t));
      if (!confirmou && !remarcar) continue;
      const { c, tel } = telCliente(d, a.clientId);
      let mudou = false;
      await serverMutate(companyId, (dd) => {
        const x = dd.appointments.find((y) => y.id === a.id);
        if (!x?.lembrete || x.lembrete.resposta) return false;
        x.lembrete.resposta = remarcar ? "remarcar" : "confirmou";
        x.lembrete.respondidoEm = new Date().toISOString();
        if (!remarcar && x.status === "agendado") { x.status = "confirmado"; x.versao++; }
        dd.timeline.unshift({ id: uid("tl"), companyId, clientId: a.clientId, quando: new Date().toISOString(), autor: "Assistente virtual", texto: remarcar ? `Pediu para remarcar o horário de ${horarioTexto(a.inicio, fuso)}` : `Confirmou o horário de ${horarioTexto(a.inicio, fuso)} pelo lembrete` });
        if (remarcar) {
          const conv = dd.conversations.find((cv) => cv.canal === "whatsapp" && cv.clientId === a.clientId);
          dd.alertas = [{ id: uid("al"), tipo: "urgente" as const, titulo: `Quer remarcar: ${c?.nome ?? "Cliente"}`, texto: `Pediu para remarcar o horário de ${horarioTexto(a.inicio, fuso)}. Combine um novo horário na conversa.`, quando: new Date().toISOString(), conversationId: conv?.id, clientId: a.clientId }, ...(dd.alertas ?? [])].slice(0, 100);
        }
        mudou = true;
      });
      if (mudou && tel && c) {
        await enviar(companyId, d, a.clientId, tel, c.nome, remarcar
          ? "Tudo bem! Vou avisar a equipe para combinar um novo horário com você por aqui. 😊"
          : `Confirmado! ✅ Te esperamos ${horarioTexto(a.inicio, fuso)}.`, `lembrete-resp:${a.id}`);
        feitos++;
      }
    }
  }

  /* ---------- pesquisa de satisfação ---------- */
  const ps = d.recursos?.pesquisaSatisfacao;
  if (ps?.ativo) {
    const depois = Math.min(48, Math.max(1, ps.horasDepois ?? 3));
    for (const a of d.appointments) {
      if (a.status !== "concluido" || a.pesquisa) continue;
      const fim = new Date(a.inicio).getTime() + a.itens.reduce((t, i) => t + (i.duracaoMin ?? 60), 0) * 60_000;
      if (agora - fim < depois * H || agora - fim > 4 * 24 * H) continue;
      const { c, tel } = telCliente(d, a.clientId);
      if (!c || !tel) continue;
      let reservado = false;
      const quando = new Date().toISOString();
      await serverMutate(companyId, (dd) => { const x = dd.appointments.find((y) => y.id === a.id); if (!x || x.pesquisa) return false; x.pesquisa = { enviadaEm: quando }; reservado = true; });
      if (!reservado) continue;
      await enviar(companyId, d, a.clientId, tel, c.nome, `Oi, ${c.nome.split(" ")[0]}! Obrigado por escolher o ${d.company.nome}. 💛 De 0 a 10, o quanto você recomendaria nosso atendimento de ${nomeServ(a)} para um amigo? Responda só com o número.`, `pesquisa:${a.id}`);
      feitos++;
    }
    for (const a of d.appointments) {
      if (!a.pesquisa || a.pesquisa.nota != null || agora - new Date(a.pesquisa.enviadaEm).getTime() > 5 * 24 * H) continue;
      const nota = respostasDesde(d, a.clientId, a.pesquisa.enviadaEm).map((t) => t.match(/^\s*(10|[0-9])\b/)?.[1]).find((x) => x != null);
      if (nota == null) continue;
      const n = Number(nota);
      const { c, tel } = telCliente(d, a.clientId);
      let mudou = false;
      await serverMutate(companyId, (dd) => {
        const x = dd.appointments.find((y) => y.id === a.id);
        if (!x?.pesquisa || x.pesquisa.nota != null) return false;
        x.pesquisa.nota = n; x.pesquisa.respondidaEm = new Date().toISOString();
        dd.timeline.unshift({ id: uid("tl"), companyId, clientId: a.clientId, quando: new Date().toISOString(), autor: "Assistente virtual", texto: `Pesquisa de satisfação: nota ${n}` });
        if (n <= 6) {
          const conv = dd.conversations.find((cv) => cv.canal === "whatsapp" && cv.clientId === a.clientId);
          dd.alertas = [{ id: uid("al"), tipo: "reclamacao" as const, titulo: `Nota baixa na pesquisa: ${c?.nome ?? "Cliente"}`, texto: `Deu nota ${n} para o atendimento de ${nomeServ(a)}. Vale entrar em contato para entender o que aconteceu.`, quando: new Date().toISOString(), conversationId: conv?.id, clientId: a.clientId }, ...(dd.alertas ?? [])].slice(0, 100);
        }
        mudou = true;
      });
      if (!mudou || !tel || !c) continue;
      const link = d.perfilEmpresa?.linkAvaliacao?.trim();
      const texto = n >= 9 && ps.pedirAvaliacao !== false && link
        ? `Que alegria! Muito obrigado. 🥰 Se puder, deixe sua avaliação no Google — ajuda muito: ${link}`
        : n >= 7 ? "Obrigado pela sua nota! Vamos continuar melhorando. 💛" : "Obrigado por responder. Sentimos muito que não foi perfeito — alguém da equipe vai falar com você para entender e melhorar.";
      await enviar(companyId, d, a.clientId, tel, c.nome, texto, `pesquisa-resp:${a.id}`);
      feitos++;
    }
  }
  /* ---------- lembrete de cobrança no dia do vencimento ---------- */
  if (d.formasPagamento?.lembreteVencimento) {
    const hoje = new Date(agora).toLocaleDateString("sv-SE", { timeZone: fuso });
    const hora = Number(new Date(agora).toLocaleString("en-US", { timeZone: fuso, hour: "numeric", hourCycle: "h23" }));
    if (hora >= 9) {
      for (const c of d.cobrancas ?? []) {
        if (c.status !== "pendente" || c.vencimento !== hoje || (c.enviadaEm && c.enviadaEm.slice(0, 10) === hoje)) continue;
        const tel = c.telefone ? normalizarTelefone(c.telefone) : c.clientId ? telCliente(d, c.clientId).tel : "";
        if (!/^55\d{10,11}$/.test(tel)) continue;
        let reservado = false;
        const quando = new Date().toISOString();
        await serverMutate(companyId, (dd) => { const x = dd.cobrancas?.find((y) => y.id === c.id); if (!x || x.status !== "pendente" || (x.enviadaEm && x.enviadaEm.slice(0, 10) === hoje)) return false; x.enviadaEm = quando; reservado = true; });
        if (!reservado) continue;
        const texto = `Lembrete: vence hoje.\n\n${mensagemCobranca(d, c.nome, c.descricao, c.valor, c.vencimento, `CB${c.id.replace(/\W/g, "").slice(-12)}`)}`;
        if (c.clientId) await enviar(companyId, d, c.clientId, tel, c.nome, texto, `cobranca-venc:${c.id}:${hoje}`);
        else { await waEnqueue(companyId, tel, texto); await ingest({ companyId, canal: "whatsapp", ident: tel, nome: c.nome, texto, externalId: `cobranca-venc:${c.id}:${hoje}`, autor: "ia" }).catch(() => null); }
        feitos++;
      }
    }
  }
  return feitos;
}
