"use client";
import { useEffect, useMemo, useState } from "react";
import { useStore } from "@/lib/store";
import { useChamadas } from "@/lib/chamadas";
import { calcularNotificacoes, lerLidas, salvarLidas, type Notificacao } from "@/lib/notificacoes";

/** Erro do WhatsApp por QR Code (ex.: sessão encerrada no celular), consultado a cada minuto. */
function useErroWhatsApp(companyId: string | undefined, usaQr: boolean) {
  const [erro, setErro] = useState<string | null>(null);
  useEffect(() => {
    if (!companyId || !usaQr) { setErro(null); return; }
    let vivo = true;
    const ver = async () => {
      const r = await fetch(`/api/whatsapp/qr?companyId=${companyId}`, { cache: "no-store" }).catch(() => null);
      const j = r?.ok ? await r.json().catch(() => null) : null;
      if (vivo) setErro(j && j.status !== "conectado" && j.erro ? String(j.erro) : null);
    };
    void ver();
    const t = setInterval(() => { if (!document.hidden) void ver(); }, 60_000);
    return () => { vivo = false; clearInterval(t); };
  }, [companyId, usaQr]);
  return erro;
}

export function useNotificacoes() {
  const s = useStore();
  const d = s.data;
  const chamadas = useChamadas();
  const usaQr = Boolean(d?.channels.some((c) => c.canal === "whatsapp" && c.contaId === "qr"));
  const whatsappErro = useErroWhatsApp(s.remote ? d?.company.id : undefined, usaQr);
  const [versao, setVersao] = useState(0);
  const [agora, setAgora] = useState(() => Date.now());
  useEffect(() => {
    const f = () => setVersao((v) => v + 1);
    window.addEventListener("bravecrm-notif", f);
    const t = setInterval(() => setAgora(Date.now()), 60_000); // itens que dependem do relógio (ex.: espera de 30 min)
    return () => { window.removeEventListener("bravecrm-notif", f); clearInterval(t); };
  }, []);
  const lista = useMemo(() => (d ? calcularNotificacoes(d, { chamadas, whatsappErro }) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [d, chamadas, whatsappErro, agora]);
  const lidas = useMemo(() => (d && s.me ? lerLidas(d.company.id, s.me.id) : new Set<string>()),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [d?.company.id, s.me?.id, versao]);
  const naoLidas = lista.filter((n) => !lidas.has(n.id));
  const marcar = (ids: string[]) => {
    if (!d || !s.me) return;
    const set = lerLidas(d.company.id, s.me.id);
    ids.forEach((i) => set.add(i));
    salvarLidas(d.company.id, s.me.id, set);
  };
  const desmarcar = (id: string) => {
    if (!d || !s.me) return;
    const set = lerLidas(d.company.id, s.me.id);
    set.delete(id);
    salvarLidas(d.company.id, s.me.id, set);
  };
  return { lista, lidas, naoLidas, contagem: naoLidas.filter((n) => n.prioridade !== "info").length, marcar, desmarcar } as {
    lista: Notificacao[]; lidas: Set<string>; naoLidas: Notificacao[]; contagem: number; marcar(ids: string[]): void; desmarcar(id: string): void;
  };
}
