"use client";
import { useCallback, useEffect, useState } from "react";
import { useStore } from "@/lib/store";
import { Field } from "@/components/ui";
import { I } from "@/components/icons";

type Provider = "nvidia" | "gemini";
interface Model { id: string; nome: string; conversa: boolean }

export function AiProvider() {
  const s = useStore();
  const d = s.data!;
  const can = s.can("ia");
  const active: Provider = d.aiModel.startsWith("gemini:") ? "gemini" : "nvidia";
  const [provider, setProvider] = useState<Provider>(active);
  const [models, setModels] = useState<Model[]>([]);
  const [model, setModel] = useState(d.aiModel.replace(/^gemini:/, ""));
  const [secrets, setSecrets] = useState<Record<string, { last4: string }>>({});
  const [key, setKey] = useState("");
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [reload, setReload] = useState(0);
  const name = provider === "gemini" ? "Google Gemini" : "NVIDIA";
  const saved = secrets[`${provider}_api_key`];

  const loadStatus = useCallback(async () => {
    if (!s.remote || !can) return;
    const response = await fetch(`/api/canais?companyId=${d.company.id}`, { cache: "no-store" });
    const result = await response.json(); setSecrets(result.segredos ?? {});
  }, [s.remote, can, d.company.id]);
  useEffect(() => { void loadStatus().catch(() => setMessage("Não foi possível consultar as chaves salvas.")); }, [loadStatus, reload]);
  useEffect(() => {
    if (!s.remote) return;
    const controller = new AbortController();
    setModels([]);
    fetch(`/api/ia/modelos?companyId=${d.company.id}&provedor=${provider}`, { signal: controller.signal, cache: "no-store" })
      .then(async (response) => { const result = await response.json(); if (!response.ok) throw new Error(result.error); return result.modelos as Model[]; })
      .then((list) => {
        setModels(list);
        const current = d.aiModel.replace(/^gemini:/, "");
        setModel(list.some((item) => item.id === current) && active === provider ? current : list.find((item) => item.conversa && /flash|lightning/.test(item.id))?.id ?? list.find((item) => item.conversa)?.id ?? "");
      }).catch((error) => { if (error.name !== "AbortError") setMessage(error.message); });
    return () => controller.abort();
  }, [provider, d.company.id, d.aiModel, active, s.remote, reload]);

  function activate(selected = model) {
    if (!selected) return;
    const id = provider === "gemini" ? `gemini:${selected}` : selected;
    s.mutate("ia", "Provedor e modelo de IA", `${name} · ${selected}`, (company) => { company.aiModel = id; });
  }

  async function saveKey(remove = false) {
    setBusy(true); setMessage(remove ? "Removendo chave…" : "Validando chave e consultando modelos…");
    try {
      const response = await fetch("/api/ia/chave", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ companyId: d.company.id, apiKey: remove ? null : key.trim(), provedor: provider }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Não foi possível salvar a chave.");
      setKey("");
      if (result.modelo) { setModel(result.modelo); activate(result.modelo); }
      setReload((value) => value + 1);
      setMessage(remove ? "Chave removida." : "Chave salva com segurança. Os modelos disponíveis foram carregados.");
    } catch (error) { setMessage((error as Error).message); }
    finally { setBusy(false); }
  }

  async function test() {
    setBusy(true); setMessage("Testando o modelo selecionado…");
    try {
      const response = await fetch("/api/ia/testar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ companyId: d.company.id, modelo: model, provedor: provider }) });
      const result = await response.json();
      setMessage(result.mensagem || result.error || "Teste concluído.");
    } catch { setMessage("Falha de conexão ao testar o modelo."); }
    finally { setBusy(false); }
  }

  return <div className="stack">
    <h2>Provedor de IA</h2>
    <p className="small muted">Atendimento em uso · <b>{active === "gemini" ? "Google Gemini" : "NVIDIA"}</b> · {d.aiModel.replace(/^gemini:/, "")}</p>
    <Field label="Provedor"><select className="input" value={provider} disabled={!can || busy} onChange={(event) => { setProvider(event.target.value as Provider); setKey(""); setMessage(""); }}><option value="nvidia">NVIDIA</option><option value="gemini">Google Gemini</option></select></Field>
    <p className="small">{saved ? `Chave salva · final ${saved.last4}` : `Cadastre sua chave ${name}.`}</p>
    <Field label={`API key · ${name}`} hint={provider === "gemini" ? "Crie sua chave no Google AI Studio, em API keys." : "Crie sua chave em build.nvidia.com → API Keys."}>
      <div className="row"><input className="input" type={visible ? "text" : "password"} value={key} autoComplete="off" disabled={!can || !s.remote || busy} onChange={(event) => setKey(event.target.value.trim())} placeholder={saved ? "Cole uma nova chave para substituir" : "Cole a API key"} style={{ flex: 1, minWidth: 0 }} /><button type="button" className="icon-btn" onClick={() => setVisible(!visible)} aria-label={visible ? "Ocultar chave" : "Mostrar chave"}>{visible ? <I.eyeOff size={18} /> : <I.eye size={18} />}</button></div>
    </Field>
    <div className="row wrap"><button className="btn btn-primary" disabled={!can || !s.remote || key.length < 20 || busy} onClick={() => saveKey()}>Testar e salvar chave</button>{saved && can && <button className="btn btn-ghost" disabled={busy} onClick={() => confirm(`Remover a chave ${name}?`) && saveKey(true)}>Remover chave</button>}</div>
    <Field label="Modelo" hint="Catálogo consultado na sua conta. Modelos sem geração de conteúdo aparecem desativados."><select className="input" value={model} disabled={!can || busy || !models.length} onChange={(event) => setModel(event.target.value)}><option value="">Selecione um modelo</option>{models.map((item) => <option key={item.id} value={item.id} disabled={!item.conversa}>{item.nome} · {item.id}{item.conversa ? "" : " · sem atendimento por texto"}</option>)}</select></Field>
    <div className="row wrap"><button className="btn btn-primary" disabled={!can || busy || !model || !models.some((item) => item.id === model && item.conversa)} onClick={() => { activate(); setMessage("Provedor e modelo selecionados para o atendimento."); }}>Usar no atendimento</button><button className="btn btn-ghost" disabled={busy || !model} onClick={test}>Testar modelo</button><button className="btn btn-ghost" disabled={busy} onClick={() => setReload((value) => value + 1)}>Atualizar modelos</button></div>
    {message && <p className="small" role="status">{message}</p>}
    <p className="small muted">As chaves ficam cifradas no servidor e são independentes para cada empresa.</p>
  </div>;
}
