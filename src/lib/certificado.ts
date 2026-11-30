// Certificados: desenha o modelo (imagem limpa + textos) num canvas A4 paisagem e gera o PDF no navegador.
// O PDF é montado à mão (imagem JPEG em página A4 horizontal), sem bibliotecas externas.
import type { CertChave, CertField, CertImage, CertLogo, CertTemplate } from "./types";
import { chatFileUrl } from "./chat";

export const A4 = { w: 3508, h: 2480 }; // 300 dpi
export const FONTES = [
  { valor: "Urbanist", rotulo: "Urbanist (moderna)" },
  { valor: "Inter", rotulo: "Inter (limpa)" },
  { valor: "Georgia", rotulo: "Georgia (clássica)" },
  { valor: "'Times New Roman'", rotulo: "Times (tradicional)" },
  { valor: "'Palatino Linotype', Palatino, 'Book Antiqua', Georgia, serif", rotulo: "Palatino (elegante)" },
  { valor: "'Brush Script MT', 'Segoe Script', cursive", rotulo: "Manuscrita" },
  { valor: "'Segoe Script', 'Brush Script MT', 'Snell Roundhand', cursive", rotulo: "Manuscrita leve" },
];
export const CHAVES: { chave: CertChave; rotulo: string }[] = [
  { chave: "nome", rotulo: "Nome do cliente" },
  { chave: "curso", rotulo: "Curso / procedimento" },
  { chave: "data", rotulo: "Data" },
  { chave: "cargaHoraria", rotulo: "Carga horária" },
  { chave: "instrutor", rotulo: "Profissional / instrutora" },
  { chave: "local", rotulo: "Local" },
  { chave: "codigo", rotulo: "Código de autenticidade" },
  { chave: "livre", rotulo: "Texto livre" },
];

let n = 0;
const novoId = () => `cf_${Date.now().toString(36)}${(n++).toString(36)}`;

export function campoPadrao(chave: CertChave, y = 50): CertField {
  const base = { id: novoId(), chave, rotulo: CHAVES.find((c) => c.chave === chave)?.rotulo ?? "Texto", x: 50, y, largura: 80, cor: "#201D26", fonte: "Georgia", negrito: false, alinhar: "center" as const };
  if (chave === "nome") return { ...base, tamanho: 7, fonte: "'Brush Script MT', 'Segoe Script', cursive", cor: "#674788" };
  if (chave === "codigo") return { ...base, tamanho: 1.6, y: 94, x: 50, fonte: "Inter", cor: "#635F68" };
  if (chave === "livre") return { ...base, tamanho: 2.6, textoFixo: "Certificamos que" };
  return { ...base, tamanho: 2.8 };
}

/** Disposição inicial pronta (o usuário só ajusta arrastando sobre a imagem). */
export function camposIniciais(): CertField[] {
  return [
    { ...campoPadrao("livre", 36), textoFixo: "Certificamos que" },
    campoPadrao("nome", 47),
    { ...campoPadrao("curso", 59), textoFixo: "concluiu {curso}" },
    { ...campoPadrao("data", 70), textoFixo: "{local}, {data}" },
    campoPadrao("codigo", 94),
  ];
}

/** Texto final de um campo (textoFixo aceita {nome}, {curso}, {data}… como no WhatsApp). */
export function textoCampo(c: CertField, valores: Record<string, string>): string {
  // Texto alterado só neste certificado (chave "t:<id do campo>") tem prioridade sobre o do modelo.
  const proprio = valores[`t:${c.id}`];
  const base = proprio !== undefined ? proprio : c.textoFixo?.trim() ? c.textoFixo : c.chave === "livre" ? "" : `{${c.chave}}`;
  const t = base.replace(/\{(\w+)\}/g, (_, k: string) => valores[k] ?? "").replace(/^[\s,.-]+|[\s,]+$/g, "").replace(/\s{2,}/g, " ");
  return c.maiusculas ? t.toLocaleUpperCase("pt-BR") : t;
}

export function urlImagem(img?: CertImage): string | undefined {
  if (!img) return undefined;
  return img.dataUrl || chatFileUrl(img.caminho);
}

/** Carrega a imagem como blob local (não “contamina” o canvas e permite exportar). */
export async function carregarImagem(img?: CertImage): Promise<HTMLImageElement | null> {
  const url = urlImagem(img);
  if (!url) return null;
  let src = url;
  if (!url.startsWith("data:")) {
    const r = await fetch(url);
    if (!r.ok) throw new Error("Não foi possível abrir a imagem do certificado.");
    src = URL.createObjectURL(await r.blob());
  }
  const el = new Image();
  el.decoding = "async";
  el.src = src;
  await el.decode();
  return el;
}

function quebrar(ctx: CanvasRenderingContext2D, texto: string, max: number): string[] {
  const linhas: string[] = [];
  for (const par of texto.split("\n")) {
    let atual = "";
    for (const p of par.split(" ")) {
      const t = atual ? `${atual} ${p}` : p;
      if (ctx.measureText(t).width > max && atual) { linhas.push(atual); atual = p; } else atual = t;
    }
    linhas.push(atual);
  }
  return linhas;
}

/** Desenha o certificado inteiro no canvas (mesmo resultado da prévia e do PDF). */
export function desenhar(canvas: HTMLCanvasElement, fundo: HTMLImageElement | null, campos: CertField[], valores: Record<string, string>, opts: { destacar?: string; escala?: number; logo?: { img: HTMLImageElement; x: number; y: number; largura: number } | null } = {}) {
  const e = opts.escala ?? 1;
  canvas.width = Math.round(A4.w * e); canvas.height = Math.round(A4.h * e);
  const ctx = canvas.getContext("2d")!;
  ctx.setTransform(e, 0, 0, e, 0, 0);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, A4.w, A4.h);
  if (fundo) {
    // Preenche a página mantendo a proporção (corta o excesso, como “cobrir”).
    const s = Math.max(A4.w / fundo.naturalWidth, A4.h / fundo.naturalHeight);
    const w = fundo.naturalWidth * s, h = fundo.naturalHeight * s;
    ctx.drawImage(fundo, (A4.w - w) / 2, (A4.h - h) / 2, w, h);
  } else {
    ctx.strokeStyle = "#D6C9F4"; ctx.lineWidth = 40; ctx.strokeRect(80, 80, A4.w - 160, A4.h - 160);
  }
  if (opts.logo) {
    // Logo opcional (x/y = centro em %, largura em % da página).
    const lw = (opts.logo.largura / 100) * A4.w;
    const lh = lw * (opts.logo.img.naturalHeight / opts.logo.img.naturalWidth);
    ctx.drawImage(opts.logo.img, (opts.logo.x / 100) * A4.w - lw / 2, (opts.logo.y / 100) * A4.h - lh / 2, lw, lh);
  }
  for (const c of campos) {
    const texto = textoCampo(c, valores);
    if (!texto) continue;
    const px = (c.tamanho / 100) * A4.h;
    // Família de reserva: aparelhos sem a fonte escolhida (ex.: Georgia no Android) usam uma serifada parecida.
    const familia = /serif|cursive|sans/.test(c.fonte) ? c.fonte : `${c.fonte}, ${/Urbanist|Inter/.test(c.fonte) ? "'Segoe UI', Roboto, sans-serif" : "'Times New Roman', 'Noto Serif', serif"}`;
    ctx.font = `${c.italico ? "italic " : ""}${c.negrito ? 700 : 400} ${px}px ${familia}`;
    // Espaçamento entre letras (navegadores atuais); nos antigos o texto sai sem o espaçamento extra.
    (ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = c.espacamento ? `${Math.round(c.espacamento * px)}px` : "0px";
    ctx.fillStyle = c.cor;
    ctx.textAlign = c.alinhar;
    ctx.textBaseline = "middle";
    const max = (c.largura / 100) * A4.w;
    const linhas = quebrar(ctx, texto, max);
    const alt = px * 1.22;
    const y0 = (c.y / 100) * A4.h - ((linhas.length - 1) * alt) / 2;
    const x = (c.x / 100) * A4.w;
    linhas.forEach((l, i) => ctx.fillText(l, x, y0 + i * alt));
    if (opts.destacar === c.id) {
      const larg = Math.min(max, Math.max(...linhas.map((l) => ctx.measureText(l).width)));
      const esq = c.alinhar === "center" ? x - larg / 2 : c.alinhar === "right" ? x - larg : x;
      ctx.strokeStyle = "#674788"; ctx.lineWidth = 8; ctx.setLineDash([24, 16]);
      ctx.strokeRect(esq - 20, y0 - alt / 2 - 10, larg + 40, linhas.length * alt + 20);
      ctx.setLineDash([]);
    }
  }
}

/* ---------------- PDF (A4 paisagem, uma página por certificado) ---------------- */

function jpegBytes(canvas: HTMLCanvasElement): Uint8Array {
  const b64 = canvas.toDataURL("image/jpeg", 0.92).split(",")[1]!;
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** Monta um PDF com uma página A4 horizontal (842×595 pt) por imagem. */
export function montarPdf(paginas: HTMLCanvasElement[], titulo = "Certificado"): Blob {
  const enc = new TextEncoder();
  const partes: Uint8Array[] = [];
  const offsets: number[] = [];
  let tam = 0;
  const add = (x: string | Uint8Array) => { const b = typeof x === "string" ? enc.encode(x) : x; partes.push(b); tam += b.length; };
  const obj = (num: number, corpo: () => void) => { offsets[num] = tam; add(`${num} 0 obj\n`); corpo(); add("\nendobj\n"); };
  const W = 842, H = 595;
  const qtd = paginas.length;
  // objetos: 1 catálogo, 2 páginas, 3 info; por página i: página, conteúdo, imagem
  const pag = (i: number) => 4 + i * 3;
  add("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
  obj(1, () => add("<< /Type /Catalog /Pages 2 0 R >>"));
  obj(2, () => add(`<< /Type /Pages /Count ${qtd} /Kids [${paginas.map((_, i) => `${pag(i)} 0 R`).join(" ")}] >>`));
  const tituloSeguro = titulo.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\x20-\x7E]/g, "").replace(/[()\\]/g, "");
  obj(3, () => add(`<< /Title (${tituloSeguro}) /Creator (Brave CRM) >>`));
  paginas.forEach((cv, i) => {
    const jpg = jpegBytes(cv);
    const conteudo = `q ${W} 0 0 ${H} 0 0 cm /Im0 Do Q`;
    obj(pag(i), () => add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /XObject << /Im0 ${pag(i) + 2} 0 R >> >> /Contents ${pag(i) + 1} 0 R >>`));
    obj(pag(i) + 1, () => add(`<< /Length ${conteudo.length} >>\nstream\n${conteudo}\nendstream`));
    obj(pag(i) + 2, () => { add(`<< /Type /XObject /Subtype /Image /Width ${cv.width} /Height ${cv.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>\nstream\n`); add(jpg); add("\nendstream"); });
  });
  const total = 4 + qtd * 3;
  const xref = tam;
  add(`xref\n0 ${total}\n0000000000 65535 f \n`);
  for (let i = 1; i < total; i++) add(`${String(offsets[i]).padStart(10, "0")} 00000 n \n`);
  add(`trailer\n<< /Size ${total} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${xref}\n%%EOF`);
  return new Blob(partes as BlobPart[], { type: "application/pdf" });
}

export function baixar(blob: Blob, nome: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = nome.replace(/[\\/:*?"<>|]+/g, "-");
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/** Código curto de autenticidade (ex.: BRV-7K2Q-9MX4). */
export function gerarCodigo(): string {
  const al = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bloco = () => Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => al[b % al.length]).join("");
  return `BRV-${bloco()}-${bloco()}`;
}

export function dataPorExtenso(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return new Date(y!, m! - 1, d!).toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" });
}

export type { CertTemplate };

/** Prepara a logo do modelo para o desenho (ou null quando não deve aparecer). */
export async function logoParaDesenho(logo: CertLogo | undefined, incluir: boolean) {
  if (!logo || !incluir) return null;
  const img = await carregarImagem(logo.img);
  return img ? { img, x: logo.x, y: logo.y, largura: logo.largura } : null;
}
