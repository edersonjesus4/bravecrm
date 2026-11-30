// O conector informa se o status do WhatsApp foi publicado.
import { NextResponse } from "next/server";
import { z } from "zod";
import { serverTokenOk } from "@/lib/server/db";
import { registrarStatusWhatsApp } from "@/lib/server/social";

const Corpo = z.object({ companyId: z.string().max(40), postId: z.string().max(80), ok: z.boolean(), erro: z.string().max(300).optional() });

export async function POST(req: Request) {
  if (!serverTokenOk(req.headers.get("x-crm-server-token"))) return new NextResponse("Forbidden", { status: 403 });
  const b = Corpo.safeParse(await req.json().catch(() => null));
  if (!b.success) return new NextResponse("Bad request", { status: 400 });
  await registrarStatusWhatsApp(b.data.companyId, b.data.postId, b.data.ok, b.data.erro);
  return NextResponse.json({ ok: true });
}
