// Publicações nas redes: o que cada destino aceita (usado na tela e no servidor).
import type { CompanyData, FormatoPost, MidiaPost, Postagem, RedeSocial } from "./types";

export interface Destino { rede: RedeSocial; formato: FormatoPost; rotulo: string; descricao: string }

export const DESTINOS: Destino[] = [
  { rede: "instagram", formato: "feed", rotulo: "Instagram · Feed", descricao: "Foto ou carrossel (até 10) no perfil" },
  { rede: "instagram", formato: "reels", rotulo: "Instagram · Reels", descricao: "Vídeo vertical de 3 s a 15 min" },
  { rede: "instagram", formato: "story", rotulo: "Instagram · Stories", descricao: "Foto ou vídeo (até 60 s), some em 24 h" },
  { rede: "facebook", formato: "feed", rotulo: "Facebook · Feed", descricao: "Texto, foto ou vídeo na Página" },
  { rede: "facebook", formato: "story", rotulo: "Facebook · Stories", descricao: "Foto ou vídeo nos stories da Página" },
  { rede: "whatsapp", formato: "status", rotulo: "WhatsApp · Status", descricao: "Texto, foto ou vídeo no seu status" },
];

export const chaveDestino = (d: { rede: RedeSocial; formato: FormatoPost }) => `${d.rede}:${d.formato}`;
export const rotuloDestino = (d: { rede: RedeSocial; formato: FormatoPost }) => DESTINOS.find((x) => x.rede === d.rede && x.formato === d.formato)?.rotulo ?? `${d.rede} ${d.formato}`;

export const LIMITE_LEGENDA = 2200;
export const ehVideo = (m: MidiaPost) => m.tipo.startsWith("video/");
export const ehImagem = (m: MidiaPost) => m.tipo.startsWith("image/");

/** Canais conectados que permitem publicar. */
export function redesDisponiveis(d: CompanyData): Record<RedeSocial, { ok: boolean; motivo?: string; rotulo?: string }> {
  const ch = (c: RedeSocial) => d.channels.find((x) => x.canal === c);
  const ig = ch("instagram"), fb = ch("facebook"), wa = ch("whatsapp");
  return {
    instagram: ig?.estado === "conectado" ? { ok: true, rotulo: ig.rotulo } : { ok: false, motivo: "Conecte o Instagram em Configurações › Canais." },
    facebook: fb?.estado === "conectado" ? { ok: true, rotulo: fb.rotulo } : { ok: false, motivo: "Conecte a Página do Facebook em Configurações › Canais." },
    whatsapp: wa?.estado === "conectado" && wa.contaId === "qr" ? { ok: true, rotulo: wa.rotulo } : { ok: false, motivo: "Conecte o WhatsApp por QR Code em Configurações › Canais." },
  };
}

/** Problemas que impedem publicar em cada destino (vazio = pode publicar). */
export function validarPost(p: Pick<Postagem, "legenda" | "midias" | "destinos">): string[] {
  const erros: string[] = [];
  const videos = p.midias.filter(ehVideo), imagens = p.midias.filter(ehImagem);
  if (!p.destinos.length) erros.push("Escolha pelo menos um destino.");
  if (p.legenda.length > LIMITE_LEGENDA) erros.push(`A legenda passou de ${LIMITE_LEGENDA} caracteres.`);
  if ((p.legenda.match(/#[\p{L}\p{N}_]+/gu) ?? []).length > 30) erros.push("O Instagram aceita no máximo 30 hashtags.");
  for (const d of p.destinos) {
    const r = rotuloDestino(d);
    if (d.rede === "instagram" && d.formato === "feed") {
      if (!p.midias.length) erros.push(`${r}: adicione uma foto ou vídeo.`);
      if (p.midias.length > 10) erros.push(`${r}: o carrossel aceita até 10 itens.`);
    }
    if (d.formato === "reels" && (videos.length !== 1 || p.midias.length !== 1)) erros.push(`${r}: use exatamente 1 vídeo.`);
    if (d.formato === "story" && p.midias.length !== 1) erros.push(`${r}: use 1 foto ou 1 vídeo.`);
    if (d.rede === "facebook" && d.formato === "feed" && videos.length > 1) erros.push(`${r}: publique 1 vídeo por vez.`);
    if (d.rede === "facebook" && d.formato === "feed" && videos.length && imagens.length) erros.push(`${r}: não misture fotos e vídeo no mesmo post.`);
    if (d.formato === "status" && p.midias.length > 1) erros.push(`${r}: use 1 foto, 1 vídeo ou só texto.`);
    if (d.formato === "status" && !p.midias.length && !p.legenda.trim()) erros.push(`${r}: escreva um texto ou adicione uma mídia.`);
  }
  return [...new Set(erros)];
}

export const ROTULO_STATUS: Record<Postagem["status"], [string, string]> = {
  rascunho: ["Rascunho", ""], agendado: ["Agendado", "iris"], publicando: ["Publicando…", "warn"], publicado: ["Publicado", "ok"], parcial: ["Parcial", "warn"], erro: ["Com erro", "err"],
};

/** Situação final a partir dos resultados por destino. */
export function situacaoFinal(p: Postagem): Postagem["status"] {
  const finais = p.destinos.map((d) => p.resultados.filter((r) => r.rede === d.rede && r.formato === d.formato).at(-1));
  if (finais.some((r) => !r)) return "publicando";
  const ok = finais.filter((r) => r!.ok).length;
  return ok === finais.length ? "publicado" : ok === 0 ? "erro" : "parcial";
}
