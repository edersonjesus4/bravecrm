// Pix “copia e cola” (BR Code estático, padrão EMV do Banco Central) — gerado sem serviços externos.
// Observação: o Pix estático não avisa o sistema quando é pago; a equipe confirma o recebimento no Brave.

export interface PixRecebedor { chave: string; nome: string; cidade: string }

const campo = (id: string, valor: string) => `${id}${String(valor.length).padStart(2, "0")}${valor}`;

/** Remove acentos e caracteres fora do padrão (nome até 25, cidade até 15). */
function limpar(t: string, max: number) {
  return t.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9 .\-]/g, "").trim().toUpperCase().slice(0, max);
}

/** Normaliza a chave: telefone vira +55…, CPF/CNPJ só dígitos, e-mail minúsculo, aleatória como está. */
export function normalizarChave(chave: string): string {
  const c = chave.trim();
  if (/@/.test(c)) return c.toLowerCase();
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(c)) return c.toLowerCase();
  const dig = c.replace(/\D/g, "");
  if (c.startsWith("+")) return `+${dig}`;
  if (dig.length === 11 && /^\(?\d{2}\)?\s?9/.test(c)) return `+55${dig}`; // celular com DDD
  if (dig.length === 13 && dig.startsWith("55")) return `+${dig}`;
  return dig || c;
}

export function crc16(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let b = 0; b < 8; b++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

/** Código “copia e cola”. valor em reais (opcional); identificador até 25 letras/números. */
export function pixCopiaECola(r: PixRecebedor, valor?: number, identificador?: string, descricao?: string): string {
  const chave = normalizarChave(r.chave);
  const desc = descricao ? limpar(descricao, 40) : "";
  const conta = campo("00", "br.gov.bcb.pix") + campo("01", chave) + (desc && chave.length < 60 ? campo("02", desc) : "");
  const txid = (identificador ?? "").replace(/[^A-Za-z0-9]/g, "").slice(0, 25) || "***";
  let p = campo("00", "01") + campo("26", conta) + campo("52", "0000") + campo("53", "986");
  if (valor && valor > 0) p += campo("54", valor.toFixed(2));
  p += campo("58", "BR") + campo("59", limpar(r.nome, 25) || "RECEBEDOR") + campo("60", limpar(r.cidade, 15) || "BRASIL") + campo("62", campo("05", txid));
  p += "6304";
  return p + crc16(p);
}

export function chaveValida(chave: string): boolean {
  const c = normalizarChave(chave);
  return /^\+55\d{10,11}$/.test(c) || /^\d{11}$/.test(c) || /^\d{14}$/.test(c) || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c) || /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(c);
}
