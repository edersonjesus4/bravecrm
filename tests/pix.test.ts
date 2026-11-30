import { test } from "node:test";
import assert from "node:assert/strict";
import { chaveValida, crc16, normalizarChave, pixCopiaECola } from "../src/lib/pix.ts";

test("CRC16 do BR Code (CCITT-FALSE) bate com o valor de referência", () => {
  // Vetor clássico do CRC-16/CCITT-FALSE: "123456789" → 29B1
  assert.equal(crc16("123456789"), "29B1");
});

test("código Pix com valor tem os campos obrigatórios e CRC válido", () => {
  const c = pixCopiaECola({ chave: "fulano@exemplo.com", nome: "Estúdio Aurora Ação", cidade: "Porto Alegre" }, 50, "AG123");
  assert.match(c, /^000201/);
  assert.match(c, /br\.gov\.bcb\.pix/);
  assert.match(c, /540550\.00/);
  assert.match(c, /5802BR/);
  assert.match(c, /ESTUDIO AURORA ACAO/);
  assert.equal(c.slice(-4), crc16(c.slice(0, -4)));
});

test("chave: celular vira +55, e-mail e aleatória válidos", () => {
  assert.equal(normalizarChave("(51) 98904-8634"), "+5551989048634");
  assert.ok(chaveValida("(51) 98904-8634"));
  assert.ok(chaveValida("a@b.com"));
  assert.ok(chaveValida("123e4567-e89b-12d3-a456-426614174000"));
  assert.ok(!chaveValida("abc"));
});
