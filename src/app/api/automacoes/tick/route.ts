// Chamado pelo worker do WhatsApp (a cada ~15 s, só com o WhatsApp por QR conectado).
// • Campanhas: envia UMA mensagem por vez, respeitando o intervalo escolhido (boas práticas da Meta).
// • Resumo diário: às 8h (fuso da empresa) manda o parecer do dia anterior no WhatsApp da gestão.
import { NextResponse } from "next/server";
import { z } from "zod";
import { enqueueCampaignMedia, getSecrets, getWorkspace, ingest, serverMutate, serverTokenOk, waEnqueue } from "@/lib/server/db";
import { variarTexto } from "@/lib/server/lead-intel";
import { retomarConversas } from "@/lib/server/retomar";
import { FUSO_PADRAO, diaIso, partesNoFuso } from "@/lib/agenda-rules";
import { preencherModelo } from "@/lib/domain";
import { destinosResumo, montarResumo } from "@/lib/resumo-diario";
import { executarRecursos } from "@/lib/server/recursos";
import type { Campaign, CompanyData } from "@/lib/types";

export const maxDuration = 60;

export async function POST(req: Request) {
  if (!serverTokenOk(req.headers.get("x-crm-server-token"))) return new NextResponse("Forbidden", { status: 403 });
  const b = z.object({ companyId: z.string().max(40) }).safeParse(await req.json().catch(() => null));
  if (!b.success) return new NextResponse("Bad request", { status: 400 });
  const companyId = b.data.companyId;
  const ws = await getWorkspace(companyId);
  if (!ws) return NextResponse.json({ ok: false });
  const out = { campanhas: 0, resumo: false, retomadas: 0 };
  try { out.campanhas = await campanhas(companyId, ws.data); } catch (e) { console.error("crm_campaign_failed", (e as Error).message.slice(0, 200)); }
  try { out.retomadas = await retomarConversas(companyId, ws.data); } catch (e) { console.error("crm_retomada_failed", (e as Error).message.slice(0, 200)); }
  try { await executarRecursos(companyId, ws.data); } catch (e) { console.error("crm_recursos_failed", (e as Error).message.slice(0, 200)); }
  try { out.resumo = await resumoDiario(companyId, ws.data); } catch (e) { console.error("crm_summary_failed", (e as Error).message.slice(0, 200)); }
  return NextResponse.json({ ok: true, ...out });
}

/* ---------------- campanhas ---------------- */

async function campanhas(companyId: string, d: CompanyData): Promise<number> {
  const agora = Date.now();
  const devidas = (d.campanhas ?? []).filter((c) =>
    (c.estado === "agendada" || c.estado === "enviando") && new Date(c.agendadoPara).getTime() <= agora &&
    (!c.ultimoEnvio || new Date(c.ultimoEnvio).getTime() + Math.max(20, c.intervaloSeg) * 1000 <= agora));
  let enviadas = 0;
  let secrets: Record<string, string> | null = null;
  for (const camp of devidas) {
    const feitos = new Set(camp.enviados.map((e) => e.clientId));
    // Fila: fichas da carteira e depois os números avulsos colados (chave "tel:<número>").
    const fila = [
      ...camp.destinatarios.map((id) => d.clients.find((c) => c.id === id)).filter((c): c is NonNullable<typeof c> => !!c).map((c) => ({ id: c.id, nome: c.nome, whatsapp: c.whatsapp })),
      ...(camp.avulsos ?? []).map((a) => ({ id: `tel:${a.whatsapp.replace(/\D/g, "")}`, nome: a.nome || "", whatsapp: a.whatsapp })),
    ];
    const proximo = fila.find((c) => !feitos.has(c.id));
    if (!proximo) {
      await serverMutate(companyId, (dd) => { const c = dd.campanhas?.find((x) => x.id === camp.id); if (!c || c.estado === "concluida") return false; c.estado = "concluida"; });
      continue;
    }
    // Reserva o envio antes de mandar (evita mensagem duplicada se dois ciclos rodarem juntos).
    const quando = new Date().toISOString();
    let reservado = false;
    await serverMutate(companyId, (dd) => {
      const c = dd.campanhas?.find((x) => x.id === camp.id);
      if (!c || (c.estado !== "agendada" && c.estado !== "enviando") || c.enviados.some((e) => e.clientId === proximo.id)) return false;
      if (c.ultimoEnvio && new Date(c.ultimoEnvio).getTime() + Math.max(20, c.intervaloSeg) * 1000 > Date.now()) return false;
      c.estado = "enviando"; c.ultimoEnvio = quando;
      const tel = proximo.whatsapp?.replace(/\D/g, "");
      c.enviados.push({ clientId: proximo.id, quando, ok: !!tel, erro: tel ? undefined : "Sem WhatsApp na ficha" });
      reservado = true;
    });
    if (!reservado) continue;
    const tel = proximo.whatsapp?.replace(/\D/g, "");
    if (!tel) continue;
    try {
      let texto = preencherModelo(camp.mensagem, { nome: proximo.nome.split(" ")[0] ?? "", empresa: d.company.nome }).replace(/,\s*([!?.])/g, "$1").replace(/ {2,}/g, " ");
      if (camp.variarComIa) { secrets ??= await getSecrets(companyId); texto = await variarTexto(d, secrets, texto); }
      await enviarCampanha(companyId, camp, tel, texto);
      await ingest({ companyId, canal: "whatsapp", ident: tel, nome: proximo.nome || tel, texto: `📣 ${texto}${camp.anexos.length ? `\n[${camp.anexos.map((a) => a.nome).join(", ")}]` : ""}`, externalId: `camp:${camp.id}:${proximo.id}`, autor: "ia" }).catch(() => null);
      enviadas++;
    } catch (e) {
      await serverMutate(companyId, (dd) => {
        const r = dd.campanhas?.find((x) => x.id === camp.id)?.enviados.find((x) => x.clientId === proximo.id && x.quando === quando);
        if (!r) return false; r.ok = false; r.erro = (e as Error).message.slice(0, 120);
      }).catch(() => null);
    }
  }
  return enviadas;
}

async function enviarCampanha(companyId: string, camp: Campaign, tel: string, texto: string) {
  if (!camp.anexos.length) { await waEnqueue(companyId, tel, texto); return; }
  // Primeiro arquivo leva o texto como legenda; os demais vão em seguida.
  for (const [i, anexo] of camp.anexos.entries()) {
    await enqueueCampaignMedia(companyId, crypto.randomUUID(), tel, i === 0 ? texto : "", { caminho: anexo.caminho, nome: anexo.nome, tipo: anexo.tipo, tamanho: anexo.tamanho });
  }
}

/* ---------------- resumo diário ---------------- */

async function resumoDiario(companyId: string, d: CompanyData): Promise<boolean> {
  if (d.resumoDiario?.ativo === false) return false;
  const fuso = d.company.fuso || FUSO_PADRAO;
  const agora = partesNoFuso(new Date(), fuso);
  const hoje = diaIso(agora);
  if (agora.hora < (d.resumoDiario?.hora ?? 8) || d.resumoDiario?.ultimoEnvio === hoje) return false;
  const { destinos } = destinosResumo(d);
  if (!destinos.length) return false;
  let marcado = false;
  await serverMutate(companyId, (dd) => {
    if (dd.resumoDiario?.ultimoEnvio === hoje) return false;
    dd.resumoDiario = { ativo: true, ...dd.resumoDiario, ultimoEnvio: hoje };
    marcado = true;
  });
  if (!marcado) return false;
  const texto = montarResumo(d);
  for (const x of destinos) await waEnqueue(companyId, x.tel, texto.replace("{nome}", x.nome.split(" ")[0] ?? "").replace("Bom dia, !", "Bom dia!"));
  return true;
}
