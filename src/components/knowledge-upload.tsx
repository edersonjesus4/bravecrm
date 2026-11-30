"use client";
import { useState } from "react";
import { sb } from "@/lib/supabase-browser";
import type { KnowledgeItem } from "@/lib/types";

export function KnowledgeUpload({ companyId, onImport }: { companyId: string; onImport: (item: Partial<KnowledgeItem>) => void }) {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  return <div className="card stack" style={{ padding: 16 }}>
    <label className="stack" style={{ gap: 8 }}>
      <b>Enviar material para a base</b>
      <span className="small muted">PDF, Word, texto, fotos e imagens. Até 20 MB por arquivo. Outros formatos podem ser anexados com uma descrição do conteúdo.</span>
      <input type="file" disabled={busy} onChange={async (event) => {
        const file = event.target.files?.[0];
        if (!file) return;
        event.target.value = "";
        if (file.size > 20 * 1024 * 1024) { setStatus("O limite é de 20 MB por arquivo."); return; }
        setBusy(true); setStatus("Enviando arquivo e lendo o conteúdo…");
        const path = `${companyId}/${crypto.randomUUID()}/${file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
        try {
          const { error } = await sb().storage.from("crm-knowledge").upload(path, file, { contentType: file.type || "application/octet-stream", upsert: false });
          if (error) throw new Error("Falha ao guardar o arquivo. Confira sua conexão e tente novamente.");
          const item: Partial<KnowledgeItem> = { categoria: "Instruções", pergunta: file.name.slice(0, 500), resposta: "", aprovado: false, arquivo: { nome: file.name, caminho: path, tipo: file.type, tamanho: file.size } };
          try {
            const response = await fetch("/api/ia/arquivos", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ companyId, caminho: path, nome: file.name, tipo: file.type }) });
            const result = await response.json();
            item.resposta = result.texto ?? "";
            setStatus(result.error ?? result.aviso);
          } catch { setStatus("Arquivo guardado. A leitura falhou. Preencha o conteúdo manualmente."); }
          onImport(item);
        } catch (error) { setStatus((error as Error).message); }
        finally { setBusy(false); }
      }} />
    </label>
    {status && <p className="small" role="status">{status}</p>}
  </div>;
}
