import { test } from "node:test";
import assert from "node:assert/strict";
import { chatPhone, conversationClient } from "../src/lib/chat.ts";
import { listGeminiModels, geminiGenerate } from "../src/lib/server/gemini.ts";
import { suggestReply } from "../src/lib/server/nvidia.ts";
import type { Client, Conversation } from "../src/lib/types.ts";

test("contato é reconhecido com ou sem o nono dígito e mantém vínculo explícito", () => {
  assert.equal(chatPhone("(55) 98127-9074"), chatPhone("555581279074"));
  const clients = [{ id: "client", nome: "Nome do cadastro", whatsapp: "5555981279074", identidades: [] }] as unknown as Client[];
  const conversation = { canal: "whatsapp", identificador: "555581279074" } as Conversation;
  assert.equal(conversationClient(clients, conversation)?.nome, "Nome do cadastro");
  assert.equal(conversationClient([...clients, { ...clients[0]!, id: "other" }], conversation), undefined);
  assert.equal(conversationClient(clients, { ...conversation, clientId: "client" })?.id, "client");
});

test("cumprimento inicia atendimento sem esperar um provedor", async () => {
  const result = await suggestReply({ empresa: "Teste", canal: "whatsapp", comportamento: {}, conhecimento: [], mensagens: [{ autor: "cliente", texto: "Oi" }] });
  assert.equal(result.modelo, "acolhimento");
  assert.equal(result.transferir, false);
});

test("Gemini lista todas as páginas e identifica modelos de conversa", async () => {
  const original = globalThis.fetch;
  let calls = 0;
  try {
    globalThis.fetch = async (_url, init) => {
      assert.equal((init!.headers as Record<string, string>)["x-goog-api-key"], "private-test-key");
      calls++;
      return Response.json(calls === 1 ? { models: [{ name: "models/flash-test", supportedGenerationMethods: ["generateContent"] }], nextPageToken: "second" } : { models: [{ name: "models/embedding-test", supportedGenerationMethods: ["embedContent"] }] });
    };
    const models = await listGeminiModels("private-test-key");
    assert.equal(models.length, 2);
    assert.equal(models[0]!.conversa, true);
    assert.equal(models[1]!.conversa, false);
  } finally { globalThis.fetch = original; }
});

test("Gemini usa instruções e histórico sem devolver raciocínio interno", async () => {
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async (_url, init) => {
      const body = JSON.parse(String(init!.body));
      assert.equal(body.systemInstruction.parts[0].text, "Regras");
      assert.equal(body.contents[0].role, "user");
      return Response.json({ candidates: [{ content: { parts: [{ thought: true, text: "interno" }, { text: '{"resposta":"Bom dia","transferir":false}' }] } }] });
    };
    const text = await geminiGenerate("key", "model-test", "Regras", [{ role: "user", content: "Olá" }]);
    assert.equal(text.includes("interno"), false);
    assert.equal(JSON.parse(text).resposta, "Bom dia");
  } finally { globalThis.fetch = original; }
});
