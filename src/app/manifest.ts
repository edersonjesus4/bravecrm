// App instalável (PWA): “Adicionar à tela inicial” abre o Brave CRM em tela cheia, como um aplicativo.
import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Brave CRM",
    short_name: "Brave",
    description: "Leads, agenda, carteira e conversas com atendimento humano e IA.",
    start_url: "/notificacoes",
    scope: "/",
    display: "standalone",
    background_color: "#F5F4EF",
    theme_color: "#201D26",
    lang: "pt-BR",
    icons: [
      { src: "/brand/icone-app.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/brand/icone-app.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/brand/icone-app.svg", sizes: "any", type: "image/svg+xml" },
    ],
  };
}
