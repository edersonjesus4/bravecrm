// Ícones da marca (grade 24, traço 1,7, pontas arredondadas) + logos dos canais.
import type { SVGProps } from "react";
import type { Canal } from "@/lib/types";

type P = SVGProps<SVGSVGElement> & { size?: number };

function Base({ size = 20, children, ...rest }: P & { children: React.ReactNode }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" {...rest}>
      {children}
    </svg>
  );
}

export const I = {
  home: (p: P) => <Base {...p}><rect x="3" y="3" width="7" height="7" rx="1.8" /><rect x="14" y="3" width="7" height="7" rx="1.8" /><rect x="3" y="14" width="7" height="7" rx="1.8" /><rect x="14" y="14" width="7" height="7" rx="1.8" /></Base>,
  funnel: (p: P) => <Base {...p}><path d="M3 5h18M6 11h12M9 17h6" /></Base>,
  cal: (p: P) => <Base {...p}><rect x="3" y="5" width="18" height="16" rx="3" /><path d="M7 3v4m10-4v4M3 11h18m-14 4h3" /></Base>,
  arrow: (p: P) => <Base {...p}><path d="M4 12h15m-6-6 6 6-6 6" /></Base>,
  back: (p: P) => <Base {...p}><path d="M20 12H5m6 6-6-6 6-6" /></Base>,
  up: (p: P) => <Base {...p}><path d="M6 17 18 5M7 5h11v11" /></Base>,
  exit: (p: P) => <Base {...p}><path d="M10 4H5v16h5m0-8h11m-4-4 4 4-4 4" /></Base>,
  chat: (p: P) => <Base {...p}><path d="M21 11a8.5 8.5 0 0 1-9 8H8l-5 2 1-5a8 8 0 0 1-1-5 9 9 0 0 1 18 0Z" /><path d="M8 11h8" /></Base>,
  clock: (p: P) => <Base {...p}><circle cx="12" cy="12" r="9" /><path d="M12 7v6l4 2" /></Base>,
  eye: (p: P) => <Base {...p}><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="2.4" /></Base>,
  eyeOff: (p: P) => <Base {...p}><path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4M6.6 6.6A17 17 0 0 0 2 12s3.5 7 10 7a9.6 9.6 0 0 0 4.4-1" /><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" /></Base>,
  tick: (p: P) => <Base {...p}><path d="m4 13 5 5L20 6" /></Base>,
  person: (p: P) => <Base {...p}><circle cx="12" cy="8" r="4" /><path d="M4 21v-2c0-3 3-5 8-5s8 2 8 5v2" /></Base>,
  people: (p: P) => <Base {...p}><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20v-1.5c0-2.6 2.6-4.5 6.5-4.5s6.5 1.9 6.5 4.5V20" /><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18.5 14.3c1.9.6 3 1.9 3 3.7V20" /></Base>,
  plus: (p: P) => <Base {...p}><path d="M12 4v16M4 12h16" /></Base>,
  down: (p: P) => <Base {...p}><path d="m6 9 6 6 6-6" /></Base>,
  left: (p: P) => <Base {...p}><path d="m15 6-6 6 6 6" /></Base>,
  right: (p: P) => <Base {...p}><path d="m9 6 6 6-6 6" /></Base>,
  close: (p: P) => <Base {...p}><path d="M6 6l12 12M18 6 6 18" /></Base>,
  search: (p: P) => <Base {...p}><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></Base>,
  bell: (p: P) => <Base {...p}><path d="M6 16V11a6 6 0 1 1 12 0v5l2 2H4l2-2Z" /><path d="M10 21h4" /></Base>,
  gear: (p: P) => <Base {...p}><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" /></Base>,
  wallet: (p: P) => <Base {...p}><rect x="3" y="6" width="18" height="14" rx="3" /><path d="M3 10h18M16 15h2M7 3h10" /></Base>,
  check: (p: P) => <Base {...p}><rect x="3" y="3" width="18" height="18" rx="5" /><path d="m8 12 3 3 5-6" /></Base>,
  sparkle: (p: P) => <Base {...p}><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3ZM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8L19 16Z" /></Base>,
  sun: (p: P) => <Base {...p}><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></Base>,
  moon: (p: P) => <Base {...p}><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" /></Base>,
  sidebar: (p: P) => <Base {...p}><rect x="3" y="4" width="18" height="16" rx="3" /><path d="M9 4v16" /></Base>,
  archive: (p: P) => <Base {...p}><rect x="3" y="4" width="18" height="5" rx="1.5" /><path d="M5 9v9a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9M10 13h4" /></Base>,
  edit: (p: P) => <Base {...p}><path d="M4 20h4L19 9l-4-4L4 16v4ZM14 6l4 4" /></Base>,
  trash: (p: P) => <Base {...p}><path d="M4 7h16M10 11v6m4-6v6M6 7l1 13h10l1-13M9 7V4h6v3" /></Base>,
  send: (p: P) => <Base {...p}><path d="M21 3 10 14M21 3l-7 18-4-7-7-4 18-7Z" /></Base>,
  hand: (p: P) => <Base {...p}><path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V12m0-7.5v-1a1.5 1.5 0 0 1 3 0V12m0-6.5a1.5 1.5 0 0 1 3 0V13m0-4.5a1.5 1.5 0 0 1 3 0V15a7 7 0 0 1-7 7h-1.5a6 6 0 0 1-4.6-2.2L3.5 15.6a1.6 1.6 0 0 1 2.4-2.1L8 15.5" /></Base>,
  shield: (p: P) => <Base {...p}><path d="M12 3 4 6v6c0 4.5 3.4 8.3 8 9 4.6-.7 8-4.5 8-9V6l-8-3Z" /><path d="m9 12 2 2 4-4" /></Base>,
  book: (p: P) => <Base {...p}><path d="M4 5a2 2 0 0 1 2-2h14v15H6a2 2 0 0 0-2 2V5Z" /><path d="M4 20a2 2 0 0 0 2 2h14v-4" /></Base>,
  brain: (p: P) => <Base {...p}><path d="M9 3a3 3 0 0 0-3 3 3 3 0 0 0-2 5 3 3 0 0 0 1 5 3 3 0 0 0 4 4V3ZM15 3a3 3 0 0 1 3 3 3 3 0 0 1 2 5 3 3 0 0 1-1 5 3 3 0 0 1-4 4V3Z" /></Base>,
  refresh: (p: P) => <Base {...p}><path d="M20 11a8 8 0 0 0-14.3-4.6L4 8m0-5v5h5M4 13a8 8 0 0 0 14.3 4.6L20 16m0 5v-5h-5" /></Base>,
  plug: (p: P) => <Base {...p}><path d="M9 3v5m6-5v5M6 8h12v3a6 6 0 0 1-12 0V8Zm6 9v4" /></Base>,
  list: (p: P) => <Base {...p}><path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01" /></Base>,
  money: (p: P) => <Base {...p}><rect x="2" y="6" width="20" height="12" rx="3" /><circle cx="12" cy="12" r="2.5" /><path d="M6 12h.01M18 12h.01" /></Base>,
  template: (p: P) => <Base {...p}><rect x="3" y="3" width="18" height="18" rx="4" /><path d="M7 8h10M7 12h6M7 16h8" /></Base>,
  audit: (p: P) => <Base {...p}><path d="M9 3h6l1 2h3v16H5V5h3l1-2Z" /><path d="M9 12h6M9 16h4" /></Base>,
  phone: (p: P) => <Base {...p}><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2Z" /></Base>,
};

/* -------- Logos oficiais simplificados dos canais (identificação do canal) -------- */

export function WhatsAppLogo({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
      <path d="M12.04 2a9.9 9.9 0 0 0-8.5 14.98L2 22l5.17-1.5A9.92 9.92 0 1 0 12.04 2Zm0 18.1a8.2 8.2 0 0 1-4.17-1.14l-.3-.18-3.07.9.92-2.99-.2-.31a8.2 8.2 0 1 1 6.82 3.72Zm4.5-6.14c-.25-.12-1.46-.72-1.69-.8-.22-.08-.39-.12-.55.13-.17.24-.64.8-.78.96-.14.17-.29.19-.53.06a6.7 6.7 0 0 1-3.32-2.9c-.25-.43.25-.4.71-1.33.08-.16.04-.3-.02-.43-.06-.12-.55-1.33-.76-1.82-.2-.48-.4-.41-.55-.42h-.47a.9.9 0 0 0-.65.3 2.74 2.74 0 0 0-.85 2.03 4.75 4.75 0 0 0 1 2.52c.12.16 1.7 2.6 4.13 3.65 1.53.66 2.13.72 2.9.6.47-.07 1.46-.6 1.66-1.17.2-.58.2-1.07.15-1.17-.06-.1-.22-.17-.47-.29Z" />
    </svg>
  );
}
export function InstagramLogo({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="3" y="3" width="18" height="18" rx="5.5" />
      <circle cx="12" cy="12" r="4.2" />
      <circle cx="17.4" cy="6.6" r="1.1" fill="currentColor" stroke="none" />
    </svg>
  );
}
export function FacebookLogo({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
      <path d="M13.5 21.9v-7.4H16l.4-3h-2.9V9.6c0-.86.25-1.45 1.48-1.45h1.57V5.48a21 21 0 0 0-2.3-.12c-2.27 0-3.83 1.39-3.83 3.94v2.2H7.86v3h2.56v7.4A10 10 0 1 1 13.5 21.9Z" />
    </svg>
  );
}
export function TikTokLogo({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
      <path d="M16.6 3c.3 2.2 1.6 3.7 3.9 3.9v3a7.2 7.2 0 0 1-3.8-1.2v6.1A5.8 5.8 0 1 1 10.9 9v3.1a2.8 2.8 0 1 0 2.3 2.7V3h3.4Z" />
    </svg>
  );
}

export const CANAL_INFO: Record<Canal, { nome: string; cor: string; fundo: string; Logo: (p: { size?: number }) => React.ReactElement }> = {
  whatsapp: { nome: "WhatsApp", cor: "#fff", fundo: "#25D366", Logo: WhatsAppLogo },
  instagram: { nome: "Instagram", cor: "#fff", fundo: "linear-gradient(45deg,#F58529,#DD2A7B 45%,#8134AF 75%,#515BD4)", Logo: InstagramLogo },
  facebook: { nome: "Facebook", cor: "#fff", fundo: "#1877F2", Logo: FacebookLogo },
  tiktok: { nome: "TikTok", cor: "#fff", fundo: "#111", Logo: TikTokLogo },
};

export function CanalBadge({ canal, size = 20 }: { canal: Canal; size?: number }) {
  const info = CANAL_INFO[canal];
  return (
    <span className="badge-ch" style={{ background: info.fundo, color: info.cor, width: size, height: size, borderRadius: "50%", display: "inline-grid", placeItems: "center" }} title={info.nome}>
      <info.Logo size={Math.round(size * 0.62)} />
      <span className="sr-only">{info.nome}</span>
    </span>
  );
}
