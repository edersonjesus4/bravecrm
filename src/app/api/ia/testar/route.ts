import { UUID_RE } from "@/lib/chat";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getSecrets, userRole } from "@/lib/server/db";
import { requireUser, supabaseConfigured } from "@/lib/server/guard";
import { SECRET } from "@/lib/server/channels";
import { testConnection } from "@/lib/server/nvidia";
import { geminiGenerate } from "@/lib/server/gemini";

export const maxDuration = 60;

export async function POST(req: Request) {
  const auth = await requireUser();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const b = z.object({ modelo: z.string().max(120).optional(), companyId: z.string().regex(UUID_RE).optional(), provedor: z.enum(["nvidia", "gemini"]).default("nvidia") }).safeParse(await req.json().catch(() => ({})));
  if (!b.success) return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
  let apiKey: string | undefined;
  if (supabaseConfigured() && b.data.companyId) {
    if (!(await userRole(b.data.companyId))) return NextResponse.json({ error: "Acesso indisponível." }, { status: 403 });
    apiKey = (await getSecrets(b.data.companyId).catch(() => ({} as Record<string, string>)))[b.data.provedor === "gemini" ? "gemini_api_key" : SECRET.nvidia];
  }
  if (b.data.provedor === "gemini") {
    try {
      const key = apiKey || process.env.GEMINI_API_KEY;
      if (!key || !b.data.modelo) throw new Error("Salve sua chave e selecione um modelo Gemini.");
      const start = Date.now();
      await geminiGenerate(key, b.data.modelo, 'Responda apenas JSON {"ok":true}.', [{ role: "user", content: "Teste de conexão" }]);
      return NextResponse.json({ ok: true, modelo: b.data.modelo, mensagem: `Gemini conectado · ${Date.now() - start} ms.` });
    } catch (error) { return NextResponse.json({ ok: false, mensagem: (error as Error).message }, { status: 400 }); }
  }
  return NextResponse.json(await testConnection({ apiKey, model: b.data.modelo }));
}
