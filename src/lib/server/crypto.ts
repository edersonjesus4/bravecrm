import "server-only";
import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";

/** Segredos em repouso: AES-256-GCM (confidencialidade + integridade). Chave só no servidor. */
export interface Encrypted { cipher: string; iv: string; tag: string }

function key(): Buffer {
  const k = Buffer.from((process.env.ENCRYPTION_KEY ?? "").trim(), "base64");
  if (k.length !== 32) throw new Error("ENCRYPTION_KEY ausente ou inválida no servidor.");
  return k;
}

export function encrypt(plain: string): Encrypted {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv);
  const out = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return { cipher: out.toString("base64"), iv: iv.toString("base64"), tag: c.getAuthTag().toString("base64") };
}

export function decrypt(v: Encrypted): string {
  const d = createDecipheriv("aes-256-gcm", key(), Buffer.from(v.iv, "base64"));
  d.setAuthTag(Buffer.from(v.tag, "base64"));
  return Buffer.concat([d.update(Buffer.from(v.cipher, "base64")), d.final()]).toString("utf8");
}

/** Token de verificação do webhook por empresa (determinístico, não precisa ser guardado). */
export function webhookVerifyToken(companyId: string): string {
  return "brave_" + createHmac("sha256", key()).update("webhook:" + companyId).digest("hex").slice(0, 32);
}
