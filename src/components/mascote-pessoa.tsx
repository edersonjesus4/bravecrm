"use client";
// Mascote de cada pessoa: masculino (o original, animado em SVG) ou feminino (poses em imagem).
// A escolha fica nas preferências da empresa e também no aparelho (para a tela de login reconhecer pelo e-mail).
import { useEffect, useState } from "react";
import { useStore } from "@/lib/store";
import { Mascote, type EstadoExterno } from "./mascote";

export type TipoMascote = "m" | "f";
const CHAVE = "bravecrm-mascote-por-email";

export function mascotePorEmail(email: string): TipoMascote | null {
  try { const m = JSON.parse(localStorage.getItem(CHAVE) || "{}") as Record<string, TipoMascote>; return m[email.trim().toLowerCase()] ?? null; } catch { return null; }
}
export function lembrarMascote(email: string, tipo: TipoMascote) {
  try { const m = JSON.parse(localStorage.getItem(CHAVE) || "{}") as Record<string, TipoMascote>; m[email.trim().toLowerCase()] = tipo; localStorage.setItem(CHAVE, JSON.stringify(m)); } catch { /* ignora */ }
}

/** Mascote da pessoa logada (padrão: masculino). */
export function useMascote(): TipoMascote {
  const s = useStore();
  const pref = s.me && s.data?.preferencias?.[s.me.id]?.mascote;
  const email = s.session?.email ?? "";
  useEffect(() => { if (pref && email) lembrarMascote(email, pref); }, [pref, email]);
  return pref ?? (email ? mascotePorEmail(email) ?? "m" : "m");
}

/** Pasta das poses em imagem (12 poses com os mesmos nomes nas duas versões). */
export const pastaMascote = (t: TipoMascote) => (t === "f" ? "/brand/mascote-f" : "/brand/mascote");

/** Usa o mascote certo: tipo informado, ou o da pessoa logada. */
export function MascoteDaPessoa({ estado, tamanho, tipo }: { estado?: EstadoExterno; tamanho?: number; tipo?: TipoMascote }) {
  const daPessoa = useMascote();
  const t = tipo ?? daPessoa;
  return <Mascote estado={estado} tamanho={tamanho} tipo={t} />;
}

/** Escolha do mascote (perfil e configuração guiada). */
export function EscolherMascote({ valor, onChange }: { valor: TipoMascote | undefined; onChange(t: TipoMascote): void }) {
  return (
    <div className="mascote-escolha" role="radiogroup" aria-label="Mascote que te acompanha">
      {([["m", "Masculino", "/brand/mascote/acenando.png"], ["f", "Feminino", "/brand/mascote-f/acenando.png"]] as const).map(([t, rot, img]) => (
        <button key={t} type="button" role="radio" aria-checked={valor === t} className={valor === t ? "sel" : ""} onClick={() => onChange(t)}>
          <img src={img} alt="" /><b>{rot}</b>
        </button>
      ))}
    </div>
  );
}

/** Salva a preferência da pessoa logada. */
export function useSalvarMascote() {
  const s = useStore();
  const [, set] = useState(0);
  return (t: TipoMascote) => {
    if (!s.me) return;
    const id = s.me.id;
    if (s.session?.email) lembrarMascote(s.session.email, t);
    s.mutate("perfil", "Mascote", t === "f" ? "feminino" : "masculino", (x) => { x.preferencias = { ...x.preferencias, [id]: { ...x.preferencias?.[id], mascote: t } }; }, t === "f" ? "Pronto! A Brave vai te acompanhar." : "Pronto! O Brave vai te acompanhar.");
    set((n) => n + 1);
  };
}
