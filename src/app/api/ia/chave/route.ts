import { UUID_RE } from "@/lib/chat";
// Chave da NVIDIA por empresa: cifrada no servidor e nunca devolvida ao navegador.
import { NextResponse } from "next/server";
import { z } from "zod";
import { encrypt } from "@/lib/server/crypto";
import { GESTAO, userRole } from "@/lib/server/db";
import { requireUser, supabaseServer } from "@/lib/server/guard";
import { SECRET } from "@/lib/server/channels";
import { testConnection } from "@/lib/server/nvidia";
import { listGeminiModels } from "@/lib/server/gemini";

const Body = z.object({ companyId: z.string().regex(UUID_RE), apiKey: z.string().trim().min(20).max(300).nullable(), modelo: z.string().max(120).optional(), provedor: z.enum(["nvidia", "gemini"]).default("nvidia") });

export async function POST(req: Request) {
  const auth = await requireUser();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const b = Body.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Chave inválida. Cole a chave completa do provedor escolhido." }, { status: 400 });
  const role = await userRole(b.data.companyId);
  if (!role || !GESTAO.includes(role)) return NextResponse.json({ error: "Configurar a IA exige um cargo de gestão." }, { status: 403 });

  let modelo: string | undefined;
  if (b.data.apiKey) {
    if (b.data.provedor === "gemini") {
      try {
        const models = (await listGeminiModels(b.data.apiKey)).filter((model) => model.conversa);
        modelo = models.find((model) => /flash/.test(model.id) && !/image|audio|live|tts|preview|exp/.test(model.id))?.id ?? models[0]?.id;
        if (!modelo) return NextResponse.json({ error: "A conta não disponibilizou modelos de conversa." }, { status: 400 });
      } catch (error) { return NextResponse.json({ error: (error as Error).message }, { status: 400 }); }
    } else {
    // Testa antes de salvar (evita guardar chave errada) e identifica o modelo automaticamente.
    const t = await testConnection({ apiKey: b.data.apiKey });
    if (!t.ok) return NextResponse.json({ error: t.mensagem }, { status: 400 });
    modelo = t.modelo;
    }
  }
  const enc = b.data.apiKey ? encrypt(b.data.apiKey) : null;
  const sb = await supabaseServer();
  const { error } = await sb.rpc("crm_set_secret", {
    p_company: b.data.companyId, p_name: b.data.provedor === "gemini" ? "gemini_api_key" : SECRET.nvidia,
    p_cipher: enc?.cipher ?? null, p_iv: enc?.iv ?? null, p_tag: enc?.tag ?? null, p_last4: b.data.apiKey?.slice(-4) ?? null,
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true, last4: b.data.apiKey?.slice(-4) ?? null, modelo });
}
