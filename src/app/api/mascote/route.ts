// Tela de login: qual mascote mostrar para o e-mail digitado. Só devolve "f" ou "m" (desconhecido = "m").
import { NextResponse } from "next/server";
import { mascotePorEmailServidor } from "@/lib/server/db";

const pedidos = new Map<string, number[]>();

export async function GET(req: Request) {
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0]?.trim() || "?";
  const agora = Date.now();
  const lista = (pedidos.get(ip) ?? []).filter((t) => agora - t < 600_000);
  lista.push(agora); pedidos.set(ip, lista);
  if (pedidos.size > 5000) pedidos.clear();
  if (lista.length > 30) return NextResponse.json({ mascote: "m" });
  const email = (new URL(req.url).searchParams.get("email") ?? "").trim().slice(0, 200);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return NextResponse.json({ mascote: "m" });
  return NextResponse.json({ mascote: await mascotePorEmailServidor(email) }, { headers: { "Cache-Control": "no-store" } });
}
