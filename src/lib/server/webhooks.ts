import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

/** Comparação em tempo constante para strings de qualquer tamanho. */
export function safeEqual(a: string, b: string): boolean {
  const ha = createHmac("sha256", "cmp").update(a).digest();
  const hb = createHmac("sha256", "cmp").update(b).digest();
  return timingSafeEqual(ha, hb);
}

/** Meta (WhatsApp Cloud API, Instagram, Messenger): X-Hub-Signature-256 = sha256=HMAC(app_secret, corpo cru). */
export function verifyMetaSignature(raw: string, header: string | null, secret: string | undefined): boolean {
  if (!secret) return false; // sem segredo configurado, recusamos — nunca aceitar sem verificação.
  if (!header?.startsWith("sha256=")) return false;
  const expected = createHmac("sha256", secret).update(raw, "utf8").digest("hex");
  return safeEqual(header.slice(7), expected);
}

/** TikTok: assinatura "t=<ts>,s=<hmac>" sobre "<ts>.<corpo>". Rejeita eventos com mais de 5 min. */
export function verifyTikTokSignature(raw: string, header: string | null, secret: string | undefined, now = Date.now()): boolean {
  if (!secret || !header) return false;
  const parts = Object.fromEntries(header.split(",").map((p) => p.split("=") as [string, string]));
  const ts = Number(parts.t);
  if (!ts || Math.abs(now / 1000 - ts) > 300) return false;
  const expected = createHmac("sha256", secret).update(`${ts}.${raw}`).digest("hex");
  return safeEqual(parts.s ?? "", expected);
}

/**
 * Deduplicação de eventos repetidos. Em produção a garantia final é a restrição
 * UNIQUE (company_id, canal, external_id) na tabela messages; este cache evita trabalho repetido.
 */
const seen = new Map<string, number>();
export function alreadyProcessed(key: string, ttlMs = 10 * 60_000): boolean {
  const now = Date.now();
  for (const [k, t] of seen) if (now - t > ttlMs) seen.delete(k);
  if (seen.has(key)) return true;
  seen.set(key, now);
  return false;
}
