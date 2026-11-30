import { test } from "node:test";
import assert from "node:assert/strict";
import {
  calcularIndicadores, conflitos, congelarItens, dentroDoExpediente, diasSemAtendimento, idade, moverParaDia,
  normalizarTelefone, pode, possiveisDuplicados, preencherModelo, telefoneValido,
} from "../src/lib/domain.ts";
import { criarEmpresaDemo, criarEmpresaVizinha } from "../src/lib/demo/seed.ts";

test("idade calculada a partir da data de nascimento", () => {
  assert.equal(idade("2000-06-15", new Date(2026, 5, 14)), 25);
  assert.equal(idade("2000-06-15", new Date(2026, 5, 15)), 26);
  assert.equal(idade(undefined), null);
  assert.equal(idade("lixo"), null);
});

test("telefone normalizado com DDI 55 e validação de DDD", () => {
  assert.equal(normalizarTelefone("(11) 98888-7777"), "5511988887777");
  assert.equal(normalizarTelefone("+55 11 98888-7777"), "5511988887777");
  assert.ok(telefoneValido("11 98888-7777"));
  assert.ok(!telefoneValido("98888-7777"));
});

test("duplicidade por telefone ou identificador do canal", () => {
  const d = criarEmpresaDemo();
  assert.equal(possiveisDuplicados(d.clients, { whatsapp: "(11) 98765-1234" })[0]?.nome, "Júlia Martins");
  assert.equal(possiveisDuplicados(d.clients, { identificador: "@lara.brave" })[0]?.nome, "Lara Costa");
  assert.equal(possiveisDuplicados(d.clients, { whatsapp: "(11) 98765-1234", ignorarId: "cl_1" }).length, 0);
});

test("itens congelam preço e duração; conflito de agenda detectado", () => {
  const d = criarEmpresaDemo();
  const itens = congelarItens(d.services, ["sv_make", "sv_unhas"]);
  assert.equal(itens.reduce((t, i) => t + i.duracaoMin, 0), 110);
  d.services.find((s) => s.id === "sv_make")!.preco = 999; // mudança posterior não afeta
  assert.equal(itens[0]!.preco, 220);
  const ag = d.appointments.find((a) => a.id === "ag_1")!; // hoje 9h, 40 min
  const choque = conflitos(d.appointments, { inicio: new Date(new Date(ag.inicio).getTime() + 20 * 60_000).toISOString(), itens, responsavelId: ag.responsavelId });
  assert.ok(choque.some((a) => a.id === "ag_1"));
  const livre = conflitos(d.appointments, { inicio: new Date(new Date(ag.inicio).getTime() + 40 * 60_000).toISOString(), itens: congelarItens(d.services, ["sv_furo"]), responsavelId: ag.responsavelId });
  assert.ok(!livre.some((a) => a.id === "ag_1"));
});

test("mover para outro dia preserva o horário", () => {
  const ini = new Date(2026, 10, 10, 14, 30).toISOString();
  const novo = new Date(moverParaDia(ini, new Date(2026, 10, 12)));
  assert.equal(novo.getDate(), 12);
  assert.equal(novo.getHours(), 14);
  assert.equal(novo.getMinutes(), 30);
});

test("expediente: domingo fechado, sábado até 15h", () => {
  const d = criarEmpresaDemo();
  const itens = congelarItens(d.services, ["sv_make"]);
  const domingo = new Date(2026, 10, 29, 10); // 29/11/2026 é domingo
  assert.equal(domingo.getDay(), 0);
  assert.ok(!dentroDoExpediente(d.availability, { inicio: domingo.toISOString(), itens }));
  assert.ok(!dentroDoExpediente(d.availability, { inicio: new Date(2026, 10, 28, 14, 30).toISOString(), itens }));
  assert.ok(dentroDoExpediente(d.availability, { inicio: new Date(2026, 10, 28, 10).toISOString(), itens }));
});

test("permissões por cargo", () => {
  assert.ok(!pode("Somente leitura", "editar"));
  assert.ok(pode("Somente leitura", "perfil"));
  assert.ok(pode("Atendente", "editar"));
  assert.ok(!pode("Atendente", "servicos"));
  assert.ok(pode("Gerente", "servicos"));
  assert.ok(!pode("Gerente", "excluir_definitivo"));
  assert.ok(pode("Dono", "excluir_definitivo"));
  assert.ok(!pode(undefined, "editar"));
});

test("indicadores: conversão = ganhos ÷ (ganhos + perdas); sem dados = null", () => {
  const d = criarEmpresaDemo();
  const k = calcularIndicadores(d, "30d");
  assert.equal(k.funil.ganhos + k.funil.perdas > 0, true);
  assert.equal(k.funil.conversao, k.funil.ganhos / (k.funil.ganhos + k.funil.perdas));
  assert.equal(k.carteira.total, d.clients.length);
  const vazio = calcularIndicadores(criarEmpresaVizinha(), "30d");
  assert.equal(vazio.funil.conversao, null);
  assert.equal(vazio.carteira.total, 0);
});

test("dias sem atendimento e registro sem data", () => {
  const d = criarEmpresaDemo();
  const helena = d.clients.find((c) => c.nome === "Helena Prado")!;
  assert.equal(helena.criadoEm, null); // data de cadastro desconhecida preservada
  assert.ok((diasSemAtendimento(helena) ?? 0) >= 90);
  assert.equal(diasSemAtendimento({ ...helena, ultimoAtendimento: null }), null);
});

test("isolamento: empresa vizinha não contém dados da demo", () => {
  const b = criarEmpresaVizinha();
  assert.equal(b.clients.length, 0);
  assert.ok(b.stages.every((s) => s.companyId === "emp_norte"));
  assert.deepEqual(b.stages.map((s) => s.nome), ["Novo lead", "Contato feito", "Orçamento"]);
});

test("modelo de mensagem preenche campos", () => {
  assert.equal(preencherModelo("Olá, {nome}! {empresa}", { nome: "Ana", empresa: "Aurora" }), "Olá, Ana! Aurora");
});
