import { NextResponse } from "next/server";
import { requireUser } from "@/lib/server/guard";
import { getSecrets, userRole } from "@/lib/server/db";
import { listGeminiModels } from "@/lib/server/gemini";

export async function GET(req: Request) {
  const auth = await requireUser();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const url = new URL(req.url);
  const company = url.searchParams.get("companyId") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(company) || !(await userRole(company))) return NextResponse.json({ error: "Acesso indisponível." }, { status: 403 });
  try {
    const secrets = await getSecrets(company);
    if (url.searchParams.get("provedor") === "gemini") return NextResponse.json({ modelos: await listGeminiModels(secrets.gemini_api_key || process.env.GEMINI_API_KEY || "") });
    const response = await fetch("https://integrate.api.nvidia.com/v1/models", { headers: { Authorization: `Bearer ${secrets.nvidia_api_key || process.env.NVIDIA_API_KEY || ""}` }, signal: AbortSignal.timeout(12_000) });
    if (!response.ok) throw new Error("Não foi possível consultar o catálogo NVIDIA.");
    return NextResponse.json({ modelos: ((await response.json()).data ?? []).map((model: { id: string }) => ({ id: model.id, nome: model.id, conversa: !/embed|rerank|guard|safety|asr|tts|parse/i.test(model.id) })) });
  } catch (error) { return NextResponse.json({ error: (error as Error).message }, { status: 400 }); }
}
