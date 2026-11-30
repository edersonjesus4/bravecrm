import "server-only";

const BASE = "https://generativelanguage.googleapis.com/v1beta";
export interface GeminiModel { id: string; nome: string; conversa: boolean }

export async function listGeminiModels(apiKey: string): Promise<GeminiModel[]> {
  if (!apiKey) throw new Error("Cadastre sua chave Gemini para consultar os modelos.");
  const models: GeminiModel[] = [];
  const visited = new Set<string>();
  let page = "";
  do {
    const response = await fetch(`${BASE}/models?pageSize=1000${page ? `&pageToken=${encodeURIComponent(page)}` : ""}`, { headers: { "x-goog-api-key": apiKey }, cache: "no-store", signal: AbortSignal.timeout(12_000) });
    if (!response.ok) throw new Error(response.status === 429 ? "A conta Gemini atingiu o limite de consultas. Tente novamente em instantes." : "A chave Gemini foi recusada ou está sem acesso ao catálogo. Confira as restrições no Google AI Studio.");
    const data = await response.json();
    for (const model of data.models ?? []) models.push({ id: String(model.name).replace(/^models\//, ""), nome: model.displayName || model.name, conversa: (model.supportedGenerationMethods ?? []).includes("generateContent") });
    page = data.nextPageToken ?? "";
    if (visited.has(page)) throw new Error("O catálogo Gemini retornou uma página repetida. Tente atualizar a lista.");
    if (page) visited.add(page);
  } while (page);
  return models;
}

export async function geminiGenerate(apiKey: string, model: string, system: string, messages: { role: string; content: string }[], attachments: { mimeType: string; data: string }[] = []) {
  if (!/^[a-zA-Z0-9._-]+$/.test(model)) throw new Error("Selecione um modelo Gemini válido.");
  const response = await fetch(`${BASE}/models/${model}:generateContent`, {
    method: "POST", headers: { "x-goog-api-key": apiKey, "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: messages.map((message, index) => ({ role: message.role === "assistant" ? "model" : "user", parts: [{ text: message.content }, ...(index === messages.length - 1 ? attachments.map((file) => ({ inlineData: file })) : [])] })),
      generationConfig: { temperature: 0.25, maxOutputTokens: 2048, responseMimeType: "application/json", ...(/gemini-2\.5-flash/.test(model) ? { thinkingConfig: { thinkingBudget: 0 } } : {}) },
    }), signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(response.status === 429 ? "A conta Gemini atingiu o limite de uso. A equipe pode continuar o atendimento." : "O Gemini não respondeu. Confira a chave, o modelo e os limites da conta nas configurações.");
  const data = await response.json();
  return (data.candidates?.[0]?.content?.parts ?? []).filter((part: { thought?: boolean }) => !part.thought).map((part: { text?: string }) => part.text ?? "").join("");
}
