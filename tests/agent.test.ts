import { test } from "node:test";
import assert from "node:assert/strict";
import { knowledgeContext, replyDelay } from "../src/lib/knowledge.ts";
import { guardReply, prepareHistory, suggestReply, type SuggestInput } from "../src/lib/server/nvidia.ts";

test("documentos longos recuperam informação depois do antigo limite e ignoram rascunhos", () => {
  const result = knowledgeContext([
    { pergunta: "Manual", resposta: "Introdução. ".repeat(600) + "Parcelamento especial em doze vezes.", aprovado: true },
    { pergunta: "Parcelamento", resposta: "Condição descartada", aprovado: false },
  ], "parcelamento doze");
  assert.match(result[0].resposta, /doze vezes/);
  assert.equal(result.some((item) => item.resposta.includes("descartada")), false);
});

test("espera curta aceita dados antigos e mantém agrupamento", () => {
  assert.equal(replyDelay(20), 5);
  assert.equal(replyDelay(undefined), 3);
  assert.equal(replyDelay(0), 1);
});

test("confirmações sem execução viram encaminhamento real", () => {
  assert.equal(guardReply({ resposta: "Pronto, seu atendimento está agendado!", transferir: false }).transferir, true);
  assert.equal(guardReply({ resposta: "Vou encaminhar para a equipe.", transferir: false }).transferir, true);
});

const input: SuggestInput = { empresa: "Teste", canal: "whatsapp", comportamento: {}, conhecimento: [{ pergunta: "Preço", resposta: "O serviço custa R$ 90." }], mensagens: [{ autor: "cliente", texto: "Qual o preço?" }] };

test("pedido de humano é atendido sem esperar o modelo", async () => {
  const reply = await suggestReply({ ...input, mensagens: [{ autor: "cliente", texto: "Quero falar com uma pessoa" }] }, { apiKey: "test" });
  assert.equal(reply.transferir, true);
  assert.match(reply.motivo!, /solicitou/);
});

test("mesmo fluxo do provedor gera resposta fundamentada e rejeita saída inválida", async () => {
  const original = globalThis.fetch;
  let prompt = "";
  try {
    globalThis.fetch = async (_url, init) => {
      prompt = JSON.parse(String(init?.body)).messages[0].content;
      assert.equal(JSON.parse(String(init?.body)).response_format.type, "json_object");
      return Response.json({ choices: [{ message: { content: JSON.stringify({ resposta: "O serviço custa R$ 90. Qual serviço você procura?", transferir: false }) } }] });
    };
    const reply = await suggestReply(input, { apiKey: "test" });
    assert.match(reply.resposta, /R\$ 90/);
    assert.match(prompt, /Não anuncie espontaneamente/);
    assert.match(prompt, /R\$ 90/);
    globalThis.fetch = async () => Response.json({ choices: [{ message: { content: "Resposta sem estrutura" } }] });
    await assert.rejects(suggestReply(input, { apiKey: "test" }), /revisão humana/);
  } finally { globalThis.fetch = original; }
});

test("histórico agrupa mensagens picadas e mantém perguntas antes dos avisos internos", () => {
  const history = prepareHistory([{ autor: "humano", texto: "Contexto antigo" }, { autor: "cliente", texto: "Oi" }, { autor: "cliente", texto: "Quero saber os valores" }, ...Array.from({ length: 20 }, () => ({ autor: "sistema" as const, texto: "Aviso interno" }))]);
  assert.equal(history.length, 1);
  assert.equal(history[0]!.role, "user");
  assert.match(history[0]!.content, /Quero saber os valores/);
  assert.equal(history[0]!.content.includes("Aviso interno"), false);
});
