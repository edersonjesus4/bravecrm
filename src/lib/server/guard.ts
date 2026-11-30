import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

const clean = (v?: string) => (v ?? "").replace(/[^\x21-\x7E]/g, "");

export function supabaseConfigured(): boolean {
  return Boolean(clean(process.env.NEXT_PUBLIC_SUPABASE_URL) && clean(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY));
}

export async function supabaseServer() {
  const store = await cookies();
  return createServerClient(clean(process.env.NEXT_PUBLIC_SUPABASE_URL), clean(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY), {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => { try { list.forEach(({ name, value, options }) => store.set(name, value, options)); } catch { /* Server Component */ } },
    },
  });
}

/**
 * Exige usuário autenticado nas rotas de API.
 * Sem Supabase configurado (modo demonstração local), libera somente em desenvolvimento.
 */
export async function requireUser(): Promise<{ ok: true; userId: string } | { ok: false; status: number; error: string }> {
  if (!supabaseConfigured()) {
    if (process.env.NODE_ENV !== "production") return { ok: true, userId: "demo" };
    return { ok: false, status: 503, error: "Autenticação não configurada." };
  }
  const sb = await supabaseServer();
  const { data } = await sb.auth.getUser();
  if (!data.user) return { ok: false, status: 401, error: "Sessão expirada. Entre novamente." };
  return { ok: true, userId: data.user.id };
}
