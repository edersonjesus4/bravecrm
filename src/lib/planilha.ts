// Leitura de planilhas no navegador (.xlsx, .xlsm, .csv) — o arquivo não sai do computador.
// .xlsm é o mesmo formato do .xlsx com macros: lemos só os dados da primeira aba (macros nunca são executadas).
import type { ImportRow } from "./store";
import { normalizarTelefone } from "./domain";

export async function lerPlanilha(file: File): Promise<string[][]> {
  if (/\.(csv|txt)$/i.test(file.name)) return lerCsv(await file.text());
  if (!/\.(xlsx|xlsm)$/i.test(file.name)) throw new Error("Use um arquivo .xlsx, .xlsm ou .csv. Arquivos .xls antigos: abra no Excel e salve como .xlsx.");
  const { default: JSZip } = await import("jszip");
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const parser = new DOMParser();
  const xml = async (path: string) => { const f = zip.file(path); return f ? parser.parseFromString(await f.async("text"), "application/xml") : null; };
  const shared: string[] = [];
  const ss = await xml("xl/sharedStrings.xml");
  ss?.querySelectorAll("si").forEach((si) => shared.push([...si.querySelectorAll("t")].map((t) => t.textContent ?? "").join("")));
  // Primeira aba conforme o workbook (nem sempre é sheet1.xml).
  let caminho = "xl/worksheets/sheet1.xml";
  const wb = await xml("xl/workbook.xml");
  const rels = await xml("xl/_rels/workbook.xml.rels");
  const rid = wb?.querySelector("sheet")?.getAttribute("r:id") ?? wb?.querySelector("sheet")?.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id");
  const alvo = rid && rels ? [...rels.querySelectorAll("Relationship")].find((r) => r.getAttribute("Id") === rid)?.getAttribute("Target") : null;
  if (alvo) caminho = alvo.startsWith("/") ? alvo.slice(1) : `xl/${alvo.replace(/^\.\//, "")}`;
  const sheet = await xml(caminho);
  if (!sheet) throw new Error("Não encontrei dados na primeira aba da planilha.");
  const datas = await estilosDeData(xml);
  const linhas: string[][] = [];
  sheet.querySelectorAll("sheetData > row").forEach((row) => {
    const linha: string[] = [];
    row.querySelectorAll("c").forEach((c) => {
      const ref = c.getAttribute("r") ?? "";
      const col = colunaIndice(ref.replace(/\d+/g, ""));
      const t = c.getAttribute("t");
      const v = c.querySelector("v")?.textContent ?? "";
      let valor = v;
      if (t === "s") valor = shared[Number(v)] ?? "";
      else if (t === "inlineStr") valor = [...c.querySelectorAll("is t")].map((x) => x.textContent ?? "").join("");
      else if (t === "b") valor = v === "1" ? "Sim" : "Não";
      else if (v && datas.has(Number(c.getAttribute("s") ?? -1))) valor = serialParaIso(Number(v));
      linha[col >= 0 ? col : linha.length] = valor.trim();
    });
    linhas.push(Array.from(linha, (x) => x ?? ""));
  });
  return linhas.filter((l) => l.some((x) => x));
}

function colunaIndice(letras: string) {
  let n = 0;
  for (const ch of letras.toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

/** Índices de estilo que representam datas (para converter o número serial do Excel). */
async function estilosDeData(xml: (p: string) => Promise<Document | null>): Promise<Set<number>> {
  const st = await xml("xl/styles.xml");
  const out = new Set<number>();
  if (!st) return out;
  const custom = new Map<number, string>();
  st.querySelectorAll("numFmts numFmt").forEach((f) => custom.set(Number(f.getAttribute("numFmtId")), f.getAttribute("formatCode") ?? ""));
  st.querySelectorAll("cellXfs > xf").forEach((xf, i) => {
    const id = Number(xf.getAttribute("numFmtId") ?? 0);
    const code = custom.get(id) ?? "";
    if ((id >= 14 && id <= 22) || (id >= 45 && id <= 47) || /[dy]/i.test(code.replace(/\[[^\]]*\]|"[^"]*"/g, ""))) out.add(i);
  });
  return out;
}

function serialParaIso(n: number) {
  const ms = Math.round((n - 25569) * 86_400_000);
  return new Date(ms).toISOString().slice(0, 10);
}

export function lerCsv(texto: string): string[][] {
  const sep = (texto.split("\n")[0] ?? "").split(";").length > (texto.split("\n")[0] ?? "").split(",").length ? ";" : ",";
  const linhas: string[][] = [];
  let linha: string[] = [], campo = "", aspas = false;
  for (let i = 0; i < texto.length; i++) {
    const ch = texto[i]!;
    if (aspas) {
      if (ch === '"' && texto[i + 1] === '"') { campo += '"'; i++; }
      else if (ch === '"') aspas = false;
      else campo += ch;
    } else if (ch === '"') aspas = true;
    else if (ch === sep) { linha.push(campo.trim()); campo = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && texto[i + 1] === "\n") i++;
      linha.push(campo.trim()); linhas.push(linha); linha = []; campo = "";
    } else campo += ch;
  }
  if (campo || linha.length) { linha.push(campo.trim()); linhas.push(linha); }
  return linhas.filter((l) => l.some((x) => x));
}

export type CampoImport = "nome" | "whatsapp" | "email" | "nascimento" | "ultimoAtendimento" | "notas" | "etiquetas" | "";

const PISTAS: [CampoImport, RegExp][] = [
  ["whatsapp", /whats|celular|telefone|fone|contato|n[uú]mero|phone/i],
  ["email", /e-?mail/i],
  ["nascimento", /nasc|anivers|birth/i],
  ["ultimoAtendimento", /[uú]ltim|atendid|servi[cç]o|visita|data/i],
  ["etiquetas", /etiqueta|tag|categoria|grupo/i],
  ["notas", /obs|nota|coment|anota/i],
  ["nome", /nome|cliente|name/i],
];

/** Sugere qual coluna corresponde a cada campo, pelo cabeçalho. */
export function mapearColunas(cabecalho: string[]): CampoImport[] {
  const usado = new Set<CampoImport>();
  return cabecalho.map((h) => {
    const achado = PISTAS.find(([campo, re]) => !usado.has(campo) && re.test(h));
    if (!achado) return "";
    usado.add(achado[0]);
    return achado[0];
  });
}

/** Datas como 28/11/2024, 2024-11-28 ou 28-11-24 → AAAA-MM-DD. */
export function dataIso(v: string): string | undefined {
  const t = v.trim();
  if (!t) return undefined;
  let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return `${m[1]}-${m[2]!.padStart(2, "0")}-${m[3]!.padStart(2, "0")}`;
  m = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/);
  if (m) { const ano = m[3]!.length === 2 ? `20${m[3]}` : m[3]; return `${ano}-${m[2]!.padStart(2, "0")}-${m[1]!.padStart(2, "0")}`; }
  return undefined;
}

export function linhasParaContatos(linhas: string[][], mapa: CampoImport[], temCabecalho: boolean): ImportRow[] {
  const dados = temCabecalho ? linhas.slice(1) : linhas;
  const out: ImportRow[] = [];
  for (const l of dados) {
    const v = (campo: CampoImport) => { const i = mapa.indexOf(campo); return i >= 0 ? (l[i] ?? "").trim() : ""; };
    const nome = v("nome");
    const tel = v("whatsapp").replace(/\D/g, "");
    if (!nome && !tel) continue;
    const hoje = new Date().toISOString().slice(0, 10);
    const ult = dataIso(v("ultimoAtendimento"));
    out.push({
      nome: nome || `Contato ${tel.slice(-4)}`,
      whatsapp: tel.length >= 10 ? normalizarTelefone(tel) : undefined,
      email: /.+@.+\..+/.test(v("email")) ? v("email").toLowerCase() : undefined,
      nascimento: dataIso(v("nascimento")),
      ultimoAtendimento: ult && ult <= hoje ? ult : undefined,
      notas: v("notas") || undefined,
      etiquetas: v("etiquetas") ? v("etiquetas").split(/[,;|]/).map((x) => x.trim()).filter(Boolean).slice(0, 10) : undefined,
    });
  }
  return out;
}
