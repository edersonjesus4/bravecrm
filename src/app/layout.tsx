import type { Metadata, Viewport } from "next";
import "./globals.css";
import { StoreProvider } from "@/lib/store";
import { Toasts } from "@/components/ui";

export const metadata: Metadata = {
  title: { default: "Brave CRM", template: "%s · Brave CRM" },
  description: "Leads, agenda, carteira e conversas com atendimento humano e IA.",
  icons: { icon: "/brand/icone-app.svg", apple: "/brand/icone-app.png" },
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: "Brave", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F5F4EF" },
    { media: "(prefers-color-scheme: dark)", color: "#121016" },
  ],
};

// Aplica o tema salvo antes da pintura para evitar "piscar".
const themeScript = `try{var t=localStorage.getItem("bravecrm-theme")||(matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light");document.documentElement.dataset.theme=t}catch(e){}`;

// Aparelhos antigos (ex.: iPad mini 1 / iOS 9) não rodam a versão completa: vão para a versão leve.
const legadoScript = `(function(){try{var p=location.pathname;if(p.indexOf("/leve")===0)return;if(typeof window.structuredClone!=="function"||typeof Array.prototype.at!=="function"||typeof window.fetch!=="function"){location.replace(p.indexOf("/entrar")===0||p==="/"?"/leve/entrar":"/leve");}}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: legadoScript }} />
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <StoreProvider>
          {children}
          <Toasts />
        </StoreProvider>
      </body>
    </html>
  );
}
