import { test } from "node:test";
import assert from "node:assert/strict";
import { diasParadoNoFunil, leadsParados, marcoParado } from "../src/lib/domain.ts";
import type { CompanyData } from "../src/lib/types.ts";

const hoje = new Date("2026-12-05T12:00:00Z");
const ha = (dias: number) => new Date(hoje.getTime() - dias * 86_400_000).toISOString();

test("dias parados e marco atingido", () => {
  assert.equal(diasParadoNoFunil({ atualizadoEm: ha(12) }, hoje), 12);
  assert.equal(marcoParado(4), null);
  assert.equal(marcoParado(5), 5);
  assert.equal(marcoParado(12), 10);
  assert.equal(marcoParado(29), 15);
  assert.equal(marcoParado(45), 30);
});

test("leads parados ignora concluídos, perdidos, arquivados e ordena pelos dias", () => {
  const op = (id: string, clientId: string, stageId: string, dias: number, arquivada = false) => ({ id, companyId: "c", clientId, stageId, serviceIds: [], valor: 0, criadoEm: ha(dias), atualizadoEm: ha(dias), versao: 1, arquivada });
  const cli = (id: string, arquivado = false) => ({ id, companyId: "c", nome: id, etiquetas: [], identidades: [], notas: "", consentimentoMarketing: false, criadoEm: null, atualizadoEm: ha(0), arquivado });
  const d = {
    stages: [{ id: "s1", tipo: "aberta" }, { id: "s2", tipo: "concluido" }, { id: "s3", tipo: "perda" }],
    clients: [cli("a"), cli("b"), cli("x", true)],
    opportunities: [op("o1", "a", "s1", 6), op("o2", "b", "s1", 31), op("o3", "a", "s2", 40), op("o4", "a", "s3", 40), op("o5", "x", "s1", 40), op("o6", "a", "s1", 40, true), op("o7", "b", "s1", 2)],
  } as unknown as CompanyData;
  const r = leadsParados(d, hoje);
  assert.deepEqual(r.map((x) => [x.op.id, x.marco]), [["o2", 30], ["o1", 5]]);
});
