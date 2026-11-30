"use client";
import { useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import { iniciais } from "@/lib/domain";
import { useStore } from "@/lib/store";
import { I } from "./icons";
import { Flame, Snowflake, Thermometer } from "lucide-react";

/** Diálogo acessível: título, Escape fecha, foco preso e devolvido ao acionador. */
export function Dialog({
  title, subtitle, onClose, children, footer, wide,
}: {
  title: React.ReactNode; subtitle?: React.ReactNode; onClose(): void; children: React.ReactNode; footer?: React.ReactNode; wide?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const el = ref.current;
    const first = el?.querySelector<HTMLElement>("input, select, textarea, button:not([data-close])");
    (first ?? el)?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.stopPropagation(); onClose(); }
      if (e.key === "Tab" && el) {
        const f = [...el.querySelectorAll<HTMLElement>("a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex='-1'])")].filter((x) => x.offsetParent !== null);
        if (!f.length) return;
        const a = f[0]!, z = f[f.length - 1]!;
        if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
        else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
      }
    };
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = overflow; prev?.focus?.(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Portal no <body>: evita que um card animado (transform) desloque a janela para fora da tela.
  const janela = (
    <div className="backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby={titleId} className={`dialog${wide ? " wide" : ""}`} tabIndex={-1}>
        <div className="dialog-head">
          <div>
            <h2 id={titleId}>{title}</h2>
            {subtitle && <p className="muted" style={{ marginTop: 6 }}>{subtitle}</p>}
          </div>
          <button className="icon-btn sm" onClick={onClose} aria-label="Fechar" data-close><I.close size={18} /></button>
        </div>
        {children}
        {footer && <div className="dialog-foot">{footer}</div>}
      </div>
    </div>
  );
  return typeof document === "undefined" ? janela : createPortal(janela, document.body);
}

export function Avatar({ nome, cor, foto, size }: { nome: string; cor?: string; foto?: string; size?: "sm" | "lg" }) {
  if (foto) return <img src={foto} alt="" className={`avatar ${size ?? ""}`} />;
  return <span className={`avatar ${size ?? ""}`} style={{ background: cor ?? "var(--iris)" }} aria-hidden="true">{iniciais(nome)}</span>;
}

export function Toasts() {
  const { toasts } = useStore();
  return (
    <div className="toasts" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast ${t.tipo === "err" ? "err" : ""}`}>
          {t.tipo === "err" ? <I.close size={16} /> : <I.tick size={16} />} {t.texto}
        </div>
      ))}
    </div>
  );
}

export function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: React.ReactNode }) {
  return (
    <label className="field">
      <span>{label} {hint && <em className="hint" style={{ fontStyle: "normal" }}>· {hint}</em>}</span>
      {children}
      {error && <span className="field-error" role="alert">{error}</span>}
    </label>
  );
}

export function Empty({ titulo, texto, acao }: { titulo: string; texto?: string; acao?: React.ReactNode }) {
  return (
    <div className="empty">
      <img src="/brand/simbolo-lima.svg" alt="" />
      <b style={{ color: "var(--text)" }}>{titulo}</b>
      {texto && <span>{texto}</span>}
      {acao}
    </div>
  );
}

/** Etiqueta de temperatura do lead (identificada pela IA na conversa). */
export function TempChip({ t }: { t?: "quente" | "morno" | "frio" }) {
  if (!t) return null;
  const cfg = { quente: ["Quente", "temp-quente"], morno: ["Morno", "temp-morno"], frio: ["Frio", "temp-frio"] }[t];
  const Ico = t === "quente" ? Flame : t === "frio" ? Snowflake : Thermometer;
  return <span className={`chip ${cfg[1]}`} style={{ height: 22, gap: 4 }} title="Classificação feita pela IA a partir da conversa"><Ico size={13} strokeWidth={2.2} aria-hidden="true" />{cfg[0]}</span>;
}

/** Etiqueta vermelha com os dias sem atendimento (ajuda a montar campanhas de reativação). */
export function DiasSemChip({ dias }: { dias: number | null }) {
  if (dias === null) return null;
  return <span className={`chip ${dias >= 30 ? "err" : "ok"} num`} title="Dias desde o último atendimento">{dias === 0 ? "Atendido hoje" : `${dias} dia${dias === 1 ? "" : "s"} sem atendimento`}</span>;
}

export function ReadOnlyNotice() {
  const { can } = useStore();
  if (can("editar")) return null;
  return <p className="chip warn" style={{ marginBottom: 16 }}><I.eye size={14} /> Acesso somente leitura: você pode consultar, mas não alterar.</p>;
}
