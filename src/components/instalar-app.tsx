"use client";
// “Instalar o app no celular”: no Android/Chrome abre a instalação direto; no iPhone mostra o passo a passo;
// no computador mostra um QR Code para abrir o Brave no celular e instalar.
import { useEffect, useState } from "react";
import { Download, Share, SquarePlus, MoreVertical } from "lucide-react";
import { Dialog } from "./ui";

interface PromptInstalacao extends Event { prompt(): Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> }

let adiado: PromptInstalacao | null = null;
const ouvintes = new Set<() => void>();
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); adiado = e as PromptInstalacao; ouvintes.forEach((f) => f()); });
  window.addEventListener("appinstalled", () => { adiado = null; ouvintes.forEach((f) => f()); });
}

export function useInstalarApp() {
  const [, set] = useState(0);
  useEffect(() => { const f = () => set((n) => n + 1); ouvintes.add(f); return () => { ouvintes.delete(f); }; }, []);
  const instalado = typeof window !== "undefined" && (window.matchMedia?.("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true);
  return { podeDireto: !!adiado, instalado };
}

export async function instalarDireto(): Promise<boolean> {
  if (!adiado) return false;
  await adiado.prompt();
  const r = await adiado.userChoice.catch(() => ({ outcome: "dismissed" as const }));
  adiado = null; ouvintes.forEach((f) => f());
  return r.outcome === "accepted";
}

export function InstalarAppDialog({ onClose }: { onClose(): void }) {
  const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
  const ios = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && typeof document !== "undefined" && "ontouchend" in document);
  const android = /Android/i.test(ua);
  const celular = ios || android;
  const [qr, setQr] = useState("");
  const url = typeof location !== "undefined" ? `${location.origin}/entrar` : "";
  useEffect(() => { if (!celular && url) void import("qrcode").then((Q) => Q.default.toDataURL(url, { margin: 1, width: 220 })).then(setQr).catch(() => null); }, [celular, url]);
  return (
    <Dialog title="Instalar o Brave no celular" subtitle="Ele abre em tela cheia, com ícone na tela inicial, como um aplicativo." onClose={onClose}>
      <div className="stack instalar">
        {ios && (
          <ol className="instalar-passos">
            <li><span className="seg-icone"><Share size={20} /></span><div><b>Toque em Compartilhar</b><span className="small muted">O ícone de quadrado com seta, na barra do Safari.</span></div></li>
            <li><span className="seg-icone"><SquarePlus size={20} /></span><div><b>Escolha “Adicionar à Tela de Início”</b><span className="small muted">Role a lista se precisar.</span></div></li>
            <li><span className="seg-icone"><Download size={20} /></span><div><b>Toque em “Adicionar”</b><span className="small muted">O Brave aparece na tela do iPhone.</span></div></li>
          </ol>
        )}
        {android && (
          <ol className="instalar-passos">
            <li><span className="seg-icone"><MoreVertical size={20} /></span><div><b>Toque no menu ⋮ do Chrome</b><span className="small muted">No canto de cima, à direita.</span></div></li>
            <li><span className="seg-icone"><Download size={20} /></span><div><b>Escolha “Instalar app” ou “Adicionar à tela inicial”</b><span className="small muted">E confirme.</span></div></li>
          </ol>
        )}
        {!celular && (
          <div className="instalar-qr">
            {qr && <img src={qr} alt="QR Code para abrir o Brave no celular" width={200} height={200} />}
            <div className="stack" style={{ gap: 6 }}>
              <b>Aponte a câmera do celular para o QR Code</b>
              <span className="small muted">O Brave abre no navegador do celular. Depois, toque em “Instalar o app no celular” no menu da sua foto e siga os passos (Android ou iPhone).</span>
              <span className="small muted">Neste computador você também pode instalar: no Chrome ou Edge, use o ícone de instalar na barra de endereço.</span>
            </div>
          </div>
        )}
      </div>
    </Dialog>
  );
}
