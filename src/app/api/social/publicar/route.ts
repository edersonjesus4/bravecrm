// “Publicar agora”: Instagram e Facebook saem na hora; o status do WhatsApp sai pelo conector em até ~30 s.
import { NextResponse } from "next/server";
import { z } from "zod";
import { UUID_RE } from "@/lib/chat";
import { requireUser } from "@/lib/server/guard";
import { userRole } from "@/lib/server/db";
import { executarPostagem } from "@/lib/server/social";

export const maxDuration = 300;

const Corpo = z.object({ companyId: z.string().regex(UUID_RE), postId: z.string().min(1).max(80) });

export async function POST(req: Request) {
  const auth = await requireUser();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const b = Corpo.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
  const role = await userRole(b.data.companyId);
  if (!role || role === "Somente leitura") return NextResponse.json({ error: "Seu cargo não permite publicar." }, { status: 403 });
  try { await executarPostagem(b.data.companyId, b.data.postId); }
  catch (e) { return NextResponse.json({ error: (e as Error).message.slice(0, 200) }, { status: 502 }); }
  return NextResponse.json({ ok: true });
}
