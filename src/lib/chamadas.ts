"use client";
// Chamadas de voz/vídeo do WhatsApp (QR Code): a tela consulta a cada poucos segundos e todos os componentes compartilham o resultado.
import { useEffect, useSyncExternalStore } from "react";
import { sb } from "./supabase-browser";

export interface Chamada { callId: string; de: string; nome?: string | null; video: boolean; status: "tocando" | "recusar" | "recusada" | "encerrada" | "perdida" | "atendida"; vista: boolean; criadoEm: string }

let lista: Chamada[] = [];
const ouvintes = new Set<() => void>();
const avisar = () => ouvintes.forEach((f) => f());

async function carregar(companyId: string) {
  const { data, error } = await sb().rpc("crm_wa_calls_recentes", { p_company: companyId });
  if (error || !Array.isArray(data)) return;
  const nova = data as Chamada[];
  if (JSON.stringify(nova) !== JSON.stringify(lista)) { lista = nova; avisar(); }
}

/** Liga a consulta (uma vez, no layout). Mais rápida enquanto há chamada tocando. */
export function useMonitorChamadas(companyId: string | undefined, ativo: boolean) {
  useEffect(() => {
    if (!companyId || !ativo) return;
    let vivo = true;
    let t: ReturnType<typeof setTimeout>;
    const ciclo = async () => {
      if (!document.hidden) await carregar(companyId).catch(() => null);
      if (!vivo) return;
      const tocando = lista.some((c) => c.status === "tocando");
      t = setTimeout(ciclo, tocando ? 2000 : 4000);
    };
    void ciclo();
    return () => { vivo = false; clearTimeout(t); };
  }, [companyId, ativo]);
}

export function useChamadas(): Chamada[] {
  return useSyncExternalStore((f) => { ouvintes.add(f); return () => ouvintes.delete(f); }, () => lista, () => lista);
}

export async function acaoChamada(companyId: string, callId: string, acao: "recusar" | "vista") {
  lista = lista.map((c) => (c.callId === callId ? { ...c, vista: true, status: acao === "recusar" && c.status === "tocando" ? "recusar" : c.status } : c));
  avisar();
  await sb().rpc("crm_wa_call_acao", { p_company: companyId, p_call_id: callId, p_acao: acao });
}

/** Chamada tocando agora (o WhatsApp desiste depois de ~60 s). */
export const tocandoAgora = (l: Chamada[]) => l.find((c) => c.status === "tocando" && !c.vista && Date.now() - new Date(c.criadoEm).getTime() < 75_000);
