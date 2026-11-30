import { test } from "node:test";
import assert from "node:assert/strict";
import { agendarRetornos } from "../src/lib/domain.ts";
import { criarEmpresaDemo } from "../src/lib/demo/seed.ts";

test("cria um retorno por serviço, no prazo de cada serviço", () => {
  const d = criarEmpresaDemo();
  const cli = d.clients[0]!;
  d.followUps = [];
  const base = new Date(Date.now() - 86_400_000).toISOString();
  const n = agendarRetornos(d, cli.id, [{ serviceId: "sv_unhas", nome: "Unhas" }, { serviceId: "sv_make", nome: "Maquiagem" }], base, "usr_ana");
  assert.equal(n, 2);
  const unhas = d.followUps.find((f) => f.titulo.includes("Unhas"))!;
  assert.match(unhas.titulo, /Retorno de 21 dias/);
  const dias = Math.round((new Date(unhas.prazo).getTime() - new Date(base).getTime()) / 86_400_000);
  assert.ok(dias >= 20 && dias <= 22, `prazo em ${dias} dias`);
});

test("não duplica retorno pendente do mesmo serviço", () => {
  const d = criarEmpresaDemo();
  const cli = d.clients[0]!;
  d.followUps = [];
  agendarRetornos(d, cli.id, [{ serviceId: "sv_unhas", nome: "Unhas" }], null);
  assert.equal(agendarRetornos(d, cli.id, [{ serviceId: "sv_unhas", nome: "Unhas" }], null), 0);
  assert.equal(d.followUps.length, 1);
});

test("serviço sem prazo próprio usa o retorno padrão da empresa", () => {
  const d = criarEmpresaDemo();
  d.followUps = [];
  d.retornoPadraoDias = 45;
  agendarRetornos(d, d.clients[0]!.id, [{ nome: "atendimento" }], null);
  assert.match(d.followUps[0]!.titulo, /Retorno de 45 dias após atendimento/);
});
