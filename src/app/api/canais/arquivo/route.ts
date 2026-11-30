import { NextResponse } from "next/server";
import { requireUser, supabaseServer } from "@/lib/server/guard";
import { userRole } from "@/lib/server/db";
import { CHAT_BUCKET } from "@/lib/chat";

export async function GET(req: Request) {
  const auth = await requireUser();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const path = new URL(req.url).searchParams.get("caminho") ?? "";
  const company = path.split("/")[0] ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(company) || path.includes("..") || !(await userRole(company))) return new NextResponse("Forbidden", { status: 403 });
  const sb = await supabaseServer();
  const { data, error } = await sb.storage.from(CHAT_BUCKET).createSignedUrl(path, 3600);
  if (error || !data) return new NextResponse("Arquivo indisponível", { status: 404 });
  return NextResponse.redirect(data.signedUrl, { headers: { "Cache-Control": "private, no-store" } });
}
